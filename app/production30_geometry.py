"""Dílna manufacturing coordinates in millimetres. All faces use positive U and V."""
import math


SIZE = {'x': 'w', 'y': 'd', 'z': 'h'}
FACES = ('x-', 'x+', 'y-', 'y+', 'z-', 'z+')
KINDS = dict(drill='Vrtání', slot='Drážka', pocket='Kapsa', contour='Kontura',
             cutout='Výřez', chamfer='Sražení', round='Zaoblení')
EDGE_OPS = ('chamfer', 'round')


def tape_type(band):
    return {'veneer': 'Dýha', 'custom': 'Vlastní'}.get(band['type'], band['type'])


def axes(axis):
    """Local U, V, thickness axis. Same convention as machining30.js."""
    return {'x': 'yzx', 'y': 'xzy', 'z': 'xyz'}[axis]


def dimensions(part, axis=None, basis='finished'):
    # A sloping factory top has a developed blank in its own plane. Its XZ
    # profile still lives in product coordinates, including signed heights.
    source = part if basis == 'finished' else part[basis]
    if axis is None and basis == 'finished' and part.get('tilted'):
        source = part['final']
    return tuple(source[SIZE[a]] for a in axes(axis or part['thicknessAxis']))


def point(part, face, u, v, depth=0):
    """Convert from face coordinates to the part's XYZ coordinate system."""
    axis = face[0]
    t = depth if face[1] == '-' else part[SIZE[axis]] - depth
    c = dict(zip(axes(axis), (u, v, t)))
    return c['x'], c['y'], c['z']


def direction(face):
    return ('+' if face[1] == '-' else '-') + face[0].upper()


def rect(u, v, w, h):
    return [(u, v), (u+w, v), (u+w, v+h), (u, v+h)]


def profile_axis(part):
    if part.get('axis'):
        return part['axis']
    if part.get('plan'):
        return 'z'
    if part.get('profile'):
        return 'y'
    return part['thicknessAxis']


def corner_radius(part):
    return min(part['radius'], part['w']/2, part['d']/2, part['h']/2)


def views(part):
    """Unmachined stock outline plus one work plane for each additional setup."""
    return list(dict.fromkeys([profile_axis(part)+'+', *(op['face'] for op in part['operations'])]))


def outline(part, face):
    """Polygon of the stock. For the end of a rod this is the ellipse bounds."""
    axis = face[0]
    if axis == 'z' and part.get('plan'):
        return part['plan']
    if axis == 'y' and part.get('profile'):
        return part['profile']
    w, h, _ = dimensions(part, axis)
    return rect(0, 0, w, h)


def edge_line(part, face, edge):
    w, h, _ = dimensions(part, face[0])
    a, b, _ = axes(face[0])
    high = edge[1] == '+'
    if edge[0] == a:
        x = w if high else 0
        return (x, 0), (x, h)
    if edge[0] == b:
        y = h if high else 0
        return (0, y), (w, y)
    raise ValueError('Hrana musí ležet na sousední ploše.')


def path(part, op):
    if op['kind'] in EDGE_OPS:
        return edge_line(part, op['face'], op['edge'])
    if 'points' in op and op['points']:
        return op['points']
    return rect(op['u'], op['v'], op['width'], op['height'])


def number(value, lower=-1e6, upper=1e6):
    if type(value) not in (int, float) or not lower <= value <= upper:
        raise ValueError('Neplatné číslo nebo rozměr mimo rozsah.')
    return value


def validate_polygon(points):
    if not isinstance(points, list) or not 3 <= len(points) <= 1500:
        raise ValueError('Obrys vyžaduje 3 až 1500 vrcholů.')
    area = 0
    for i, (x, y) in enumerate(points):
        number(x)
        number(y)
        a, b = points[i-1]
        if math.hypot(x-a, y-b) < 1e-6:
            raise ValueError('Dva sousední vrcholy obrysu splývají.')
        area += a*y - b*x
    if abs(area) < 1e-6:
        raise ValueError('Plocha obrysu je nulová.')


