"""Reopen the completed files from disk. No renderer object is used as evidence."""
import csv
from decimal import Decimal
from hashlib import sha256
import io
import json
import math
import re
from xml.etree import ElementTree as ET
import zipfile

from production32_reference import controls, reference_tables


def require(ok, label):
    if not ok:
        raise ValueError(f'Kontrola uložených souborů · {label}.')


def _csv(raw, table, profile):
    sep = profile.get('delimiter', ';')
    dec = profile.get('decimal', ',')
    rows = csv.reader(io.StringIO(raw.decode('utf-8-sig'), newline=''), delimiter=sep, strict=True)
    require(raw.startswith(b'\xef\xbb\xbf'), f'CSV/{table.key} · očekává se UTF-8 s BOM')
    for nr, expected in enumerate([table.headings, *table.rows], 1):
        row = next(rows, [])
        label = f'CSV/{table.key} · řádek {nr} · {str(expected[0])[:35]}'
        require(len(row) == len(expected), label+' · počet polí')
        for col, (a, b) in enumerate(zip(row, expected)):
            if type(b) in (float, int):
                # Floats must use the selected decimal mark, with no thousands separator.
                ok = bool(re.fullmatch(r'-?\d+(?:'+re.escape(dec)+r'\d+)?', a))
                ok = ok and Decimal(a.replace(dec, '.')) == Decimal(str(b))
            else:
                value = '' if b is None else str(b)
                if re.match(r'^[\s\ufeff]*[=+@\-＝＋＠－]', value):
                    value = "'" + value
                ok = a == value
            if not ok:
                raise ValueError(f'{label} · {table.headings[col]} · očekáváno {b}, přijato {a}.')
    require(next(rows, None) is None, f'CSV/{table.key} · přebývají řádky')


def _sheet(raw, tables):
    with zipfile.ZipFile(io.BytesIO(raw)) as book:
        require(book.testzip() is None, 'XLSX · poškozený sešit')
        names = ET.fromstring(book.read('xl/workbook.xml')).findall('.//{*}sheet')
        require([node.get('name') for node in names] == [t.title for t in tables], 'XLSX · seznam listů')
        for n, table in enumerate(tables, 1):
            with book.open(f'xl/worksheets/sheet{n}.xml') as source:
                expected = iter([table.headings, *table.rows])
                count = 0
                letters = [chr(65+i) if i < 26 else 'A'+chr(65+i-26) for i in range(len(table.headings))]
                for _, row in ET.iterparse(source):
                    if not row.tag.endswith('}row'):
                        continue
                    count += 1
                    want = next(expected, ())
                    loc = f'XLSX · {table.title} · řádek {count}'
                    require(str(count) == row.get('r') and len(row) == len(want) and want, loc)
                    for letter, cell, item in zip(letters, row, want):
                        ref = letter+str(count)
                        ok = cell.get('r') == ref and cell.find('{*}f') is None
                        if item is None:
                            ok = ok and len(cell) == 0
                        elif type(item) in (int, float):
                            ok = (ok and cell.get('t', 'n') == 'n' and
                                  Decimal(cell.findtext('{*}v', 'NaN')) == Decimal(str(item)))
                        else:
                            text = cell.findtext('{*}is/{*}t', '')
                            expected_text = re.sub(r'_(?=[xX][0-9A-Fa-f]{4}_)', '_x005F_', str(item))
                            expected_text = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]', ' ', expected_text)
                            ok = ok and cell.get('t') == 'inlineStr' and text == expected_text.replace('\r\n', '\n').replace('\r', '\n')
                        if not ok:
                            raise ValueError(f'{loc} · {ref} · očekáváno {item}.')
                    row.clear()
                require(count == len(table.rows)+1, f'XLSX · {table.title} · počet řádků')


def faces(p):
    axis = p.get('axis') or ('z' if p.get('plan') else 'y' if p.get('profile') else p['thicknessAxis'])
    return list(dict.fromkeys([axis+'+', *(op['face'] for op in p['operations'])]))


def _pages(part):
    count = sum(max(1, math.ceil(sum(op['face'] == f for op in part['operations'])/7)) for f in faces(part))
    points = sum(len(part.get(k) or []) for k in ('plan', 'profile'))
    points += sum(len(op.get('points') or []) for op in part['operations'])
    return count + math.ceil(points/29)


