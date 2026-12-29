"""Independent geometry checks on decoded DXF entities and reimported STEP solids.

No exporter coordinate function, outline/path generator or CAD cutter is used.
The tolerances below cover numeric file round trips only, not a workshop fit.
"""
from collections import defaultdict
import io
import math

SIZE = dict(zip('xyz', 'wdh'))
DXF_EPS = 1e-7
# Open CASCADE vertices are normally written at confusion precision (~1e-7 mm).
# A 1e-4 mm ceiling on imported extents remains 10x below a displayed micron.
STEP_EPS = 1e-4


def _check(ok, where):
    if not ok:
        raise ValueError(f'Kontrola geometrie · {where}.')


def _same(actual, expected, where, eps=DXF_EPS):
    if isinstance(expected, (list, tuple)):
        _check(len(actual) == len(expected), where+' · nesouhlasí počet hodnot')
        for a, b in zip(actual, expected):
            _same(a, b, where, eps)
    elif isinstance(expected, str):
        _check(actual == expected, f'{where} · místo {expected} je uvedeno {actual}')
    else:
        _check(abs(actual-expected) <= eps, f'{where} · očekáváno {expected:g}, načteno {actual:g}')


def _layer(entity, op, profile, where):
    kind = op['kind']
    prefix = profile.get('layers', {}).get(kind) or kind.upper()
    name = entity.dxf.layer
    _check(name in entity.doc.layers, where+' · chybí definice vrstvy '+name)
    if kind == 'outline':
        _same(name, prefix, where+' · vrstva obrysu')
        return
    _check(name.startswith(prefix+'_'), where+' · očekává se vrstva '+prefix)
    fields = name[len(prefix)+1:].split('_')
    expected = []
    if kind == 'contour':
        expected.append(op['side'].upper())
    if kind in ('chamfer', 'round'):
        expected.append(op['edge'].upper())
        expected.extend(['R', op['radius']] if kind == 'round' else ['W', op['width'], 'A', op['angle']])
    expected.extend(['THRU' if op.get('through') else 'DEPTH', op['depth']])
    _check(len(fields) == len(expected), where+' · neúplná vrstva '+name)
    for value, target in zip(fields, expected):
        _same(value if isinstance(target, str) else float(value), target, where+' · vrstva '+name)


def _rect(x, y, w, h):
    return [(x, y), (x+w, y), (x+w, y+h), (x, y+h)]


def _poly(entity, vertices, where):
    _check(entity.dxftype() == 'LWPOLYLINE' and entity.closed, where+' · otevřený nebo ztracený obrys')
    _same(entity.dxf.elevation, 0, where+' · rovina')
    _same(list(entity.get_points('xyb')), [(x, y, 0) for x, y in vertices], where+' · vrcholy')


def _stock(entity, p, face, w, h, where):
    if p.get('axis') == face[0]:
        if w == h:
            _check(entity.dxftype() == 'CIRCLE', where+' · kruhová tyč')
            _same(entity.dxf.radius, w/2, where+' · poloměr')
        else:
            _check(entity.dxftype() == 'ELLIPSE', where+' · eliptická tyč')
            _same(entity.dxf.ratio, min(w,h)/max(w,h), where+' · poměr poloos')
            _same(entity.dxf.major_axis, (w/2, 0, 0) if w > h else (0, h/2, 0), where+' · hlavní osa')
        _same(entity.dxf.center, (w/2, h/2, 0), where+' · střed')
    elif p.get('radius'):
        _check(entity.dxftype() == 'LWPOLYLINE' and entity.closed, where+' · zaoblený obrys')
        pts = list(entity.get_points('xyb'))
        r = min(p['radius'], p['w']/2, p['d']/2, p['h']/2)
        arcs = sorted((x, y, b) for x, y, b in pts if b)
        _same(arcs, sorted((x, y, math.sqrt(2)-1) for x, y in
                           [(w-r, 0), (w, h-r), (r, h), (0, r)]), where+' · zaoblení')
        _same(sorted({(x,y) for x,y,_ in pts}), sorted({(x, y) for x in (0, w) for y in (r, h-r)} |
                                                      {(x, y) for x in (r, w-r) for y in (0, h)}),
              where+' · krajní body')
    else:
        contour = p.get('plan') if face[0] == 'z' else p.get('profile') if face[0] == 'y' else None
        _poly(entity, contour or _rect(0, 0, w, h), where)