def validate_operation(part, op):
    kind, face = op['kind'], op['face']
    if face not in FACES or kind not in KINDS:
        raise ValueError('Neznámá pracovní plocha nebo druh operace.')
    w, h, t = dimensions(part, face[0])
    depth = number(op['depth'], 1e-6, t+1e-6)
    if op.get('through') and not math.isclose(depth, t, abs_tol=1e-6):
        raise ValueError('Průchozí operace musí projít celým dílcem.')
    if kind in EDGE_OPS:
        if op['edge'] not in FACES:
            raise ValueError('Neznámá hrana.')
        edge_line(part, face, op['edge'])
        span = part[SIZE[op['edge'][0]]]
        if kind == 'round':
            expected = number(op['radius'], 1e-6, span)
        else:
            angle = number(op['angle'], 1e-6, 90-1e-6)
            expected = number(op['width'], 1e-6, span) * math.tan(math.radians(angle))
        if not math.isclose(expected, depth, abs_tol=1e-5):
            raise ValueError('Hloubka úpravy hrany neodpovídá zadanému profilu.')
        return
    if kind == 'drill':
        r = number(op['diameter'], 1e-6, max(w, h))/2
        u, v = number(op['u']), number(op['v'])
        points = [(u-r, v-r), (u+r, v+r)]
    elif op.get('points') or kind == 'contour':
        if kind == 'contour' and op.get('side') not in ('inner', 'outer'):
            raise ValueError('U kontury chybí strana frézování.')
        points = op['points']
        validate_polygon(points)
    else:
        for key in ('width', 'height'):
            number(op[key], 1e-6)
        points = path(part, op)
    if any(not (-1e-6 <= u <= w+1e-6 and -1e-6 <= v <= h+1e-6) for u, v in points):
        raise ValueError('Geometrie operace leží mimo pracovní plochu.')


def validate_part(part):
    for basis in ('finished', 'core', 'rough'):
        for n in dimensions(part, basis=basis):
            number(n, 1e-6)
    for key in ('x', 'y', 'z', 'angle'):
        number(part.get(key, 0))
    if part.get('hinge'):
        x, y, angle = part['hinge']
        for value in (x, y, angle):
            number(value)
    if part['grain'] not in ('', *axes(part['thicknessAxis'])[:2]) or type(part['rotate']) is not bool:
        raise ValueError('Ověřte směr vláken a povolení otáčení.')
    if sum(bool(part.get(k)) for k in ('axis', 'profile', 'plan', 'radius')) > 1:
        raise ValueError('Dílec má nejednoznačný tvar.')
    if part.get('radius'):
        number(part['radius'], 1e-6)
        if part['operations']:
            raise ValueError('Plošné obrábění nelze použít na čalounění.')
    if part.get('axis') and (part['axis'] not in SIZE or part['operations']):
        raise ValueError('Tyč vyžaduje platnou osu a dílec bez plošného obrábění.')
    for field in ('plan', 'profile'):
        if part.get(field):
            validate_polygon(part[field])
    for i, op in enumerate(part['operations'], 1):
        try:
            validate_operation(part, op)
        except (ValueError, KeyError, TypeError) as error:
            raise ValueError(f'Operace {i} • {error}') from error
    final = part['final'] if part.get('tilted') else part
    expected = {key: final[key] for key in SIZE.values()}
    seen = set()
    for band in part['bands']:
        edge = band['edge']
        if edge in seen or edge not in FACES or edge[0] == part['thicknessAxis']:
            raise ValueError('Neplatná olepovaná hrana.')
        seen.add(edge)
        for key in ('width', 'thickness', 'length'):
            number(band[key], 1e-6)
        expected[SIZE[edge[0]]] -= band['thickness']
        t = part['thicknessAxis']
        net = part[next(size for axis, size in SIZE.items() if axis not in (edge[0], t))]
        allowance = number(band.get('allowance', 0), 0)
        if abs(band['length']-net-allowance) > 1e-6 or band['width']+1e-6 < part[SIZE[t]]:
            raise ValueError('Délka nebo šířka pásky neodpovídá rozměrům dílce.')
    if any(abs(part['core'][key]-n) > 1e-6 for key, n in expected.items()):
        raise ValueError('Rozměry jádra neodpovídají tloušťkám pásek.')
    if 'trims' in part:
        for edge, trim in part['trims'].items():
            if edge not in FACES or edge[0] == part['thicknessAxis']:
                raise ValueError('Přídavek leží na neplatné hraně.')
            expected[SIZE[edge[0]]] += number(trim, 0)
        if any(abs(part['rough'][key]-n) > 1e-6 for key, n in expected.items()):
            raise ValueError('Hrubý rozměr neodpovídá přídavkům na formátování.')
