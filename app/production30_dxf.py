"""Editable CAD geometry, one local coordinate plane per DXF file."""
import io
import math
import re
from decimal import Decimal

import ezdxf

from production30_geometry import EDGE_OPS, axes, corner_radius, dimensions, outline, path, views


COLORS = {'outline': 7, 'drill': 3, 'pocket': 5, 'slot': 1, 'cutout': 6,
          'chamfer': 30, 'round': 4, 'contour': 2}


def _decimal(n):
    return format(Decimal(str(n)).normalize(), 'f')


def _layer(op, prefixes):
    kind = op['kind']
    if kind == 'outline':
        return prefixes[kind]
    fields = [prefixes[kind]]
    if kind == 'contour':
        fields.append(op['side'].upper())
    if kind in EDGE_OPS:
        fields.append(op['edge'].upper())
        if kind == 'round':
            fields += ['R', _decimal(op['radius'])]
        else:
            fields += ['W', _decimal(op['width']), 'A', _decimal(op['angle'])]
    fields += ['THRU' if op.get('through') else 'DEPTH', _decimal(op['depth'])]
    return '_'.join(fields)


def _draw(part, face, prefixes):
    doc = ezdxf.new('R2010', units=ezdxf.units.MM)
    doc.header['$MEASUREMENT'] = 1
    doc.appids.add('DILNA')
    drawing = doc.modelspace()

    def attrs(op):
        name = _layer(op, prefixes)
        if name not in doc.layers:
            doc.layers.add(name, color=COLORS[op['kind']])
        return {'layer': name}

    points = outline(part, face)
    base = attrs({'kind': 'outline'})
    if part.get('axis') == face[0]:
        w, h, _ = dimensions(part, face[0])
        center = w/2, h/2
        if w == h:
            entity = drawing.add_circle(center, w/2, dxfattribs=base)
        else:
            major = (w/2, 0) if w > h else (0, h/2)
            entity = drawing.add_ellipse(center, major_axis=major, ratio=min(w, h)/max(w, h),
                                         dxfattribs=base)
    elif part.get('radius'):
        w, h, _ = dimensions(part, face[0])
        r = corner_radius(part)
        bulge = math.tan(math.pi/8)
        vertices = [(r, 0, 0), (w-r, 0, bulge), (w, r, 0), (w, h-r, bulge),
                    (w-r, h, 0), (r, h, bulge), (0, h-r, 0), (0, r, bulge)]
        vertices = [p for i, p in enumerate(vertices) if p[:2] != vertices[(i+1)%8][:2]]
        entity = drawing.add_lwpolyline(vertices, format='xyb', close=True, dxfattribs=base)
    else:
        entity = drawing.add_lwpolyline(points, close=True, dxfattribs=base)
    entity.set_xdata('DILNA', [(1000, part['id']), (1000, face), (1000, axes(face[0])),
                               (1040, dimensions(part, face[0])[2])])
    for i, op in enumerate(part['operations'], 1):
        if op['face'] != face:
            continue
        layer = attrs(op)
        if op['kind'] == 'drill':
            entity = drawing.add_circle((op['u'], op['v']), op['diameter']/2, dxfattribs=layer)
        elif op['kind'] in EDGE_OPS:
            entity = drawing.add_line(*path(part, op), dxfattribs=layer)
        else:
            entity = drawing.add_lwpolyline(path(part, op), close=True, dxfattribs=layer)
        # Keep layer names readable. Preserve the ordinal and exact depth independently.
        entity.set_xdata('DILNA', [(1000, face), (1000, op['kind']), (1071, i),
                                   (1040, op['depth']), (1070, int(bool(op.get('through'))))])
    x, y = zip(*points)
    drawing.dxf.extmin = min(x), min(y), 0
    drawing.dxf.extmax = max(x), max(y), 0
    doc.set_modelspace_vport(height=1.15*max(max(y)-min(y), max(x)-min(x)),
                             center=((min(x)+max(x))/2, (min(y)+max(y))/2))
    out = io.StringIO()
    doc.write(out)
    return out.getvalue().encode('utf-8')


def write_dxf(parts, profile, put):
    from production32_setup import setup_folder
    folder = setup_folder(profile)
    layers = profile.get('layers', {})
    prefixes = {key: layers.get(key) or key.upper() for key in COLORS}
    for prefix in prefixes.values():
        if not re.fullmatch(r'[A-Za-z0-9._-]{1,60}', prefix) or prefix.lower() in ('0', 'defpoints'):
            raise ValueError('Název vrstvy DXF musí mít 1 až 60 znaků bez diakritiky a mezer.')
    if len(set(v.casefold() for v in prefixes.values())) != len(prefixes):
        raise ValueError('Každý druh operace musí mít vlastní název vrstvy DXF.')
    for part in parts:
        for face in views(part):
            try:
                put(f"{folder}/{part['id']}_{face.upper()}.dxf", _draw(part, face, prefixes))
            except Exception as error:
                raise ValueError(f"DXF • {part['id']} • {face} • {error}") from error
