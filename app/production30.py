"""Atomic, offline Dílna 3.2 manufacturing package, called by the desktop worker."""
from copy import deepcopy
from hashlib import sha256
import json
import math
import re
import zipfile
from pathlib import Path

import storage
from production32_setup import convert, setup_table, BASIS_NAMES, setup_folder
from production32_revision import check_dispatch, check_revision, validate_derived
from production32_verify import verify_package
from production30_geometry import axes, dimensions, number, validate_part
from production31_purchases import validate_purchases
from production30_tables import csv_bytes, make_tables, omitted_from_profile, profile_table


FORMATS = ('json', 'csv', 'xlsx', 'pdf', 'dxf', 'step')


def _check_cutting(cutting, parts):
    """Reject inconsistent saw layouts before using them on labels or printouts."""
    seen = set()
    tol = 1e-6
    kerf = number(cutting['kerf'], 0)
    for i, sheet in enumerate(cutting['sheets'], 1):
        w = number(sheet['width'], tol)
        h = number(sheet['height'], tol)
        margin = number(sheet.get('margin', 0), 0)
        if margin * 2 >= min(w, h):
            raise ValueError(f'Nářez • obvodový ořez je větší než formát desky {i}.')
        active = []
        area = 0
        for item in sorted(sheet['placements'], key=lambda p: p['x']):
            key = item['id']
            if key not in parts or key in seen:
                raise ValueError(f'Nářez • duplicitní nebo neznámý dílec {key}.')
            seen.add(key)
            part = parts[key]
            x, y = number(item['x'], -tol), number(item['y'], -tol)
            a, b = number(item['w'], tol), number(item['h'], tol)
            l, d, t = dimensions(part, basis='rough')
            u, v, _ = axes(part['thicknessAxis'])
            if item['rotated']:
                l, d = d, l
            if ((part['grain'] and part['grain'] != (v if item['rotated'] else u)) or
                    (not part['grain'] and item['rotated'] and not part['rotate'])):
                raise ValueError(f'Nářez • nepřípustné otočení dílce {key}.')
            if (part['code'] != sheet['code'] or part['material'] != sheet['material'] or
                    sheet.get('decor', part.get('decor')) != part.get('decor') or
                    abs(sheet.get('thickness', t)-t) > tol or
                    abs(a-l) > tol or abs(b-d) > tol or x < margin-tol or y < margin-tol or
                    x+a > w-margin+tol or y+b > h-margin+tol):
                raise ValueError(f'Nářez • zkontrolujte formát a materiál dílce {key}.')
            active = [p for p in active if p[0] > x+tol]
            if any(y+b+kerf > lo+tol and end > y+tol for _, lo, end in active):
                raise ValueError(f'Nářez • u dílce {key} na desce {i} chybí místo pro řez.')
            active.append((x+a+kerf, y, y+b+kerf))
            area += a*b
        if not math.isclose(100*area/(w*h), sheet['utilization'], abs_tol=0.005):
            raise ValueError(f'Nářez • nesouhlasí využití desky {i}.')
    skipped = set(cutting.get('skipped', []))
    if seen & skipped or (seen | skipped) != parts.keys():
        raise ValueError('Nářez a seznam vynechaných dílců neodpovídají zakázce.')


def _validate(data):
    if data.get('schema') != 'dilna.production/1' or data.get('units') != 'mm':
        raise ValueError('Neznámá verze výrobních dat nebo jednotek.')
    check_revision(data)
    check_dispatch(data)
    preview = data['profile'].get('mode') == 'preview'
    formats = ['pdf'] if preview else data.get('formats', FORMATS)
    if not isinstance(formats, (list, tuple)) or not formats or set(formats)-set(FORMATS):
        raise ValueError('Vyberte podporované formáty výrobních dat.')
    if not 1 <= len(data['parts']) <= 12000:
        raise ValueError('Export vyžaduje 1 až 12 000 dílců.')
    parts = {}
    seen = set()
    ops = 0
    for p in data['parts']:
        key = p['id']
        if (not re.fullmatch(r'[A-Za-z0-9_-]{1,80}', key) or key.upper() in seen or
                re.fullmatch(r'CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]', key.upper())):
            raise ValueError('Neplatné nebo duplicitní označení dílce.')
        parts[key] = p
        seen.add(key.upper())
        ops += len(p['operations'])
        if ops > 100000:
            raise ValueError('Zakázka překročila 100 000 operací.')
        try:
            validate_part(p)
        except (ValueError, KeyError, TypeError) as error:
            raise ValueError(f"{key} • {p.get('name', '')} • {error}") from error
    ids = [key for line in data['bom'] for key in line['ids']]
    if (set(ids) != parts.keys() or len(ids) != len(parts) or
            any(line['quantity'] != len(line['ids']) for line in data['bom'])):
        raise ValueError('Kusovník neodpovídá počtu a označení dílců.')
    if preview:
        return formats
    if data.get('cutting'):
        _check_cutting(data['cutting'], parts)
    if 'purchases' in data:
        validate_purchases(data)
    validate_derived(data, parts)
    return formats


