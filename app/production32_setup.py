"""Convert finished part coordinates to one declared workpiece setup.

Product/design mirroring is already resolved. Saw placement and display camera
never enter this transform. STEP and the reference PDFs always remain finished.
"""
from production30_geometry import SIZE, axes, dimensions, edge_line, validate_operation
from production30_tables import Table

BASES = {'finished': 'HOTOVY', 'core': 'JADRO', 'rough': 'HRUBY'}
BASIS_NAMES = {'finished': 'hotový dílec', 'core': 'jádro bez pásek', 'rough': 'hrubý formát'}
SIDES = {'x-': 'zleva', 'x+': 'zprava', 'y-': 'zezadu', 'y+': 'zepředu', 'z-': 'zdola', 'z+': 'shora'}


def setup_folder(profile):
    basis = profile.get('workBasis', 'finished')
    if basis == 'finished' and not profile.get('alongGrain'):
        return 'DXF'
    return 'Obrabeni/'+BASES[basis]+('_LETA' if profile.get('alongGrain') else '')+'/DXF'


def basis_offset(part, basis):
    offset = dict.fromkeys('xyz', 0)
    if basis != 'finished':
        for b in part['bands']:
            if b['edge'][1] == '-':
                offset[b['edge'][0]] = b['thickness']
        if basis == 'rough':
            for key, trim in part.get('trims', {}).items():
                if key[1] == '-':
                    offset[key[0]] -= trim
    return offset


def convert(part, profile):
    """Coordinate vectors are represented by a signed permutation and translation."""
    basis = profile.get('workBasis', 'finished')
    a, b, t = axes(part['thicknessAxis'])
    rotate = profile.get('alongGrain') and part.get('grain') == b
    if basis == 'finished' and not rotate:
        return part
    source = part if basis == 'finished' else part[basis]
    shaped = any(part.get(k) for k in ('profile', 'plan', 'tilted', 'axis', 'radius'))
    resized = any(abs(source[k]-part[k]) > 1e-8 for k in SIZE.values())
    if shaped and (rotate or resized or part['bands'] or part.get('trims')):
        raise ValueError(f"{part['id']} · převod atypického obrysu na zvolené upnutí není ověřen. "
                         'Použijte hotový dílec bez otočení nebo náhled.')
    delta = basis_offset(part, basis)
    remap = {a: b, b: a, t: t} if rotate else {x: x for x in 'xyz'}
    minus = a if rotate else ''
    result = dict(part, operations=[])
    for old, new in remap.items():
        result[SIZE[new]] = source[SIZE[old]]

    def side(key):
        sign = key[1]
        if key[0] == minus:
            sign = '+' if sign == '-' else '-'
        return remap[key[0]]+sign

    taped = {band['edge'] for band in part['bands']}
    for i, op in enumerate(part['operations'], 1):
        face, kind = op['face'], op['kind']
        u, v, norm = axes(face[0])
        target_face = side(face)
        nu, nv, _ = axes(target_face[0])
        label = f"{part['id']} · operace {i} · {face.upper()}"

        def project(x, y):
            coords = {}
            for key, val in ((u, x), (v, y)):
                pos = val - delta[key]
                coords[remap[key]] = source[SIZE[key]] - pos if key == minus else pos
            return coords[nu], coords[nv]

        # A hole drilled through the edge before taping will no longer be accessible.
        if basis != 'finished' and (face in taped or
                                    (op.get('through') and any(e[0] == norm for e in taped))):
            raise ValueError(f'{label} · páska by zakryla otvor nebo obrábění. '
                             'Vyberte obrábění po olepení.')
        new = dict(op, face=target_face)
        if op.get('through'):
            new['depth'] = source[SIZE[norm]]
        else:
            # Positive oversize increases penetration to reach the original floor.
            oversize = (-delta[norm] if face[1] == '-' else
                        source[SIZE[norm]] + delta[norm] - part[SIZE[norm]])
            new['depth'] = op['depth'] + oversize
        if kind == 'drill':
            new['u'], new['v'] = project(op['u'], op['v'])
        elif kind in ('chamfer', 'round'):
            if resized or any(delta.values()):
                raise ValueError(f'{label} · profil hrany lze předat pouze pro hotovou hranu.')
            new['edge'] = side(op['edge'])
            (new['u'], new['v']), new['end'] = edge_line(result, target_face, new['edge'])
        else:
            if op.get('side') == 'outer' and (resized or any(delta.values())):
                raise ValueError(f'{label} · vnější konturu ověřte na hotovém dílci.')
            if op.get('points'):
                pts = new['points'] = [project(x, y) for x, y in op['points']]
            else:
                pts = [project(op['u'], op['v']), project(op['u']+op['width'], op['v']+op['height'])]
            xs, ys = zip(*pts)
            new.update(u=min(xs), v=min(ys), width=max(xs)-min(xs), height=max(ys)-min(ys))
        try:
            validate_operation(result, new)
        except ValueError as exc:
            raise ValueError(f'{label} · {BASIS_NAMES[basis]} · {exc}') from exc
        result['operations'].append(new)
    return result


def setup_table(data, work):
    """Explicitly describe even a face whose projected rectangle is unchanged."""
    profile = data['profile']
    basis = profile.get('workBasis', 'finished')
    rows = []
    for p, q in zip(data['parts'], work, strict=True):
        a, b, t = axes(p['thicknessAxis'])
        rotate = profile.get('alongGrain') and p.get('grain') == b
        source = {a: b+'+', b: a+'-', t: t+'+'} if rotate else {k: k+'+' for k in 'xyz'}
        for i, (op, new) in enumerate(zip(p['operations'], q['operations'], strict=True), 1):
            face = new['face']
            u, v, _ = axes(face[0])
            rows.append([data.get('jobId', ''), data.get('revision', ''), q['id'], i, op.get('id'),
                         BASES[basis], op['face'].upper(), face.upper(), source[u].upper(),
                         source[v].upper(), *dimensions(q, face[0]), new['u'], new['v'],
                         new['depth'], new.get('diameter'), new['kind'], 'Ano' if new.get('through') else 'Ne',
                         face[0].upper() + ('-' if face[1] == '+' else '+')])
    return Table('upnuti', 'Upnutí', ['Zakázka', 'Revize', 'Dílec', 'Pořadí', 'Operace ID', 'Stav',
                 'Původní strana', 'Strana DXF', 'Směr U z návrhu', 'Směr V z návrhu',
                 'Formát U mm', 'Formát V mm', 'Rozměr kolmo mm', 'U mm', 'V mm',
                 'Hloubka mm', 'Průměr mm', 'Typ', 'Skrz', 'Vstup'], rows)
