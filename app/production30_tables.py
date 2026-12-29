"""Shared, typed tables for the packaged CSV reports and Excel workbook."""
import csv
import io
import re
from dataclasses import dataclass
from decimal import Decimal

from production31_purchases import LABELS, category
from production30_geometry import KINDS, axes, dimensions, direction, point, tape_type


@dataclass
class Table:
    key: str
    title: str
    headings: list
    rows: list


def _yes_no(value):
    return 'Ano' if value else 'Ne'


def _part_row(p):
    return [p['product'], p['name'], p['code'], p['material'], p.get('decor', ''),
            *dimensions(p), *dimensions(p, basis='core'), *dimensions(p, basis='rough'),
            axes(p['thicknessAxis']).upper(), p.get('grain', '').upper(),
            _yes_no(p['rotate']), len(p['operations']), len(p['bands'])]


def make_tables(data):
    parts = data['parts']
    bom = data['bom']
    headings = ['Výrobek', 'Název', 'Kód', 'Materiál', 'Dekor', 'Délka mm', 'Šířka mm', 'Tloušťka mm',
                'Jádro D mm', 'Jádro Š mm', 'Jádro T mm', 'Hrubá D mm', 'Hrubá Š mm', 'Hrubá T mm',
                'Osy DŠT', 'Vlákna', 'Otočit', 'Operací', 'Hran']
    yield Table('kusovnik', 'Kusovník', ['ID vzoru', 'Kusů', *headings, 'Značky dílců'],
                [[p['id'], p['quantity'], *_part_row(p), ', '.join(p['ids'])] for p in bom])
    yield Table('dilce', 'Dílce', ['ID', *headings, 'X mm', 'Y mm', 'Z mm', 'Úhel °',
                                'Výrobek ID', 'Osa tyče', 'R rohů mm'],
                [[p['id'], *_part_row(p), *(p.get(k, 0) for k in ('x', 'y', 'z', 'angle')),
                  p['productId'], p.get('axis'), p.get('radius')] for p in parts])
    yield Table('materialy', 'Materiály', ['Kód', 'Materiál', 'Dekor', 'Tloušťka mm', 'Druh',
                                        'Kusů', 'Hrubá plocha m²', 'Délka tyčí m'],
                [[m['code'], m['material'], m.get('decor'), m['thickness'],
                  'Tyč' if m.get('rod') else 'Dílec', m['quantity'], m['area'], m.get('length', 0)/1000]
                 for m in data.get('materials', [])])
    operations, vertices, bands, fittings, fasteners = [], [], [], [], []
    ids = {(p['productId'], p['key']): p['id'] for p in parts if 'key' in p}

    def mate(part, row):
        return ids.get((part['productId'], row.get('mate')))

    for p in parts:
        key = p['id']
        for field, face in (('profile', 'Y+'), ('plan', 'Z+')):
            for n, (u, v) in enumerate(p.get(field) or (), 1):
                vertices.append([key, 0, 'Obrys', face, n, u, v])
        for i, op in enumerate(p['operations'], 1):
            face, kind = op['face'], op['kind']
            polygon = op.get('points') or []
            u, v = op['u'], op['v']
            side = {'outer': 'Vnější', 'inner': 'Vnitřní'}.get(op.get('side'), '')
            # Use X+ in tables and +X in prose. A leading + can start an Excel expression.
            operations.append([key, i, op.get('id'), KINDS[kind], face.upper(), direction(face)[::-1],
                               axes(face[0])[:2].upper(), u, v, op.get('diameter'), op['depth'],
                               _yes_no(op.get('through')), op.get('width'), op.get('height'),
                               side, op.get('edge'), op.get('radius'), op.get('angle'),
                               *point(p, face, u, v), *(op.get('end') or [None, None]),
                               p['hardware'][op['fitting']]['id'] if 'fitting' in op else None,
                               op.get('jointId'), mate(p, op)])
            for n, (x, y) in enumerate(polygon, 1):
                vertices.append([key, i, KINDS[kind], face.upper(), n, x, y])
        for band in p['bands']:
            bands.append([key, band['edge'].upper(), band.get('code'), band['material'], tape_type(band),
                          band.get('decor'), band.get('color'), band['thickness'], band['width'],
                          band.get('trim', 0), band.get('netLength'), band.get('allowance', 0), band['length']])
        for item in p['hardware']:
            kind = category(item)
            row = [key, item.get('code'), item['name'], item['count'], item.get('id'),
                   item.get('unit') or 'ks', item.get('manufacturer'), LABELS[kind],
                   item.get('jointId'), mate(p, item)]
            fittings.append(row)
            if kind == 'fastener':
                fasteners.append(row)
    status = data['profile'].get('workBasis', 'finished') != 'finished' or data['profile'].get('alongGrain')
    if status:
        for row in operations:
            row.append('HOTOVY · REFERENCE')
    yield Table('operace', 'Obrábění', ['ID dílce', 'Pořadí', 'ID operace', 'Operace', 'Plocha', 'Směr',
                                      'Osy UV', 'U mm', 'V mm', 'Průměr mm', 'Hloubka mm', 'Skrz',
                                      'Rozpětí U mm', 'Rozpětí V mm', 'Kontura', 'Hrana', 'R mm', 'Úhel °',
                                      'X mm', 'Y mm', 'Z mm', 'Konec U mm', 'Konec V mm', 'ID kování',
                                      'ID spoje', 'Protilehlý dílec']+(['Stav'] if status else []), operations)
    if vertices:
        yield Table('vrcholy', 'Vrcholy', ['ID dílce', 'Číslo operace', 'Operace', 'Plocha',
                                         'Vrchol', 'U mm', 'V mm'], vertices)
    yield Table('hrany', 'Hranění', ['ID dílce', 'Hrana', 'Kód', 'Materiál', 'Typ', 'Dekor', 'Barva',
                                   'Tloušťka mm', 'Šířka mm', 'Ořez mm', 'Čistá délka mm', 'Přídavek mm',
                                   'Délka pásky mm'], bands)
    yield Table('pasky', 'Spotřeba pásek', ['Kód', 'Typ', 'Materiál', 'Dekor', 'Barva', 'Tloušťka mm',
                                         'Šířka mm', 'Kusů', 'Délka mm'],
                [[e.get('code'), tape_type(e), e['material'], e.get('decor'), e.get('color'),
                  e['thickness'], e['width'], e.get('quantity', e.get('count')), e['length']]
                 for e in data.get('edges', [])])
    allocation = ['ID dílce', 'Kód', 'Název', 'Množství', 'ID kování', 'Jednotka', 'Výrobce',
                  'Kategorie', 'ID spoje', 'Protilehlý dílec']
    yield Table('kovani', 'Kování', allocation, fittings)
    yield Table('nakup_kovani', 'Nákup kování', ['Kód', 'Název', 'Množství', 'Jednotka', 'Výrobce', 'Kategorie'],
                [[h.get('code'), h['name'], h['count'], h.get('unit') or 'ks', h.get('manufacturer'),
                  LABELS[category(h)]] for h in data.get('hardware', [])])
    if 'purchases' in data:
        yield Table('spoje', 'Spoje', allocation, fasteners)
        yield Table('nakup', 'Nákup', ['Kategorie', 'Kód', 'Název', 'Množství', 'Jednotka', 'Výrobce',
                                      'Dekor', 'Typ', 'Barva', 'Tloušťka mm', 'Formát X mm', 'Formát Y mm',
                                      'Šířka pásky mm', 'Dílců', 'Poznámka'],
                    [[LABELS[r['kind']], r.get('code'), r['name'], r['quantity'], r['unit'],
                      r.get('manufacturer'), r.get('decor'), r.get('type'), r.get('color'), r.get('thickness'),
                      r.get('width') if r['kind'] != 'tape' else None, r.get('height'),
                      r.get('width') if r['kind'] == 'tape' else None, len(r['ids']), r.get('reason')]
                     for r in data['purchases']])
    if data.get('consumables'):
        yield Table('spotreba_odhad', 'Orientační spotřeba',
                    ['Materiál', 'Odhad', 'Jednotka', 'Způsob odhadu', 'Dílce'],
                    [[r['name'], r['quantity'], r['unit'], r['basis'], ', '.join(r['ids'])]
                     for r in data['consumables']])
    cutting = data.get('cutting', {})
    if cutting.get('sheets'):
        yield Table('narez', 'Nářez', ['Deska č.', 'ID dílce', 'Kód', 'Materiál', 'Tloušťka mm',
                                     'Deska X mm', 'Deska Y mm', 'Řez mm', 'X mm', 'Y mm',
                                     'Rozměr X mm', 'Rozměr Y mm', 'Otočeno', 'První řez v ose',
                                     'Využití desky %'],
                    [[i, m['id'], s['code'], s['material'], s.get('thickness'), s['width'], s['height'],
                      cutting['kerf'], m['x'], m['y'], m['w'], m['h'], _yes_no(m['rotated']),
                      m.get('first', '').upper(), s['utilization']]
                     for i, s in enumerate(cutting['sheets'], 1) for m in s['placements']])
    if cutting.get('skipped'):
        yield Table('mimo_plan', 'Mimo plán', ['ID dílce', 'Důvod'],
                    [[key, cutting.get('reasons', {}).get(key, '')] for key in cutting['skipped']])


