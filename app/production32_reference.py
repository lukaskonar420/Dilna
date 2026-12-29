"""Receiver-side interpretation of a confirmed job, independent of all writers.

No exporter, machining, grouping or model methods are imported.  The original
ordered rows are interpreted as physical allocations, never regrouped by the
writer's identity key.  Work setup is checked by inverse projection into the
original part coordinate system.  All computations are in millimetres.
"""
from dataclasses import dataclass
import math

S = dict(zip('xyz', 'wdh'))
T = {'fastener': 'Spojovací materiál', 'hardware': 'Kování', 'rod': 'Tyč',
     'sheet': 'Deska', 'unplaced': 'Mimo nářez', 'tape': 'Páska'}
K = {'drill': 'Vrtání', 'cutout': 'Výřez', 'pocket': 'Kapsa', 'round': 'Zaoblení',
     'slot': 'Drážka', 'contour': 'Kontura', 'chamfer': 'Sražení'}
STATE = {'finished': 'HOTOVY', 'rough': 'HRUBY', 'core': 'JADRO'}


@dataclass
class Schema:
    key: str
    title: str
    headings: list
    rows: list


def _check(ok, where):
    if not ok:
        raise ValueError(f'Kontrola proti návrhu · {where}.')


def _plane(axis):
    return 'xyz'.replace(axis, '') + axis


def _inward(face):
    return face[0].upper() + ('-' if face[1] == '+' else '+')


def _bool(value):
    return 'Ano' if value else 'Ne'


def _entry(p, o, floor=False):
    axis = o['face'][0]
    normal = o['depth'] if floor else 0
    if o['face'].endswith('+'):
        normal = p[S[axis]] - normal
    point = [o['u'], o['v']]
    point.insert('xyz'.index(axis), normal)
    return dict(zip('xyz', point))


def _original_size(part, basis):
    if basis == 'finished':
        return part['final'] if part.get('tilted') else part
    return part[basis]


def _part(p):
    order = _plane(p['thicknessAxis'])
    sizes = [_original_size(p, basis)[S[axis]] for basis in ('finished', 'core', 'rough') for axis in order]
    return [p['product'], p['name'], p['code'], p['material'], p.get('decor', ''), *sizes,
            order.upper(), p['grain'].upper(), _bool(p['rotate']), len(p['operations']), len(p['bands'])]


def _fit(h):
    if h.get('category') in ('hardware', 'fastener'):
        return h['category']
    fasteners = ('dowel', 'screw', 'confirmat', 'cam', 'bolt', 'connector', 'insert',
                 'biscuit', 'cabineo', 'minifix', 'rastex')
    return 'fastener' if h['type'] in fasteners else 'hardware'


def _band(b):
    return {'veneer': 'Dýha', 'custom': 'Vlastní'}.get(b['type'], b['type'])


def _work_order(p, profile):
    u, v, t = _plane(p['thicknessAxis'])
    # For each output axis, which signed construction axis does it represent?
    if profile.get('alongGrain') and p['grain'] == v:
        return {u: v+'+', v: u+'-', t: t+'+'}
    return {k: k+'+' for k in 'xyz'}


def _saw(data):
    config = data['profile']
    columns = config.get('columns') or 'id product name quantity code material decor length width thickness grain rotate'.split()
    ids = {p['id']: p for p in data['parts']}
    rows = []
    for line in data['bom'] if config.get('bom') else data['parts']:
        p = ids[line['id']]
        if config.get('sheetOnly') and (p.get('axis') or p.get('radius')):
            continue
        a, b, t = _plane(p['thicknessAxis'])
        source = _work_order(p, config)
        dims = _original_size(p, config.get('basis', 'rough'))
        row = dict(p, rotate=int(p['rotate']), thickness=dims[S[t]], grainUV='',
                   quantity=len(line['ids']) if config.get('bom') else 1)
        for out, axis, field in [('U',a,'length'), ('V',b,'width')]:
            code, sign = source[axis]
            row[field] = dims[S[code]]
            row['axis'+out] = ('−' if sign == '-' else '')+code.upper()
            if code == p['grain']:
                row['grainUV'] = out
            for edge in p['bands']:
                if edge['edge'][0] == code:
                    pos = '1' if sign == edge['edge'][1] else '0'
                    row[f'edge{out}{pos}'] = edge.get('code') or edge['material']
        rows.append([row.get(k, '') for k in columns])
    titles = config.get('headers') or {}
    return Schema('profil', 'Profil', [titles.get(k, k) for k in columns], rows)