def check_dxf(raw, p, face, profile, where):
    import ezdxf
    doc = ezdxf.read(io.StringIO(raw.decode('utf-8')))
    _check(doc.units == 4 and doc.header['$MEASUREMENT'] == 1, where+' · měřítko musí být 1:1 v mm')
    entities = list(doc.modelspace())
    ops = [(i, o) for i, o in enumerate(p['operations'], 1) if o['face'] == face]
    _check(len(entities) == 1+len(ops), where+' · chybí obrys či operace')
    uv = 'xyz'.replace(face[0], '')
    w, h, t = (p[SIZE[a]] for a in uv+face[0])
    for entity in entities:
        _same(entity.dxf.get('extrusion', (0, 0, 1)), (0, 0, 1), where+' · převrácená rovina')
    base = entities[0]
    _layer(base, {'kind': 'outline'}, profile, where)
    _same([tag.value for tag in base.get_xdata('DILNA')], [p['id'], face, uv+face[0], t], where+' · strana obrysu')
    _stock(base, p, face, w, h, where)
    for entity, (i, op) in zip(entities[1:], ops):
        kind = op['kind']
        loc = f'{where} · operace {i}'
        _layer(entity, op, profile, loc)
        _same([tag.value for tag in entity.get_xdata('DILNA')],
              [face, kind, i, op['depth'], int(bool(op.get('through')))], loc+' · metadata')
        if kind == 'drill':
            _check(entity.dxftype() == 'CIRCLE', loc+' · chybí kružnice vrtání')
            _same(entity.dxf.center, (op['u'], op['v'], 0), loc+' · střed otvoru')
            _same(entity.dxf.radius*2, op['diameter'], loc+' · průměr')
        elif kind in ('round', 'chamfer'):
            _check(entity.dxftype() == 'LINE', loc+' · opracovaná hrana')
            _same(entity.dxf.start, (op['u'], op['v'], 0), loc+' · začátek hrany')
            _same(entity.dxf.end, (*op['end'], 0), loc+' · konec hrany')
        else:
            _poly(entity, op.get('points') or _rect(op['u'], op['v'], op['width'], op['height']), loc)


def _bounds(cad, shape):
    box = cad.Bnd_Box()
    cad.BRepBndLib.AddOptimal_s(shape, box, False, False)
    return box.Get()


def _each(cad, shape, kind):
    it = cad.TopExp_Explorer(shape, kind)
    while it.More():
        yield it.Current()
        it.Next()


def _read_step(cad, read, name):
    from OCP.TopAbs import TopAbs_SOLID
    raw = read(name)
    reader = cad.STEPControl_Reader()
    _check(reader.ReadStream('dilna.step', io.BytesIO(raw)) == cad.IFSelect_RetDone and reader.TransferRoots(),
           name+' · načtení těles')
    shape = reader.OneShape()
    _check(not shape.IsNull() and cad.BRepCheck_Analyzer(shape).IsValid(), name+' · neplatná topologie STEP')
    return list(_each(cad, shape, TopAbs_SOLID))


def _mass(cad, solid, curved=False):
    props = cad.GProp_GProps()
    # A full ellipse over one periodic face can alias Gaussian nodes. For
    # a 1800 x 1030 x 40 top the old estimate missed 23 mm³ and moved the
    # centroid by 0.32 mm despite a tiny reported error. Integrate volume
    # and first moments with adaptive Gauss–Kronrod on closed shells.
    # Flat boards with bored holes are faster with adaptive Gauss quadrature.
    # Both paths are exercised against analytical volumes and imported positions.
    if curved:
        error = cad.BRepGProp.VolumePropertiesGK_s(solid, props, 1e-10, True, False, True)
    else:
        error = cad.BRepGProp.VolumeProperties_s(solid, props, 1e-8)
    _check(math.isfinite(error) and error >= 0, 'STEP · nelze spolehlivě určit objem tělesa')
    return abs(props.Mass()), props.CentreOfMass().Coord()


