"""Verify the independently supplied shopping list against physical allocations."""
from collections import Counter
from math import isclose, isfinite

from production30_geometry import SIZE, dimensions

LABELS = {'sheet': 'Deska', 'rod': 'Tyč', 'tape': 'Páska', 'fastener': 'Spojovací materiál',
          'hardware': 'Kování', 'unplaced': 'Mimo nářez'}
CONNECTORS = {'dowel', 'confirmat', 'cam', 'screw', 'bolt', 'connector', 'insert',
              'biscuit', 'cabineo', 'minifix', 'rastex'}
FIELDS = ('kind', 'code', 'name', 'decor', 'width', 'height', 'thickness', 'manufacturer',
          'type', 'color', 'unit', 'reason')


def category(item):
    if item.get('category') in ('hardware', 'fastener'):
        return item['category']
    return 'fastener' if item.get('type') in CONNECTORS else 'hardware'


def _key(row):
    return tuple(row.get(k, '') for k in FIELDS)


def is_rod(p):
    if not p.get('axis'):
        return False
    a, b, length = dimensions(p, p['axis'])
    return abs(a-b) < 1e-8 and length > a


def _expected(data):
    cutting = data['cutting']
    skipped = set(cutting['skipped'])
    for s in cutting['sheets']:
        yield (dict(kind='sheet', code=s['code'], name=s['material'], decor=s.get('decor', ''),
                    width=s['width'], height=s['height'], thickness=s['thickness'], unit='ks'),
               1, [r['id'] for r in s['placements']])
    for p in data['parts']:
        ids = [p['id']]
        if p.get('axis') or p['id'] in skipped:
            length, width, thickness = dimensions(p, basis='rough')
            base = dict(code=p['code'], name=p['material'], decor=p.get('decor', ''), thickness=thickness)
            if is_rod(p):
                yield dict(**base, kind='rod', unit='m'), p[SIZE[p['axis']]]/1000, ids
            else:
                yield (dict(**base, kind='unplaced', unit='ks', width=length, height=width,
                            reason=cutting['reasons'][p['id']]), 1, ids)
        for b in p['bands']:
            yield (dict(kind='tape', code=b.get('code', ''), name=b['material'], decor=b.get('decor', ''),
                        type=b.get('type', ''), color=b.get('color', ''), width=b['width'],
                        thickness=b['thickness'], unit='m'), b['length']/1000, ids)
        for h in p['hardware']:
            yield (dict(kind=category(h), code=h.get('code', ''), name=h['name'],
                        manufacturer=h.get('manufacturer') or '', type=h.get('type', ''),
                        unit=h.get('unit') or 'ks'), h['count'], ids)


def _validate_joints(parts):
    # The same joint recipe may be repeated along an array or on another product.
    # Check each actual pair separately, including the two-component joint types.
    index = {(p['productId'], p.get('key')): p for p in parts}
    drills = Counter()
    for p in parts:
        for op in p['operations']:
            if op.get('jointId') and op['kind'] == 'drill':
                drills[p['id'], op['jointId'], op['mate']] += 1
    roles = {'dowel': (1, 1, None), 'confirmat': (1, 1, None), 'screw': (1, 1, None),
             'shelf': (1, 0, None), 'cam': (2, 1, 'bolt'), 'bolt': (1, 2, 'cam'),
             'hinge': (3, 2, 'plate'), 'plate': (2, 3, 'hinge')}
    paid = {}
    for p in parts:
        for h in p['hardware']:
            joint, role = h.get('jointId'), h.get('type')
            if not joint or role not in roles:
                continue
            other = h['mate']
            token = (p['productId'], joint, frozenset((p['key'], other)))
            label = f"Nákup • {p['id']} • {h['name']}"
            pair = paid.setdefault(token, {})
            if role in pair:
                raise ValueError(f'{label} • součást je u stejného spoje započtena dvakrát.')
            pair[role] = h['count']
            first, second, _ = roles[role]
            mate = index.get((p['productId'], other))
            if drills[p['id'], joint, other] != first*h['count']:
                raise ValueError(f'{label} • počet kusů neodpovídá vrtání.')
            # A user can export a branch without its counterpart.
            if mate and drills[mate['id'], joint, p['key']] != second*h['count']:
                raise ValueError(f'{label} • nesouhlasí počet otvorů v protilehlém dílci.')
    lookup = {p['id']: p for p in parts}
    for owner, joint, other in drills:
        p = lookup[owner]
        product = p['productId']
        if (product, other) in index and (product, joint, frozenset((p['key'], other))) not in paid:
            raise ValueError(f'Nákup • {owner} • pro vrtání spoje {joint} chybí součást.')
    for (product, joint, keys), pair in paid.items():
        if not all((product, key) in index for key in keys):
            continue
        for role, count in pair.items():
            partner = roles[role][2]
            if (partner and pair.get(partner) != count) or len(pair) != (2 if partner else 1):
                raise ValueError(f'Nákup • {product} • nesouhlasí součásti spoje {joint}.')


def validate_purchases(data):
    # Derive quantities from saw sheets, raw band lengths and real components.
    # Neither a grouped BOM row nor a corresponding machining operation incurs a charge.
    _validate_joints(data['parts'])
    totals, links = {}, {}
    for row, quantity, ids in _expected(data):
        key = _key(row)
        totals[key] = totals.get(key, 0) + quantity
        links.setdefault(key, set()).update(ids)
    for row in data['purchases']:
        key = _key(row)
        label = f"Nákup • {row.get('code', '')} {row.get('name', '')}"
        if key not in totals:
            raise ValueError(f'{label} • neznámá nebo duplicitní položka.')
        quantity = row.get('quantity')
        if (type(quantity) not in (int, float) or not isfinite(quantity) or quantity <= 0 or
                not isclose(quantity, totals.pop(key), rel_tol=1e-12, abs_tol=1e-9)):
            raise ValueError(f'{label} • množství nesouhlasí s výrobními podklady.')
        ids = row.get('ids', [])
        if len(ids) != len(links[key]) or set(ids) != links[key]:
            raise ValueError(f'{label} • seznam dílců nesouhlasí s výrobními podklady.')
    if totals:
        kind, code, name, *_ = next(iter(totals))
        raise ValueError(f'Nákup • chybí položka {LABELS[kind]} {code} {name}.')
