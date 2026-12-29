"""Build analytic solids in Open CASCADE. Only loaded when STEP is requested."""
import io
import itertools
import json
import math
from collections import defaultdict

from OCP.BRep import BRep_Builder
from OCP.BRepPrimAPI import BRepPrimAPI_MakeCylinder, BRepPrimAPI_MakeSphere
from OCP.TopoDS import TopoDS_Compound

import cad
from production30_geometry import EDGE_OPS, SIZE, axes, corner_radius, dimensions, path, point, rect


def _wire(vertices):
    loop = cad.BRepBuilderAPI_MakePolygon()
    for xyz in vertices:
        loop.Add(cad.gp_Pnt(*xyz))
    loop.Close()
    if not loop.IsDone():
        raise ValueError('Nepodařilo se uzavřít obrys.')
    return loop.Wire()


def _extrude(loop, vector):
    return cad.BRepPrimAPI_MakePrism(cad.face_of(loop), cad.gp_Vec(*vector)).Shape()


def _vector(axis, length):
    return tuple(length if axis == a else 0 for a in SIZE)


def _rounded_box(p):
    r = corner_radius(p)
    span = [p[size]-2*r for size in SIZE.values()]
    active = [i for i, length in enumerate(span) if length > 0]
    if len(active) == 3:
        body = cad.BRepPrimAPI_MakeBox(p['w'], p['d'], p['h']).Shape()
        return cad.features(body, dict(op='fillet', r=r))
    # A full half-thickness round leaves no vertical face for MakeFillet.
    # Sweep the boundary of the remaining rectangle, segment or point.
    pieces = []
    if len(active) == 2:
        origin = cad.gp_Pnt(*(r if length else 0 for length in span))
        pieces.append(cad.BRepPrimAPI_MakeBox(origin, *(n or 2*r for n in span)).Shape())
    for xyz in itertools.product(*[(r, r+n) if n else (r,) for n in span]):
        center = cad.gp_Pnt(*xyz)
        pieces.append(BRepPrimAPI_MakeSphere(center, r).Shape())
        for i in active:
            if xyz[i] == r:
                frame = cad.gp_Ax2(center, cad.gp_Dir(*_vector('xyz'[i], 1)))
                pieces.append(BRepPrimAPI_MakeCylinder(frame, r, span[i]).Shape())
    body = pieces[0]
    for tool in pieces[1:]:
        fuse = cad.BRepAlgoAPI_Fuse(body, tool)
        if not fuse.IsDone():
            raise ValueError('Nezdařilo se vytvořit zaoblení čalounění.')
        body = fuse.Shape()
    return body


def _blank(p):
    w, d, h = p['w'], p['d'], p['h']
    if p.get('radius'):
        return _rounded_box(p)
    if p.get('plan'):
        return _extrude(_wire((x, y, 0) for x, y in p['plan']), (0, 0, h))
    if p.get('profile'):
        # A sloping top can start below Z=0. Preserve its signed local coordinates.
        return _extrude(_wire((x, 0, z) for x, z in p['profile']), (0, d, 0))
    if p.get('axis'):
        axis = p['axis']
        u, v, _ = axes(axis)
        a, b, length = dimensions(p, axis)
        center = point(p, axis+'-', a/2, b/2)
        frame = cad.gp_Ax2(cad.gp_Pnt(*center), cad.gp_Dir(*_vector(axis, 1)),
                           cad.gp_Dir(*_vector(u if a >= b else v, 1)))
        curve = (cad.gp_Circ(frame, a/2) if a == b else
                 cad.gp_Elips(frame, max(a, b)/2, min(a, b)/2))
        loop = cad.BRepBuilderAPI_MakeWire(cad.BRepBuilderAPI_MakeEdge(curve).Edge())
        return _extrude(loop.Wire(), _vector(axis, length))
    return cad.BRepPrimAPI_MakeBox(w, d, h).Shape()


def _edge_cutter(part, op):
    """Extrude a straight bevel or an exact quarter-circle removal along a stock edge.

    Explicit section geometry also works when a slot interrupts the selected edge.
    """
    a, b = op['face'], op['edge']
    axis = next(t for t in SIZE if t not in (a[0], b[0]))

    def at(offset, depth):
        coords = {axis: -1}
        for side, value in ((a, depth), (b, offset)):
            coords[side[0]] = value if side[1] == '-' else part[SIZE[side[0]]] - value
        return cad.gp_Pnt(*(coords[t] for t in SIZE))

    depth = op['depth']
    rounded = op['kind'] == 'round'
    width = op['radius'] if rounded else op['width']
    start, end, corner = at(width, 0), at(0, depth), at(0, 0)
    if rounded:
        m = width*(1-1/math.sqrt(2))
        arc = cad.GC_MakeArcOfCircle(start, at(m, m), end).Value()
        span = cad.BRepBuilderAPI_MakeEdge(arc).Edge()
    else:
        span = cad.BRepBuilderAPI_MakeEdge(start, end).Edge()
    loop = cad.BRepBuilderAPI_MakeWire(
        cad.BRepBuilderAPI_MakeEdge(corner, start).Edge(),
        span, cad.BRepBuilderAPI_MakeEdge(end, corner).Edge())
    return _extrude(loop.Wire(), _vector(axis, part[SIZE[axis]]+2))