def _area(points):
    return abs(sum(x*points[i-1][1] - y*points[i-1][0] for i, (x, y) in enumerate(points)))/2


def _stock_volume(p):
    w, d, h = p['w'], p['d'], p['h']
    if p.get('profile'):
        return d*_area(p['profile'])
    if p.get('plan'):
        return h*_area(p['plan'])
    if p.get('axis'):
        return math.pi*w*d*h/4
    if p.get('radius'):
        r = min(p['radius'], w/2, d/2, h/2)
        x, y, z = (s-2*r for s in (w,d,h))
        return x*y*z + 2*r*(x*y+y*z+x*z) + math.pi*r*r*(x+y+z+4*r/3)
    return w*d*h


def _cam(p, op):
    return 'fitting' in op and p['hardware'][op['fitting']]['type'] == 'cam'


def _cylinders(cad, solid, p, name):
    from OCP.BRepAdaptor import BRepAdaptor_Surface
    from OCP.GeomAbs import GeomAbs_Cylinder
    records = []
    for shape in _each(cad, solid, cad.TopAbs_FACE):
        face = cad.TopoDS.Face_s(shape)
        adaptor = BRepAdaptor_Surface(face)
        if adaptor.GetType() == GeomAbs_Cylinder:
            c = adaptor.Cylinder()
            direction = c.Axis().Direction().Coord()
            k = max(range(3), key=lambda i: abs(direction[i]))
            if abs(direction[k]) < 1-1e-9:
                continue
            plane = [v for i, v in enumerate(c.Axis().Location().Coord()) if i != k]
            limits = _bounds(cad, face)
            records.append((k, *plane, 2*c.Radius(), limits[k], limits[k+3]))
    for i, op in enumerate(p['operations'], 1):
        if op['kind'] != 'drill':
            continue
        axis = op['face'][0]
        target = ('xyz'.index(axis), op['u'], op['v'], op['diameter'])
        high = op['face'][1] == '+'
        entry = p[SIZE[axis]] if high else 0
        floor = entry - op['depth'] if high else op['depth']
        # A perpendicular cam cup deliberately interrupts the inner end of the shaft.
        shaft = _cam(p, op) and op['diameter'] == 8
        matches = [r for r in records if max(abs(x-y) for x, y in zip(target, r[:4])) <= STEP_EPS]
        def spans(row):
            a, b = row[5:3:-1] if high else row[4:]
            return abs(a-entry) <= STEP_EPS and (shaft or abs(b-floor) <= STEP_EPS)
        found = next((r for r in matches if spans(r)), None)
        _check(found is not None, f"{name} · vrtání {i} {op['face'].upper()} · osa, průměr či hloubka otvoru")
        records.remove(found)
    if all(op['kind'] == 'drill' for op in p['operations']):
        _check(not records, name+' · další válcové plochy bez vrtání')