def omitted_from_profile(part, profile):
    return bool(profile.get('sheetOnly') and (part.get('axis') or part.get('radius')))


def profile_table(data):
    """Map to a customer's saw/import template. Keep the full reports separately."""
    profile = data['profile']
    basis = profile.get('basis', 'rough')
    if basis not in ('rough', 'core', 'finished'):
        raise ValueError('Neznámý základ rozměrů profilového CSV.')
    keys = ['id', 'product', 'name', 'quantity', 'code', 'material', 'decor',
            'length', 'width', 'thickness', 'grain', 'rotate']
    columns = profile.get('columns') or keys
    keys = [*keys, 'edgeU0', 'edgeU1', 'edgeV0', 'edgeV1', 'axisU', 'axisV', 'grainUV', 'group']
    labels = profile.get('headers') or {}
    if (not isinstance(columns, list) or not all(k in keys for k in columns) or
            len(set(columns)) != len(columns)):
        raise ValueError('Neplatné nebo duplicitní sloupce profilu CSV.')
    rows = []
    for p in data['bom'] if profile.get('bom') else data['parts']:
        if omitted_from_profile(p, profile):
            continue
        length, width, thickness = dimensions(p, basis=basis)
        u, v, _ = axes(p['thicknessAxis'])
        tape = {b['edge']: b.get('code') or b['material'] for b in p['bands']}
        grain = {'': '', u: 'U', v: 'V'}[p['grain']]
        values = dict(p, length=length, width=width, thickness=thickness,
                      axisU=u.upper(), axisV=v.upper(), grainUV=grain,
                      edgeU0=tape.get(u+'-'), edgeU1=tape.get(u+'+'),
                      edgeV0=tape.get(v+'-'), edgeV1=tape.get(v+'+'),
                      quantity=p.get('quantity', 1), rotate=int(p['rotate']))
        if profile.get('alongGrain') and grain == 'V':
            # Turn clockwise in UV. The low edge of the second dimension
            # is now the high edge of the former length, not its low edge.
            values.update(length=width, width=length, grainUV='U',
                          axisU=v.upper(), axisV='−'+u.upper(),
                          edgeU0=tape.get(v+'-'), edgeU1=tape.get(v+'+'),
                          edgeV0=tape.get(u+'+'), edgeV1=tape.get(u+'-'))
        rows.append([values.get(k, '') for k in columns])
    return Table('profil', 'Profil', [labels.get(k, k) for k in columns], rows)


def csv_bytes(table, profile):
    delimiter = profile.get('delimiter', ';')
    decimal = profile.get('decimal', ',')
    if delimiter not in (',', ';', '\t', '|') or decimal not in ('.', ','):
        raise ValueError('Zkontrolujte oddělovače CSV.')

    def field(value):
        if isinstance(value, float):
            return format(Decimal(str(value)).normalize(), 'f').replace('.', decimal)
        if isinstance(value, str) and re.match(r'^[\s\ufeff]*[=+@\-＝＋＠－]', value):
            return "'" + value
        return value

    out = io.StringIO(newline='')
    writer = csv.writer(out, delimiter=delimiter, lineterminator='\r\n')
    writer.writerow(map(field, table.headings))
    writer.writerows(map(field, row) for row in table.rows)
    return out.getvalue().encode('utf-8-sig')
