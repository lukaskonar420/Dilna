"""Independent hand-off checks. No editor transforms or BOM grouping are called here."""
from collections import Counter, defaultdict
import json
import math
import re

from production31_purchases import category

SIZE = {'x': 'w', 'y': 'd', 'z': 'h'}
# Computational agreement in mm of already evaluated local coordinates. This is
# unrelated to assembly fit or machine precision. JS joint coordinates keep 8 dp.
EPS = 1e-6
LABEL = {
    'parts': 'Dílce', 'bom': 'Kusovník', 'bands': 'Olepování', 'operations': 'Obrábění',
    'purchases': 'Nákup', 'hardware': 'Kování', 'cutting': 'Nářez', 'materials': 'Materiály',
    'grain': 'Směr vláken', 'diameter': 'Průměr', 'depth': 'Hloubka', 'face': 'Plocha',
    'edge': 'Hrana', 'count': 'Počet', 'quantity': 'Množství', 'issues': 'Závady',
    'rough': 'Hrubý formát', 'core': 'Jádro', 'u': 'U', 'v': 'V', 'productId': 'Výrobek',
    'h': 'Výška', 'w': 'Šířka', 'd': 'Hloubka', 'mate': 'Protikus', 'code': 'Kód',
    'jobId': 'Zakázka', 'revision': 'Revize', 'scope': 'Rozsah', 'units': 'Jednotky',
    'workBasis': 'Stav při obrábění (workBasis)', 'origin': 'Nulový bod (origin)',
    'decimal': 'Desetinná značka (decimal)', 'delimiter': 'Oddělovač polí',
    'alongGrain': 'Délka po létech (alongGrain)', 'formats': 'Formáty (formats)',
    'profile': 'Profil', 'mode': 'Režim předání', 'basis': 'Stav při řezání'
}


def _same_tree(a, b):
    # JSON booleans and numbers are distinct even though True == 1 in Python.
    if type(a) is not type(b):
        return False
    if isinstance(a, dict):
        return a.keys() == b.keys() and all(_same_tree(x, b[k]) for k, x in a.items())
    if isinstance(a, list):
        return len(a) == len(b) and all(_same_tree(x, y) for x, y in zip(a, b))
    return a == b


def _difference(original, actual, where):
    # Traverse only a changed branch. Report the first changed physical field
    # rather than returning a generic checksum failure.
    if isinstance(original, dict) and isinstance(actual, dict):
        for key in original:
            field = f'{where} · {LABEL.get(key, key)}'
            if key not in actual:
                raise ValueError(f'{field} · údaj chybí.')
            if not _same_tree(original[key], actual[key]):
                _difference(original[key], actual[key], field)
        for key in actual.keys() - original.keys():
            raise ValueError(f'{where} · údaj {key} v potvrzeném návrhu není.')
    elif isinstance(original, list) and isinstance(actual, list):
        for i, (a, b) in enumerate(zip(original, actual), 1):
            if not _same_tree(a, b):
                label = a.get('id', a.get('code')) if isinstance(a, dict) else None
                if label and len(str(label)) > 24:
                    label = None
                _difference(a, b, f'{where} · {label or i}')
        if len(original) != len(actual):
            raise ValueError(f'{where} · počet řádků se změnil z {len(original)} na {len(actual)}.')
    else:
        raise ValueError(f'{where} · očekáváno {str(original)[:60]}, přijato {str(actual)[:60]}.')


def check_revision(data):
    if not any(k in data for k in ('revision','snapshot','jobId','application')) and 'mode' not in data.get('profile', {}):
        # Legacy internal fixtures. The application requires a revision at its entry point.
        return
    if not data.get('revision') or not data.get('jobId') or not isinstance(data.get('snapshot'), str):
        raise ValueError('Zakázce chybí schválená revize. Znovu otevřete Výrobu.')
    try:
        frozen = json.loads(data['snapshot'])
    except (ValueError, RecursionError) as error:
        raise ValueError('Poškozená revize. Znovu otevřete Výrobu.') from error
    if not isinstance(frozen, dict):
        raise ValueError('Neplatná revize zakázky.')
    actual = {key: value for key, value in data.items() if key != 'snapshot'}
    _difference(frozen, actual, f"Odchylka od revize {data['revision']}")