def _cuts(cad, solid, p, name):
    # For equal-volume displacements of pockets and through cutouts, probe the
    # removed side next to each contour segment in the reloaded solid. A point
    # just below a stopped floor must be retained for an isolated operation.
    from OCP.BRepClass3d import BRepClass3d_SolidClassifier
    from OCP.TopAbs import TopAbs_IN, TopAbs_OUT
    shape = BRepClass3d_SolidClassifier(solid)
    for i, op in enumerate(p['operations'], 1):
        if op['kind'] == 'drill':
            continue
        face = op['face']
        normal = face[0]
        u, v = 'xyz'.replace(normal, '')
        label = f"{name} · operace {i} {face.upper()}"

        def state(x, y, depth):
            pos = {u: x, v: y, normal: depth if face[1] == '-' else p[SIZE[normal]]-depth}
            shape.Perform(cad.gp_Pnt(*(pos[a] for a in 'xyz')), 1e-7)
            return shape.State()

        if op['kind'] in ('round','chamfer'):
            edge = op['edge']
            center = {a: p[SIZE[a]]/2 for a in (u,v)}
            span = op['radius'] if op['kind'] == 'round' else op['width']
            center[edge[0]] = .1*span if edge[1] == '-' else p[SIZE[edge[0]]]-.1*span
            _check(state(center[u],center[v],.1*op['depth']) == TopAbs_OUT, label+' · tvar hrany')
            continue
        poly = op.get('points') or _rect(op['u'], op['v'], op['width'], op['height'])
        signed = sum(poly[j-1][0]*y - x*poly[j-1][1] for j, (x, y) in enumerate(poly))
        if op.get('side') == 'outer':
            signed = -signed
        isolated = (len(p['operations']) == 1 and not p.get('profile') and not p.get('plan'))
        for j, (x, y) in enumerate(poly):
            a, b = poly[j-1]
            length = math.hypot(x-a,y-b)
            if length < 1e-6:
                continue
            # Nominal displacement 0.001 mm, kept below 1% of a short segment.
            offset = math.copysign(min(.001, length/100), signed)
            rx = (a+x)/2 - (y-b)*offset/length
            ry = (b+y)/2 + (x-a)*offset/length
            if not (0 < rx < p[SIZE[u]] and 0 < ry < p[SIZE[v]]):
                continue
            _check(state(rx,ry,op['depth']/2) == TopAbs_OUT,
                   label+f' · chybí odebraný materiál u vrcholu {j+1}')
            if isolated and not op.get('through') and op['depth']+.001 < p[SIZE[normal]]:
                _check(state(rx,ry,op['depth']+.001) == TopAbs_IN, label+' · nesouhlasí dno obrábění')


def _check_local(cad, solid, p, volume, name):
    ops = p['operations']
    stock = _stock_volume(p)
    _check(0 < volume <= stock+max(0.001, stock*1e-7), name+' · objem mimo polotovar')
    lo, hi = [0]*3, [p[k] for k in 'wdh']
    for k, index in [('profile', 2), ('plan', 1)]:
        if p.get(k):
            for j, axis in enumerate([0, index]):
                coords = [point[j] for point in p[k]]
                lo[axis], hi[axis] = min(coords), max(coords)
    if all(op['kind'] in ('drill', 'round', 'chamfer', 'pocket') for op in ops):
        _same(_bounds(cad, solid), (*lo, *hi), name+' · rozměr polotovaru', STEP_EPS)
    if any(op['kind'] == 'drill' for op in ops):
        _cylinders(cad, solid, p, name)
    if any(op['kind'] != 'drill' for op in ops):
        _cuts(cad, solid, p, name)
    removed = 0
    exact = not (ops and (p.get('plan') or p.get('profile') or p.get('radius') or p.get('axis')))
    for op in ops:
        k = op['kind']
        if k == 'drill':
            removed += math.pi*(op['diameter']/2)**2*op['depth']
            if _cam(p, op):
                exact = False
        elif k in ('round', 'chamfer'):
            span = p[SIZE[next(a for a in 'xyz' if a not in (op['edge'][0], op['face'][0]))]]
            removed += span*((1-math.pi/4)*op['radius']**2 if k == 'round' else op['width']*op['depth']/2)
            exact = exact and len(ops) == 1
        else:
            area = _area(op['points']) if op.get('points') else op['width']*op['height']
            if op.get('side') == 'outer':
                area = stock/p[SIZE[op['face'][0]]] - area
            removed += area*op['depth']
            # Intersecting contour operations are checked on their walls above.
            exact = exact and len(ops) == 1
    if exact:
        _check(math.isclose(volume, stock-removed, abs_tol=0.001, rel_tol=1e-7),
               f'{name} · objem znovu načteného STEP {volume:.6f} mm³, očekáváno {stock-removed:.6f} mm³')