def _check_work(p, q, profile, data, result):
    basis = profile.get('workBasis', 'finished')
    axes = _work_order(p, profile)
    offsets = {a: 0. for a in 'xyz'}
    if basis != 'finished':
        for tape in p['bands']:
            if tape['edge'][1] == '-':
                offsets[tape['edge'][0]] += tape['thickness']
        if basis == 'rough':
            for a in 'xyz':
                offsets[a] -= p.get('trims', {}).get(a+'-', 0)
    size = p if basis == 'finished' else p[basis]
    for out, orig in axes.items():
        _check(abs(q[S[out]]-size[S[orig[0]]]) < 1e-7, p['id']+' · rozměr upnutí '+out.upper())
    _check(len(q['operations']) == len(p['operations']), p['id']+' · počet operací při upnutí')

    def back(xyz):
        point = {}
        for new, value in xyz.items():
            orig, sign = axes[new]
            point[orig] = offsets[orig] + (value if sign == '+' else q[S[new]]-value)
        return point

    def side(key):
        orig, sign = axes[key[0]]
        return orig + ('+' if key[1] == sign else '-')

    for i, (op, out) in enumerate(zip(p['operations'], q['operations']), 1):
        face = out['face']
        label = f"{p['id']} · upnutí {face.upper()} · operace {i}"
        _check(side(face) == op['face'], label+' · záměna plochy')
        _check(all(out.get(key) == op.get(key) for key in ('id', 'kind', 'diameter', 'through', 'side')),
               label+' · označení, druh, průchod nebo průměr')
        u, v, t = _plane(face[0])
        x, y, z = _plane(op['face'][0])
        if out.get('through'):
            _check(abs(out['depth'] - q[S[t]]) < 1e-7, label+' · průchod')
        else:
            bottom = back(_entry(q, out, True))
            _check(abs(bottom[z] - _entry(p, op, True)[z]) < 1e-7, label+' · hloubka')

        def project(pt):
            pos = back({u: pt[0], v: pt[1]})
            return pos[x], pos[y]

        if op['kind'] == 'drill':
            _check(math.dist(project([out['u'], out['v']]), [op['u'], op['v']]) < 1e-7, label+' · střed otvoru')
        elif op['kind'] in ('round','chamfer'):
            _check(side(out['edge']) == op['edge'], label+' · hrana')
            _check(all(op.get(k) == out.get(k) for k in ('radius', 'angle', 'width')), label+' · profil hrany')
        elif op.get('points'):
            _check(len(op['points']) == len(out['points']) and
                   all(math.dist(project(a), b) < 1e-7 for a, b in zip(out['points'], op['points'])),
                   label+' · vrcholy kontury')
        else:
            a = project([out['u'], out['v']])
            b = project([out['u']+out['width'], out['v']+out['height']])
            _check(math.dist((min(a[0], b[0]), min(a[1], b[1]), abs(a[0]-b[0]), abs(a[1]-b[1])),
                             (op['u'], op['v'], op['width'], op['height'])) < 1e-7, label+' · rozměry a poloha')
        result.append([data.get('jobId',''), data.get('revision',''), p['id'], i, op.get('id'),
                       STATE[basis], op['face'].upper(), face.upper(), axes[u].upper(), axes[v].upper(),
                       q[S[u]], q[S[v]], q[S[t]], out['u'], out['v'], out['depth'], op.get('diameter'),
                       op['kind'], _bool(op.get('through')), _inward(face)])


def controls(data, manifest, work):
    profile = data['profile']
    candidates = []
    if 'csv' in manifest['formats']:
        candidates.append(_saw(data))
    if work:
        rows = []
        _check(len(data['parts']) == len(work), 'počet dílců při upnutí')
        for part, actual in zip(data['parts'], work):
            _check(part['id'] == actual['id'], part['id']+' · rozdílné označení upnutí')
            _check_work(part, actual, profile, data, rows)
        candidates.append(Schema('upnuti', 'Upnutí', manifest['tables']['upnuti']['columns'], rows))
    return candidates