def check_dispatch(data):
    profile = data['profile']
    mode = profile.get('mode', 'workshop')
    if mode not in ('workshop', 'preview'):
        raise ValueError('Přímý import pro vybraný stroj není ověřen. Vyberte náhled nebo dílenské podklady.')
    if mode == 'preview':
        return
    for issue in data.get('issues', ()):
        if issue.get('blocking'):
            raise ValueError(f"{issue.get('id') or 'Zakázka'} · {issue['message']} Zvolte náhled nebo opravte návrh.")
    if profile.get('units', 'mm') != 'mm':
        raise ValueError('Jednotky výrobního profilu musí být mm.')
    if profile.get('basis', 'rough') not in ('finished', 'core', 'rough'):
        raise ValueError('Neznámý základ rozměrů profilového CSV.')
    if profile.get('workBasis', 'finished') not in ('finished', 'core', 'rough'):
        raise ValueError('Neznámý stav dílce při obrábění.')
    if profile.get('delimiter', ';') == profile.get('decimal', ','):
        raise ValueError('Pro CSV vyberte jiný oddělovač sloupců než desetinnou značku.')
    if profile.get('origin', 'min') != 'min':
        raise ValueError('Nepodporovaný nulový bod. Počátek je u dolních mezí obou os.')
    if 'alongGrain' in profile and type(profile['alongGrain']) is not bool:
        raise ValueError('Zkontrolujte orientaci podle vláken.')
    if 'csv' in data.get('formats', ['csv']) and profile.get('columns'):
        columns = profile['columns']
        headers = [(profile.get('headers') or {}).get(k, k).strip().casefold() for k in columns]
        if len(set(headers)) != len(columns) or not all(headers):
            raise ValueError('Profil CSV · prázdná nebo duplicitní hlavička.')
        if profile.get('bom') and 'quantity' not in columns:
            raise ValueError('Profil CSV · sloučené řádky vyžadují sloupec s počtem kusů.')


def _identity(p):
    # Compare physical attributes and actual operation coordinates. IDs of
    # instances, billing links, positions in the room and labels do not define a machining recipe.
    fields = ('productId', 'group', 'code', 'material', 'decor', 'w', 'd', 'h', 'axis',
              'radius', 'plan', 'profile', 'grain', 'rotate', 'faces', 'thicknessAxis',
              'bands', 'trims', 'core', 'rough', 'final', 'tilted')
    result = {k: p.get(k) for k in fields}
    for key in ('operations', 'hardware'):
        result[key] = [{k: v for k, v in row.items() if k not in
                        ('id', 'jointId', 'mate', 'hole', 'legacy', 'source')} for row in p[key]]
    return result


def _fitting_key(row):
    return (category(row), row['type'], row.get('manufacturer') or '', row.get('code') or '',
            row['name'], row.get('unit') or 'ks')


def _axis(p, op, deep=False):
    """Project entry (or bottom) and inward normal into a closed cabinet frame."""
    face = op['face']
    axis = 'xyz'.index(face[0])
    sign = 1 if face[1] == '-' else -1
    xyz = [op['u'], op['v']]
    xyz.insert(axis, (0 if sign > 0 else p[SIZE[face[0]]]) + (sign * op['depth'] if deep else 0))
    x, y = p['x'] + xyz[0], p['y'] + xyz[1]
    normal = [0, 0, 0]
    normal[axis] = sign
    cx, cy, angle = p.get('hinge') or (p['x'] + p['w'] / 2, p['y'] + p['d'] / 2, p.get('angle', 0))
    s, c = math.sin(math.radians(angle)), math.cos(math.radians(angle))
    point = (cx + (x-cx)*c - (y-cy)*s, cy + (x-cx)*s + (y-cy)*c, p['z'] + xyz[2])
    return point, (normal[0]*c - normal[1]*s, normal[0]*s + normal[1]*c, normal[2])