def _place(p, point):
    x, y, z = (p.get(k, 0) for k in 'xyz')
    cx, cy, angle = p.get('hinge') or (x + p['w']/2, y + p['d']/2, p.get('angle', 0))
    a = math.radians(angle)
    dx, dy = point[0]+x-cx, point[1]+y-cy
    return cx + dx*math.cos(a) - dy*math.sin(a), cy + dy*math.cos(a) + dx*math.sin(a), z+point[2]


def _assembly_drills(cad, body, p, label):
    from OCP.BRepAdaptor import BRepAdaptor_Surface
    from OCP.GeomAbs import GeomAbs_Cylinder
    axes = []
    for shape in _each(cad, body, cad.TopAbs_FACE):
        face = cad.TopoDS.Face_s(shape)
        adaptor = BRepAdaptor_Surface(face)
        if adaptor.GetType() == GeomAbs_Cylinder:
            cylinder = adaptor.Cylinder()
            origin = cylinder.Axis().Location().Coord()
            normal = cylinder.Axis().Direction().Coord()
            ends = []
            for v in (adaptor.FirstVParameter(), adaptor.LastVParameter()):
                ends.append(tuple(o+n*v for o,n in zip(origin, normal)))
            axes.append((2*cylinder.Radius(), ends))
    for i, op in enumerate(p['operations'], 1):
        if op['kind'] != 'drill':
            continue
        side = op['face']
        a, b = 'xyz'.replace(side[0], '')
        xyz = {a:op['u'], b:op['v']}
        expected = []
        for depth in (0, op['depth']):
            xyz[side[0]] = depth if side[1] == '-' else p[SIZE[side[0]]]-depth
            expected.append(_place(p, tuple(xyz[k] for k in 'xyz')))
        if _cam(p, op) and op['diameter'] == 8:
            expected.pop()
        match = next((j for j,(d,ends) in enumerate(axes) if abs(d-op['diameter']) < STEP_EPS and
                      all(any(math.dist(pt, end) <= STEP_EPS for end in ends) for pt in expected)), None)
        _check(match is not None, label+f' · poloha osy a hloubka vrtání {i}')
        axes.pop(match)


def check_steps(read, parts):
    import cad
    groups = defaultdict(list)
    for p in parts:
        groups[p['productId']].append(p)
    for index, group in enumerate(groups.values(), 1):
        assembly = f'Sestavy/{index:03d}.step'
        solids = _read_step(cad, read, assembly)
        _check(len(solids) == len(group), assembly+' · nesouhlasí počet těles')
        curved = any(p.get('axis') or p.get('radius') for p in group)
        bodies = [(*_mass(cad, s, curved), s) for s in solids]
        for p in group:
            name = f"STEP/{p['id']}.step"
            local = _read_step(cad, read, name)
            _check(len(local) == 1, name+' · dílec se rozpadá na více těles')
            volume, center = _mass(cad, local[0], curved)
            _check_local(cad, local[0], p, volume, name)
            expected = _place(p, center)
            match = next((i for i, (v, ctr, _) in enumerate(bodies)
                          if math.isclose(v, volume, abs_tol=0.001, rel_tol=1e-7)
                          and math.dist(ctr, expected) <= STEP_EPS), None)
            label = f"{assembly} · {p['id']} · poloha nebo objem dílce"
            _check(match is not None, label)
            body = bodies.pop(match)[2]
            if any(op['kind'] == 'drill' for op in p['operations']):
                _assembly_drills(cad, body, p, assembly+' · '+p['id'])
            if abs((p.get('hinge') or (0,0,p.get('angle', 0)))[2] % 90) < 1e-9:
                b = _bounds(cad, local[0])
                corners = [_place(p, b[:3]), _place(p, b[3:])]
                lower = tuple(map(min, *corners))
                upper = tuple(map(max, *corners))
                _same(_bounds(cad, body), (*lower, *upper), label, STEP_EPS)