def _readme(data, formats, outputs):
    profile = data['profile']
    title = str(data['name']).replace('\n', ' ')
    text = [
        'NÁHLED – NEVYRÁBĚT' if profile.get('mode') == 'preview' else 'DÍLENSKÉ PODKLADY K OVĚŘENÍ',
        f'DÍLNA 3.2.0   /   {title}',
        f"Zakázka {data.get('jobId', '–')}   /   Revize {data.get('revision', '–')}",
        'Montáž, první kus, únosnost, nástroje ani import u příjemce nebyly fyzicky ověřeny.',
        'Před sérií zkontrolujte první kus a upnutí. Podklady nejsou program pro stroj.', '',
        f"Výrobní podklady pro {len(data['parts'])} dílců. Rozměry jsou v mm, úhly ve stupních.",
        f"Profil {profile.get('name', 'Dílna')}. Výstupy {', '.join(k.upper() for k in formats)}.",
        'Značka dílce propojuje štítek, kusovník a geometrické soubory.',
    ]
    if profile.get('recipient'):
        text.append('Příjemce · '+str(profile['recipient']))
    if data.get('scope'):
        scope = data['scope']
        text.extend(['', 'DÍLČÍ ZAKÁZKA' if scope.get('partial') else 'ROZSAH ZAKÁZKY',
                     str(scope.get('label', 'Celá zakázka'))])
        if scope.get('partial'):
            text.append('Nákup zahrnuje jen dílce a součásti přiřazené tomuto výběru.')
        for key in scope.get('omitted', []):
            text.append(f'{key}   protikus mimo výběr')
    if data.get('issues'):
        text.extend(['', 'DŮVODY ODMÍTNUTÍ A UPOZORNĚNÍ'])
        for issue in data['issues']:
            tag = 'BLOKUJE' if issue.get('blocking') else 'OVĚŘIT'
            text.append(f"{tag}   {issue.get('id', '')}   {issue.get('field', '')}   {issue['message']}")
    if 'purchases' in data:
        text.extend(['', 'NÁKUP',
                     'Desky se počítají podle nářezového plánu. Položky mimo nářez zajistěte zvlášť.',
                     'Pásky zahrnují přídavky. Délku tyčí a pásek přizpůsobte prodávaným délkám.',
                     'Každou součást spoje eviduje jeden dílec, i když se vrtá do obou.',
                     'Výpis Spoje je výběr z původního seznamu Kování. Oba výpisy nesčítejte.',
                     'Nákup už zahrnuje vše ze seznamu Nákup kování. Velikosti balení ověřte u dodavatele.'])
        included = {(p['productId'], p.get('key')) for p in data['parts']}
        if any(o.get('mate') and (p['productId'], o['mate']) not in included
               for p in data['parts'] for o in p['operations']):
            text.append('Část spojů pokračuje mimo výběr. Nákup zahrnuje jen součásti přiřazené vybraným dílcům.')
    if data.get('consumables'):
        text.extend(['', 'ORIENTAČNÍ SPOTŘEBA',
                     'Odhad spotřeby mimo nákup. Dávku lepidla určete podle technického listu.'])
        text.extend(f"{r['name']}   {r['quantity']} {r['unit']}   {r['basis']}" for r in data['consumables'])
    if data.get('external'):
        text.extend(['', 'VYNECHANÉ EXTERNÍ MODELY',
                     'Samostatná tělesa CAD a importované modely vyžadují zvláštní export.'])
        text.extend(f"{p['productId']}   {p['name']} ({p['type']})" for p in data['external'])
    cutting = data.get('cutting', {})
    if cutting.get('skipped'):
        text.extend(['', 'DÍLCE MIMO NÁŘEZOVÝ PLÁN'])
        text.extend(f"{key}   {cutting.get('reasons', {}).get(key, '')}" for key in cutting['skipped'])
    warnings = [(p['id'], warning) for p in data['parts'] for warning in p.get('warnings', [])]
    if warnings:
        text.extend(['', 'K OVĚŘENÍ'])
        text.extend(f'{key}   {warning}' for key, warning in warnings)
    text.extend(['', 'ORIENTACE A ROZMĚRY',
                 'Souřadnice jsou místní pro každý dílec. Zrcadlení je již započtené.',
                 'U a V rostou na obou protilehlých stranách stejně. Osy X, Y, Z značí šířku, hloubku a výšku.',
                 'Plochy X-/X+ používají U=Y a V=Z, plochy Y-/Y+ U=X a V=Z, plochy Z-/Z+ U=X a V=Y.',
                 'Směr obrábění vede kolmo dovnitř. U vrtání se uvádí střed, u obdélníku minimum U a V.',
                 'U polygonu jde o minimum obálky. Přesné vrcholy jsou v listu Vrcholy a v datech JSON.',
                 'Operace 0 označuje výchozí obrys dílce. Úhel sražení se měří od pracovní plochy.',
                 'U desek odpovídají D, Š a T osám U, V a tloušťce. Jádro je bez pásky. Hrubé míry obsahují ořez.',
                 'STEP, výkresy, JSON a seznam Operace popisují hotový dílec. Souřadnice nezávisí na nářezu.',
                 'Nulový bod je průsečík hran U=0, V=0. Záporná strana nemění smysl os.',
                 'Na rubu překlopte dílec okolo osy V a vyhledejte stejný nulový roh. Nezrcadlete data podruhé.',
                 'X− vlevo, X+ vpravo, Y− vzadu, Y+ vpředu, Z− dole, Z+ nahoře v místní poloze dílce.',
                 'Na listu značí líc a rub strany výkresu. Pohledový dekor potvrďte podle materiálu.',
                 'Tisk zaokrouhluje na čtyři desetinná místa, pracovní CSV nemá dodatečné zaokrouhlení.',
                 'Nářez používá hrubé obdélníky. Vlákna základní desky běží po ose X, počátek plánu je vlevo nahoře.'])
    if 'csv' in formats:
        basis = {'rough': 'hrubé', 'core': 'jádra', 'finished': 'konečné'}[profile.get('basis', 'rough')]
        delimiter = profile.get('delimiter', ';').replace('\t', 'tabulátor')
        text.extend(['', 'CSV',
                     f"UTF-8 s BOM, oddělovač polí „{delimiter}“, desetinný znak „{profile.get('decimal', ',')}“.",
                     f"Profilový soubor CSV/profil.csv používá rozměry {basis}.",
                     'Při prvním importu do intelliDivide Cutting namapujte záhlaví ve vlastní šabloně.',
                     'Před potvrzením porovnejte náhled s kusovníkem včetně směru vláken a povolení otáčení.',
                     'V profilovém CSV znamená 1 povolené otočení o 90° a 0 zákaz. GrainUV značí směr po délce U nebo po šířce V.',
                     'EdgeU0 a EdgeU1 jsou kódy pásek na začátku a na konci osy U. Obdobně platí EdgeV0 a EdgeV1.',
                     'U textů začínajících znaky vzorce je v CSV přidán ochranný apostrof.'])
        excluded = [p for p in data['parts'] if omitted_from_profile(p, profile)]
        if excluded:
            text.extend(['', 'VYNECHÁNO V CSV/PROFIL.CSV',
                         'Profil pro desky vynechává tyče a čalounění. V úplném kusovníku zůstávají.'])
            text.extend(f"{p['id']}   {p['name']}" for p in excluded)
    if 'dxf' in formats or 'csv' in formats and 'workBasis' in profile:
        text.extend(['', 'STAV PŘI OBRÁBĚNÍ',
                     'Pracovní souřadnice v CSV/upnuti.csv a případné DXF: '+BASIS_NAMES[profile.get('workBasis', 'finished')]+'.',
                     'Pořadí operace se vztahuje k původnímu hotovému dílci. Nekombinujte stavy.',
                     'Při změně stavu je započten posun po odečtu pásek a případné přidání ořezu.',
                     'Hloubka se měří od skutečného povrchu při daném upnutí.'])
        if profile.get('alongGrain'):
            text.append('Vlákna po délce: u vláken v ose V se U mění na V a V na původní délku minus U. Převádějí se i hrany.')
    if 'dxf' in formats:
        text.extend(['', 'DXF',
                     'Jeden výkres pro hlavní plochu a každou další obráběnou stranu. Přípona udává pracovní plochu.',
                     'Jednotka výkresu je 1 mm. Výchozí obrys a geometrie operací tvoří samostatné vrstvy.',
                     'DEPTH značí hloubku, THRU průchod, R poloměr, W odsazení a A úhel. Hrana je vyznačena úsečkou.',
                     'Vnitřní kontura ubírá vnitřek, vnější ubírá okolí. Obrysy jsou bez korekce průměru nástroje.',
                     'Pro woodWOP použijte import CAD a přiřaďte technologii, otočení a nulový bod každého upnutí.',
                     'Přímé programy MPR/MPRX vyžadují odpovídající postprocesor, kontrolu a simulaci na cílovém stroji.'])
    if 'step' in formats:
        text.extend(['', 'STEP',
                     'Open CASCADE, ISO 10303-21. Každý dílec má vlastní místní soubor.',
                     'Sestavy jsou v souřadnicích výrobku se zavřenými dvířky a zásuvkami.',
                     'Pásky jsou započteny v konečném rozměru. Samostatná tělesa pásek se nevytvářejí.'])
        groups = dict.fromkeys(p['productId'] for p in data['parts'])
        names = {p['productId']: p['product'] for p in data['parts']}
        text.extend(f'Sestavy/{i:03d}.step   {key}   {names[key]}' for i, key in enumerate(groups, 1))
    text.extend(['', 'PODKLADY PRO RUČNÍ NASTAVENÍ PROFILU',
                 'https://drevoobchoddolezal.cz/navod-formular-narez/',
                 'https://docs.homag.cloud/docs/en/intellidivide-tutorial-importing-data',
                 'https://www.homag.com/fileadmin/software/downloads/woodwop-dxf_import_basic.pdf',
                 'Před předáním potvrďte s konkrétní provozovnou jednotky, pořadí sloupců a mapování vrstev.',
                 '', 'SOUBORY A VELIKOSTI V BAJTECH'])
    for name, size in outputs:
        purpose, basis = _purpose(name, profile)
        description = BASIS_NAMES.get(basis, 'více stavů' if basis else 'evidence')
        text.append(f'{name}   {size}   /   {description}   /   {purpose}')
    return ('\r\n'.join(text)+'\r\n').encode('utf-8-sig')