def _pdf(raw, key, data, parts):
    from PySide6.QtCore import QBuffer, QIODevice
    from PySide6.QtPdf import QPdfDocument

    buffer = QBuffer()
    buffer.setData(raw)
    buffer.open(QIODevice.ReadOnly)
    doc = QPdfDocument(None)
    try:
        doc.load(buffer)
        require(doc.status() == QPdfDocument.Status.Ready and doc.pageCount(), f'{key} · nelze načíst PDF')
        detail = key.startswith('PDF/dilce')
        labels = key == 'PDF/stitky.pdf'
        preview = data['profile'].get('mode') == 'preview'
        if detail:
            order = [p['id'] for p in parts for _ in range(_pages(p))]
            require(doc.pageCount() == len(order), f'{key} · počet dílenských listů')
        if labels:
            require(doc.pageCount() == math.ceil(len(parts)/12), f'{key} · počet štítků')
        for i in range(doc.pageCount()):
            size = doc.pagePointSize(i)
            where = f'{key} · strana {i+1}'
            require(abs(size.width()-595)<2 and abs(size.height()-842)<2, where+' · rozměr A4')
            body = ''.join(doc.getAllText(i).text().split())
            require(bool(body), where+' · nečitelný text')
            if preview:
                require('NEVYRÁBĚT' in body, where+' · chybí varování náhledu')
            if detail:
                require(order[i] in body, where+' · očekáván dílec '+order[i])
            if labels:
                for p in parts[12*i:12*i+12]:
                    fingerprint = sha256((data.get('revision', '')+'|'+p['id']).encode()).hexdigest()[:10].upper()
                    start = body.find(p['id'])
                    finish = body.find('S'+fingerprint)
                    require(0 <= start < finish, where+' · záměna štítku '+p['id'])
                    body = body[finish+11:]
    finally:
        doc.close()
        buffer.close()


def _verify_pdf_files(read, data):
    parts = data['parts']
    for name in ['prehled', 'stitky', *(['nakup'] if data.get('purchases') else []),
                 *(['narez'] if data.get('cutting', {}).get('sheets') else [])]:
        key = 'PDF/'+name+'.pdf'
        _pdf(read(key), key, data, parts)
    for i in range(0, len(parts), 150):
        key = 'PDF/dilce'+(f'-{i//150+1:03d}' if len(parts) > 150 else '')+'.pdf'
        _pdf(read(key), key, data, parts[i:i+150])


def verify_package(path, data, manifest, work):
    profile = data['profile']
    formats = manifest['formats']
    with zipfile.ZipFile(path, 'r') as archive:
        files = manifest['files']
        names = archive.namelist()
        require(len(names) == len(set(names)) and set(names) == {*files, 'manifest.json'}, 'seznam souborů ZIP')
        require(json.loads(archive.read('manifest.json')) == manifest, 'manifest.json · revize nebo obsah')
        seen = set()

        def read(name):
            require(name in files, f'chybí soubor {name}')
            payload = archive.read(name)  # includes the CRC check
            entry = files[name]
            require(len(payload) == entry['bytes'] and sha256(payload).hexdigest() == entry['sha256'],
                    name+' · změna souboru při zápisu')
            seen.add(name)
            return payload

        guide = read('PRECTETE.txt').decode('utf-8-sig')
        require(str(data.get('revision', '')) in guide and 'Montáž' in guide, 'PRECTETE.txt · revize a omezení')
        if manifest['mode'] == 'preview':
            require('NEVYRÁBĚT' in guide and formats == ['pdf'], 'náhled nesmí obsahovat výrobní data')
        if 'json' in formats:
            require(json.loads(read('vyroba.json')) == data, 'vyroba.json · nesouhlasí s revizí')
        if 'csv' in formats or 'xlsx' in formats:
            tables = reference_tables(data, manifest)
            if 'csv' in formats:
                for table in tables:
                    _csv(read(f'CSV/{table.key}.csv'), table, profile)
            if 'xlsx' in formats:
                _sheet(read('vyroba.xlsx'), tables)
            del tables
        for table in controls(data, manifest, work):
            _csv(read(f'CSV/{table.key}.csv'), table, profile)
        if 'pdf' in formats:
            _verify_pdf_files(read, data)
        if 'dxf' in formats:
            from production32_cadcheck import check_dxf
            for part in work:
                for face in faces(part):
                    name = f"{manifest['coordinates']['dxf']}/{part['id']}_{face.upper()}.dxf"
                    check_dxf(read(name), part, face, profile, name)
        if 'step' in formats:
            from production32_cadcheck import check_steps
            check_steps(read, data['parts'])
        require(seen == set(files), 'neočekávaný výstup '+', '.join(set(files)-seen)[:180])