def _tool(part, op):
    kind, face = op['kind'], op['face']
    if kind in EDGE_OPS:
        return _edge_cutter(part, op)
    # Extend a through tool beyond the far face. For stopped cuts the depth is exact.
    span = op['depth'] + 1 + (1 if op.get('through') else 0)
    inward = _vector(face[0], -1 if face[1] == '+' else 1)
    if kind == 'drill':
        start = point(part, face, op['u'], op['v'], -1)
        axis = cad.gp_Ax2(cad.gp_Pnt(*start), cad.gp_Dir(*inward))
        return BRepPrimAPI_MakeCylinder(axis, op['diameter']/2, span).Shape()

    def tool(points):
        loop = _wire(point(part, face, u, v, -1) for u, v in points)
        return _extrude(loop, tuple(v*span for v in inward))

    section = tool(path(part, op))
    if kind == 'contour' and op['side'] == 'outer':
        w, h, _ = dimensions(part, face[0])
        slab = tool(rect(-1, -1, w+2, h+2))
        cut = cad.BRepAlgoAPI_Cut(slab, section)
        if not cut.IsDone():
            raise ValueError('Vnější kontura má neplatnou geometrii.')
        return cut.Shape()
    return section


def local_shape(part):
    """Produce the finished envelope, including machining and applied tape thickness."""
    stock = _blank(part)
    ops = part['operations']
    if ops:
        # A single multi-tool Boolean avoids re-intersecting all previous holes.
        args, tools = cad.TopTools_ListOfShape(), cad.TopTools_ListOfShape()
        args.Append(stock)
        for i, op in enumerate(ops, 1):
            try:
                tools.Append(_tool(part, op))
            except Exception as error:
                raise ValueError(f'Operace {i} • {error}') from error
        cut = cad.BRepAlgoAPI_Cut()
        cut.SetArguments(args)
        cut.SetTools(tools)
        cut.SetNonDestructive(True)
        cut.Build()
        if not cut.IsDone():
            raise ValueError('Obrábění v CAD jádru selhalo. Zkontrolujte křížení operací.')
        shape = cut.Shape()
    else:
        shape = stock
    if shape.IsNull() or not cad.BRepCheck_Analyzer(shape).IsValid() or cad.volume(shape) <= 1e-6:
        raise ValueError('Neplatné nebo prázdné těleso. Prověřte obrys a průniky operací.')
    if ops and cad.volume(shape) >= cad.volume(stock):
        raise ValueError('Obrábění neodebralo žádný materiál.')
    return shape


def placed_shape(part, shape):
    """Place an already mirrored part about its local hinge, in the closed product."""
    x, y, z = (part.get(k, 0) for k in SIZE)
    center = (x+part['w']/2, y+part['d']/2)
    cx, cy, angle = part.get('hinge') or (*center, part.get('angle', 0))
    s, c = math.sin(math.radians(angle)), math.cos(math.radians(angle))
    trsf = cad.gp_Trsf()
    trsf.SetValues(c, -s, 0, cx+c*(x-cx)-s*(y-cy),
                   s,  c, 0, cy+s*(x-cx)+c*(y-cy),
                   0,  0, 1, z)
    return cad.BRepBuilderAPI_Transform(shape, trsf, False).Shape()


def step_bytes(shape):
    # A stream avoids filesystem encodings and collisions in concurrent exports.
    stream = io.BytesIO()
    writer = cad.STEPControl_Writer()
    if (writer.Transfer(shape, cad.STEPControl_AsIs) != cad.IFSelect_RetDone or
            writer.WriteStream(stream) != cad.IFSelect_RetDone):
        raise ValueError('CAD jádro nezapsalo platný STEP.')
    data = stream.getvalue()
    if not data.startswith(b'ISO-10303-21;') or not data.rstrip().endswith(b'END-ISO-10303-21;'):
        raise ValueError('Neúplný výstup STEP.')
    return data


def write_steps(parts, put):
    """One local STEP per part and one unmerged compound for each product."""
    groups = defaultdict(list)
    for p in parts:
        groups[p['productId']].append(p)
    for index, group in enumerate(groups.values(), 1):
        builder = BRep_Builder()
        compound = TopoDS_Compound()
        builder.MakeCompound(compound)
        # The cache lifetime is a single product. Keep cut geometry independent of
        # IDs, material, placement and presentation but preserve every parameter.
        cache = {}
        for p in group:
            try:
                key = json.dumps([p.get(k) for k in ('w', 'd', 'h', 'axis', 'profile', 'plan', 'radius')] +
                                 [{k: v for k, v in op.items() if k != 'id'}
                                  for op in p['operations']], sort_keys=True)
                if key not in cache:
                    shape = local_shape(p)
                    cache[key] = (shape, step_bytes(shape))
                shape, data = cache[key]
                put(f"STEP/{p['id']}.step", data)
                builder.Add(compound, placed_shape(p, shape))
            except Exception as error:
                raise ValueError(f"STEP • {p['id']} • {error}") from error
        put(f'Sestavy/{index:03d}.step', step_bytes(compound))