def _purpose(name, profile):
    work = profile.get('workBasis', 'finished')
    if name.startswith('DXF/') or name.startswith('Obrabeni/'):
        return 'Obrys a obrábění, strana v názvu, bez korekce nástroje', work
    if name.startswith('Sestavy/'):
        return 'Referenční sestava v zavřené poloze', 'finished'
    if name.startswith('STEP/'):
        return 'Referenční těleso s opracováním', 'finished'
    if name.startswith('PDF/dilce'):
        return 'Dílenské listy, otvory od hran hotového dílce', 'finished'
    if name in ('PDF/narez.pdf', 'CSV/narez.csv'):
        return 'Rozmístění hrubých polotovarů na desce', 'rough'
    if name == 'CSV/profil.csv':
        return 'Formátování pro příjemce', profile.get('basis', 'rough')
    if name == 'CSV/upnuti.csv':
        return 'Pracovní souřadnice k jednotlivým stranám DXF', work
    if name in ('CSV/operace.csv', 'CSV/vrcholy.csv'):
        return 'Referenční geometrie, bez přepočtu na upnutí', 'finished'
    if name in ('vyroba.json', 'vyroba.xlsx'):
        return 'Úplná evidence, operace v hotovém rozměru', 'finished'
    if name in ('CSV/dilce.csv', 'CSV/kusovnik.csv', 'PDF/stitky.pdf', 'PDF/prehled.pdf'):
        return 'Identifikace a porovnání rozměrů podle popisků', 'mixed'
    if name == 'PRECTETE.txt':
        return 'Rozsah, případné výhrady, souřadnice a použití', None
    if name == 'CSV/spotreba_odhad.csv':
        return 'Orientační spotřeba mimo nákup', None
    return 'Evidence materiálu, příslušenství a nákupu', None