def _mates(p, q, h, first, second):
    kind = h['type']
    if kind not in ('dowel', 'screw', 'confirmat', 'bolt'):
        return
    label = f"{p['id']} × {q['id']} · {h['name']}"
    # A screw enters from the outside and traverses the first panel.
    through = kind in ('screw', 'confirmat')
    reverse = 1 if through else -1
    if len(first) != h['count'] or len(second) != h['count']*(2 if kind == 'bolt' else 1):
        raise ValueError(f"{label} · počet vrtání neodpovídá množství {h['count']} ks.")
    ends = [(*_axis(q, o), o) for o in second]
    for a in first:
        tip, inward = _axis(p, a, through)
        if bool(a.get('through')) != through:
            raise ValueError(f'{label} · zkontrolujte průchod prvním dílcem.')
        mate = next((i for i, (origin, normal, _) in enumerate(ends)
                     if math.dist(origin, tip) < EPS and math.dist(normal, [v*reverse for v in inward]) < EPS), None)
        if mate is None:
            raise ValueError(f"{label} · otvor {a['face'].upper()} v U {a['u']:g}, V {a['v']:g} nemá souosý protikus.")
        b = ends.pop(mate)[2]
        if b.get('through'):
            raise ValueError(f'{label} · předvrtání provrtá protikus.')
        if kind == 'dowel':
            if abs(a['diameter']-b['diameter']) > EPS:
                raise ValueError(f'{label} · nesouhlasí průměry vrtání.')
            dims = re.search(r'(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*mm', h['name'], re.I)
            if dims:
                diameter, length = (float(v.replace(',', '.')) for v in dims.groups())
                if abs(a['diameter']-diameter) > EPS or not a['depth'] < length <= a['depth'] + b['depth'] + EPS:
                    raise ValueError(f'{label} · vrtání neodpovídá průměru nebo délce kolíku.')
        if through and a['diameter'] <= b['diameter']:
            raise ValueError(f'{label} · předvrtání musí být menší než průchozí otvor.')


def _seating(p):
    # A second guard for physical bores. This also covers manually constructed
    # exchange data that has never been through the editor conflict detector.
    bores = defaultdict(list)
    pockets = defaultdict(list)
    for i, op in enumerate(p['operations'], 1):
        if op['kind'] == 'drill':
            bores[op['face']].append((i, op))
        if op['kind'] in ('slot', 'pocket', 'cutout') and not op.get('points'):
            pockets[op['face']].append((i, op))
    for face, rows in bores.items():
        opposite = bores.get(face[0]+'-', ()) if face[1] == '+' else ()
        thickness = p[SIZE[face[0]]]
        for i, a in rows:
            r = a['diameter']/2
            tag = f"{p['id']} · {p['name']} · {face.upper()} · otvor {i}"
            if not a.get('through') and a['depth'] >= thickness-EPS:
                raise ValueError(f'{tag} · slepý otvor prochází celým dílcem.')
            for j, b in opposite:
                overlap = a['depth'] + b['depth'] - thickness
                if overlap < -EPS:
                    continue
                delta = math.hypot(a['u']-b['u'], a['v']-b['v'])
                if delta < r+b['diameter']/2-EPS:
                    amount = f'{max(0, overlap):.5f}'.rstrip('0').rstrip('.').replace('.', ',')
                    raise ValueError(f'{tag} a otvor {j} z opačné strany se potkají o {amount} mm. '
                                     'Zkraťte hloubku nebo přesuňte vrtání.')
            for j, b in pockets.get(face, ()):
                if (b['u']-EPS <= a['u']-r and b['u']+b['width']+EPS >= a['u']+r and
                    b['v']-EPS <= a['v']-r and b['v']+b['height']+EPS >= a['v']+r and
                    b['depth']+EPS >= a['depth']):
                    raise ValueError(f'{tag} · operace {j} odebere celé uložení vrtání. '
                                     'Přesuňte otvor nebo upravte drážku či kapsu.')