def reference_tables(data, manifest):
    parts = data['parts']
    rows = {k: [] for k in 'kusovnik dilce materialy operace hrany pasky kovani nakup_kovani'.split()}
    ids = {(p['productId'], p['key']): p['id'] for p in parts if 'key' in p}
    physical = {p['id']: p for p in parts}
    if 'purchases' in data:
        rows.update(spoje=[], nakup=[])
    for line in data['bom']:
        p = physical[line['id']]
        rows['kusovnik'].append([p['id'], len(line['ids']), *_part(p), ', '.join(line['ids'])])
    for p in parts:
        key = p['id']
        rows['dilce'].append([key, *_part(p), *(p.get(k, 0) for k in ('x','y','z','angle')),
                              p['productId'], p.get('axis'), p.get('radius')])

        def mate(row):
            return ids.get((p['productId'], row.get('mate')))

        def vertices(i, label, face, pts):
            for n, point in enumerate(pts or [], 1):
                rows.setdefault('vrcholy', []).append([key, i, label, face, n, *point])

        vertices(0, 'Obrys', 'Y+', p.get('profile'))
        vertices(0, 'Obrys', 'Z+', p.get('plan'))
        for i, op in enumerate(p['operations'], 1):
            face = op['face']
            fit = p['hardware'][op['fitting']]['id'] if 'fitting' in op else None
            name = K[op['kind']]
            kind = {'outer':'Vnější', 'inner':'Vnitřní'}.get(op.get('side'), '')
            fields = [key, i, op.get('id'), name, face.upper(), _inward(face),
                      'XYZ'.replace(face[0].upper(), ''), op['u'], op['v'], op.get('diameter'),
                      op['depth'], _bool(op.get('through')), op.get('width'), op.get('height'), kind,
                      op.get('edge'), op.get('radius'), op.get('angle'), *_entry(p, op).values(),
                      *(op.get('end') or [None, None]), fit, op.get('jointId'), mate(op)]
            if data['profile'].get('workBasis', 'finished') != 'finished' or data['profile'].get('alongGrain'):
                fields.append('HOTOVY · REFERENCE')
            rows['operace'].append(fields)
            vertices(i, name, face.upper(), op.get('points'))
        for b in p['bands']:
            rows['hrany'].append([key, b['edge'].upper(), b.get('code'), b['material'], _band(b), b.get('decor'),
                                  b.get('color'), b['thickness'], b['width'], b.get('trim', 0), b.get('netLength'),
                                  b.get('allowance', 0), b['length']])
        for h in p['hardware']:
            entry = [key, h.get('code'), h['name'], h['count'], h.get('id'), h.get('unit') or 'ks',
                     h.get('manufacturer'), T[_fit(h)], h.get('jointId'), mate(h)]
            rows['kovani'].append(entry)
            if 'spoje' in rows and _fit(h) == 'fastener':
                rows['spoje'].append(entry)
    for m in data.get('materials', []):
        rows['materialy'].append([m['code'], m['material'], m.get('decor'), m['thickness'],
                                 'Tyč' if m.get('rod') else 'Dílec', m['quantity'], m['area'], m.get('length', 0)/1000])
    for b in data.get('edges', []):
        rows['pasky'].append([b.get('code'), _band(b), b['material'], b.get('decor'), b.get('color'),
                              b['thickness'], b['width'], b.get('quantity', b.get('count')), b['length']])
    for h in data.get('hardware', []):
        rows['nakup_kovani'].append([h.get('code'), h['name'], h['count'], h.get('unit') or 'ks', h.get('manufacturer'), T[_fit(h)]])
    for r in data.get('purchases', []):
        rows['nakup'].append([T[r['kind']], r.get('code'), r['name'], r['quantity'], r['unit'], r.get('manufacturer'),
                              r.get('decor'), r.get('type'), r.get('color'), r.get('thickness'),
                              None if r['kind'] == 'tape' else r.get('width'), r.get('height'),
                              r.get('width') if r['kind'] == 'tape' else None, len(r['ids']), r.get('reason')])
    cutting = data.get('cutting', {})
    for i, sheet in enumerate(cutting.get('sheets', []), 1):
        for m in sheet['placements']:
            rows.setdefault('narez', []).append([i, m['id'], sheet['code'], sheet['material'], sheet.get('thickness'),
                       sheet['width'], sheet['height'], cutting['kerf'], m['x'], m['y'], m['w'], m['h'],
                       _bool(m['rotated']), m.get('first', '').upper(), sheet['utilization']])
    for key in cutting.get('skipped', []):
        rows.setdefault('mimo_plan', []).append([key, cutting.get('reasons', {}).get(key, '')])
    for row in data.get('consumables', []):
        rows.setdefault('spotreba_odhad', []).append([row['name'], row['quantity'], row['unit'], row['basis'], ', '.join(row['ids'])])
    expected = manifest['tables']
    _check(set(expected)-{'upnuti'} == set(rows), 'seznam tabulek')
    return [Schema(k, s['sheet'], s['columns'], rows[k]) for k, s in expected.items() if k != 'upnuti']