def _json(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode('utf-8')


def write_package(path, data):
    """Write from a private revision, reopen the physical ZIP, then publish it."""
    live = data
    data = deepcopy(live)
    formats = _validate(data)
    snapshot = data.pop('snapshot', None)
    parts = data['parts']
    profile = data['profile']
    use_setup = 'dxf' in formats or ('csv' in formats and 'workBasis' in profile)
    work = [convert(p, profile) for p in parts] if use_setup else []
    receipts = {}
    manifest = {
        'schema': 'dilna.dispatch/1', 'application': 'Dílna 3.2.0',
        'jobId': data.get('jobId'), 'revision': data.get('revision'),
        'mode': profile.get('mode', 'workshop'), 'scope': data.get('scope'),
        'units': 'mm', 'profile': profile, 'formats': list(formats),
        'parts': [{'id': p['id'], 'productId': p['productId'], 'operations': len(p['operations'])}
                  for p in parts],
        'issues': data.get('issues', []), 'files': receipts, 'tables': {},
        'verification': {
            'method': 'Kontrola po opětovném načtení dočasného ZIP před jeho zveřejněním.',
            'revisionSHA256': sha256(snapshot.encode('utf-8') if snapshot else _json(data)).hexdigest(),
            'internalReadbackRequired': True,
            'physicalAssembly': False, 'firstArticle': False, 'externalImport': False,
            'machineSimulation': False,
            'limitations': 'Montáž, pevnost, upnutí a stroj vyžadují praktické ověření.'},
        'coordinates': {'origin': 'min', 'reference': 'finished', 'front': 'Y+', 'back': 'Y-',
                        'flip': 'around V, original datum', 'units': 'mm',
                        'saw': profile.get('basis', 'rough') if 'csv' in formats else None,
                        'setup': profile.get('workBasis', 'finished') if use_setup else None,
                        'dxf': setup_folder(profile) if 'dxf' in formats else None}
    }

    def write(file):
        with zipfile.ZipFile(file, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=3) as archive:
            outputs = []

            def put(name, content):
                if not content or name in receipts:
                    raise ValueError(f'Prázdný nebo duplicitní výstup {name}.')
                archive.writestr(name, content)
                purpose, basis = _purpose(name, profile)
                receipts[name] = {'bytes': len(content), 'sha256': sha256(content).hexdigest(),
                                  'purpose': purpose, 'basis': basis}
                outputs.append((name, len(content)))

            if 'json' in formats:
                put('vyroba.json', _json(data))
            if 'csv' in formats or 'xlsx' in formats:
                tables = list(make_tables(data))
                for t in tables:
                    manifest['tables'][t.key] = {'columns': t.headings, 'sheet': t.title}
                if 'csv' in formats:
                    put('CSV/profil.csv', csv_bytes(profile_table(data), profile))
                    for table in tables:
                        put(f'CSV/{table.key}.csv', csv_bytes(table, profile))
                if 'xlsx' in formats:
                    from production30_xlsx import workbook
                    put('vyroba.xlsx', workbook(tables))
                del tables
            if use_setup:
                table = setup_table(data, work)
                manifest['tables'][table.key] = {'columns': table.headings, 'sheet': table.title}
                put('CSV/upnuti.csv', csv_bytes(table, profile))
            if 'pdf' in formats:
                from production30_pdf import write_pdfs
                write_pdfs(data, put)
            if 'dxf' in formats:
                from production30_dxf import write_dxf
                write_dxf(work, profile, put)
            if 'step' in formats:
                from production30_cad import write_steps
                write_steps(parts, put)
            put('PRECTETE.txt', _readme(data, formats, outputs))
            archive.writestr('manifest.json', _json(manifest))

    def verify(tmp):
        try:
            verify_package(tmp, data, manifest, work)
        except zipfile.BadZipFile as exc:
            raise ValueError(f'Kontrola ZIP · archiv nebo soubor v něm je poškozen ({exc}).') from exc
        if live.get('snapshot') != snapshot or data != {k: v for k, v in live.items() if k != 'snapshot'}:
            raise ValueError('Zakázka se během exportu změnila. Potvrďte novou revizi.')

    storage.atomic(Path(path), write, verify=verify)
    return str(path)