def _stock(data, parts):
    if 'materials' in data:
        raw = defaultdict(lambda: [0, 0., 0.])
        for p in parts.values():
            axis = p.get('axis')
            rod = False
            if axis:
                u, v = 'xyz'.replace(axis, '')
                rod = abs(p[SIZE[u]]-p[SIZE[v]]) < 1e-8 and p[SIZE[axis]] > p[SIZE[u]]
            t = p['thicknessAxis']
            u, v = 'xyz'.replace(t, '')
            key = p['code'], p['material'], p.get('decor'), p.get('final', p)[SIZE[t]], rod
            row = raw[key]
            row[0] += 1
            if rod:
                row[2] += p[SIZE[axis]]
            else:
                row[1] += p['rough'][SIZE[u]]*p['rough'][SIZE[v]]/1e6
        for line in data['materials']:
            key = line['code'], line['material'], line.get('decor'), line['thickness'], bool(line.get('rod'))
            expected = raw.pop(key, None)
            if (not expected or line['quantity'] != expected[0] or
                    abs(line['area']-expected[1]) > 1e-8 or abs(line.get('length', 0)-expected[2]) > EPS):
                raise ValueError(f"Materiál {line['code']} · zkontrolujte dekor, tloušťku a spotřebu podle dílců.")
        if raw:
            raise ValueError(f'Materiál {next(iter(raw))[0]} chybí v souhrnu spotřeby.')
    if 'edges' in data:
        tape = defaultdict(lambda: [0, 0.])
        def key(e):
            return tuple(e.get(k) for k in ('code', 'type', 'material', 'decor', 'color', 'thickness', 'width'))
        for p in parts.values():
            for e in p['bands']:
                count = tape[key(e)]
                count[0] += 1
                count[1] += e['length']
        for e in data['edges']:
            raw = tape.pop(key(e), None)
            if not raw or raw[0] != e.get('quantity', e.get('count')) or abs(raw[1]-e['length']) > EPS:
                raise ValueError(f"Páska {e.get('code', '')} · nesouhlasí popis, množství nebo délka.")
        if tape:
            raise ValueError(f'Páska {next(iter(tape))[0]} chybí v přehledu spotřeby.')


def validate_derived(data, parts):
    _stock(data, parts)
    for p in parts.values():
        _seating(p)
    for line in data['bom']:
        if not line['ids'] or line['id'] not in line['ids']:
            raise ValueError('Kusovník · chybí vzor dílce.')
        expected = _identity(line)
        for key in line['ids']:
            p = parts[key]
            if p.get('quantity', 1) != 1:
                raise ValueError(f'{key} · fyzický dílec má mít množství 1.')
            _difference(expected, _identity(p), 'Kusovník · '+key)
    index = {(p['productId'], p.get('key')): p for p in parts.values() if 'key' in p}
    if len(index) != sum('key' in p for p in parts.values()):
        raise ValueError('Duplicitní označení instance dílce v jednom výrobku.')
    hardware = Counter()
    drill_map = defaultdict(list)
    for p in parts.values():
        for op in p['operations']:
            if op.get('jointId'):
                drill_map[p['id'], op['jointId'], op['mate']].append(op)
    for p in parts.values():
        for h in p['hardware']:
            if type(h['count']) is not int or h['count'] < 1:
                raise ValueError(f"{p['id']} · neplatný počet součástí.")
            hardware[_fitting_key(h)] += h['count']
            joint = h.get('jointId')
            if not joint:
                continue
            q = index.get((p['productId'], h.get('mate')))
            if not q:
                raise ValueError(f"{p['id']} · {h['name']} · chybí protikus {h.get('mate', '')}.")
            _mates(p, q, h, drill_map[p['id'], joint, q['key']], drill_map[q['id'], joint, p['key']])
    if 'hardware' in data:
        billed = {}
        for h in data['hardware']:
            key = _fitting_key(h)
            if key in billed or h['count'] != hardware[key]:
                raise ValueError(f"Nákup · {h['name']} · uvedeno {h['count']}, podle dílců {hardware[key]}.")
            billed[key] = h['count']
        if hardware != billed:
            raise ValueError('Nákup · seznam kování je neúplný.')
