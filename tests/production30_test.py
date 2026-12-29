import csv
import io
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile
from concurrent.futures import ThreadPoolExecutor
from xml.etree import ElementTree

sys.path[:0] = ['app', 'vendor']
import cad
import ezdxf
from OCP.BRepClass3d import BRepClass3d_SolidClassifier
from OCP.TopAbs import TopAbs_IN, TopAbs_OUT
from PySide6.QtGui import QGuiApplication

from production30 import write_package
from production30_cad import local_shape, placed_shape, step_bytes
from production30_geometry import FACES, point
from production30_tables import profile_table


def _board(**values):
    p = dict(id='V001-D001', name='Police', productId='V001', product='Skříň',
             material='Třešeň', code='A001', decor='Třešeň', grain='x', rotate=False,
             x=0, y=0, z=0, w=160, d=100, h=20, angle=0, thicknessAxis='z',
             operations=[], bands=[], hardware=[], quantity=1, trims={})
    p.update(values)
    for k in ('core', 'rough'):
        p.setdefault(k, {key: p[key] for key in ('w', 'd', 'h')})
    return p


def _data(p, formats=None):
    d = dict(schema='dilna.production/1', units='mm', name='Česká zakázka', parts=[p],
             bom=[dict(p, ids=[p['id']])], profile=dict(name='Dílna', decimal=',', delimiter=';'))
    if formats:
        d['formats'] = formats
    return d


def _read(payload):
    reader = cad.STEPControl_Reader()
    if reader.ReadStream('part.step', io.BytesIO(payload)) != cad.IFSelect_RetDone or not reader.TransferRoots():
        raise ValueError('STEP import failed.')
    return reader.OneShape()


def _limits(shape):
    box = cad.Bnd_Box()
    cad.BRepBndLib.AddOptimal_s(shape, box, False, False)
    return box.Get()


def _position(shape, xyz):
    return BRepClass3d_SolidClassifier(shape, cad.gp_Pnt(*xyz), 1e-6).State()


class Production(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = QGuiApplication.instance() or QGuiApplication(['Dilna', '-platform', 'offscreen'])

    def package(self, data):
        with tempfile.TemporaryDirectory() as root:
            target = Path(root)/'výroba řezání.zip'
            with ThreadPoolExecutor(max_workers=1) as pool:
                self.assertEqual(pool.submit(write_package, target, data).result(), str(target))
            with zipfile.ZipFile(target) as archive:
                self.assertIsNone(archive.testzip())
                return {name: archive.read(name) for name in archive.namelist()}

    def test_six_faces_round_trip(self):
        operations = [dict(id=str(i), kind='drill', face=face, u=35, v=10, diameter=5,
                           depth=6.5, through=False) for i, face in enumerate(FACES)]
        p = _board(operations=operations)
        data = _data(p)
        data['profile']['layers'] = {'drill': 'VRT'}
        result = self.package(data)
        self.assertEqual(json.loads(result['vyroba.json']), data)
        self.assertTrue(result['PDF/stitky.pdf'].startswith(b'%PDF-'))
        self.assertTrue(result['PDF/dilce.pdf'].rstrip().endswith(b'%%EOF'))
        self.assertEqual(sum(name.endswith('.dxf') for name in result), 6)
        shape = _read(result['STEP/V001-D001.step'])
        self.assertAlmostEqual(cad.volume(shape), 320000-6*math.pi*2.5**2*6.5, places=5)
        self.assertAlmostEqual(cad.volume(_read(result['Sestavy/001.step'])), cad.volume(shape), places=5)
        for side in FACES:
            with self.subTest(side=side):
                inner = point(p, side, 35, 10, 6.4)
                base = point(p, side, 35, 10, 6.6)
                self.assertEqual(_position(shape, inner), TopAbs_OUT)
                self.assertEqual(_position(shape, base), TopAbs_IN)
                doc = ezdxf.read(io.StringIO(result[f'DXF/V001-D001_{side.upper()}.dxf'].decode()))
                self.assertFalse(doc.audit().has_errors)
                self.assertEqual(doc.units, ezdxf.units.MM)
                hole, = doc.modelspace().query('CIRCLE')
                self.assertEqual(hole.dxf.layer, 'VRT_DEPTH_6.5')
                self.assertEqual(tuple(hole.dxf.center), (35, 10, 0))
                self.assertEqual(hole.dxf.radius, 2.5)
                self.assertEqual(hole.get_xdata('DILNA')[0].value, side)

    def test_through_slot_contours_and_pocket(self):
        # A near-face cut with an angled wall and an open-ended groove on the opposite face.
        ops = [dict(kind='contour', face='z+', depth=3, side='outer',
                    points=[[10, 10], [150, 10], [150, 90], [10, 90]]),
               dict(kind='slot', face='z-', u=0, v=12, width=160, height=8, depth=4),
               dict(kind='pocket', face='z+', u=45, v=35, width=20, height=20, depth=8),
               dict(kind='contour', face='z+', depth=7, side='inner', points=[[70, 30], [80, 30], [80, 60]]),
               dict(kind='drill', face='z+', u=95, v=40, diameter=9, depth=20, through=True),
               dict(kind='cutout', face='z-', depth=20, through=True,
                    points=[[110, 30], [125, 30], [125, 65], [110, 70]])]
        shape = _read(step_bytes(local_shape(_board(operations=ops))))
        removed = (16000-140*80)*3 + 160*8*4 + 20*20*8 + 150*7 + math.pi*4.5**2*20 + 15*37.5*20
        self.assertAlmostEqual(cad.volume(shape), 320000-removed, places=5)
        for xyz in [(2, 2, 18), (5, 15, 2), (60, 45, 17), (79, 45, 15), (95, 40, 4), (120, 35, 15)]:
            self.assertEqual(_position(shape, xyz), TopAbs_OUT)

    def test_analytic_round_and_asymmetric_chamfer_on_every_edge(self):
        for face in FACES:
            for edge in FACES:
                if face[0] == edge[0]:
                    continue
                span = 160*100*20
                for a in (face, edge):
                    span /= dict(x=160, y=100, z=20)[a[0]]
                for kind in ('chamfer', 'round'):
                    with self.subTest(face=face, edge=edge, kind=kind):
                        depth = 4 if kind == 'round' else 4*math.tan(math.radians(35))
                        op = dict(kind=kind, face=face, edge=edge, width=4, angle=35, depth=depth, radius=4)
                        shape = local_shape(_board(operations=[op]))
                        area = (16-4*math.pi) if kind == 'round' else 2*depth
                        self.assertAlmostEqual(cad.volume(shape), 320000-area*span, places=5)

    def test_signed_profile_mirrored_hole_and_rotated_assembly(self):
        p = _board(profile=[[0, 0], [160, -38], [160, -18], [0, 20]], thicknessAxis='y',
                   x=9, y=15, z=62, angle=90)
        shape = _read(step_bytes(placed_shape(p, local_shape(p))))
        for a, b in zip(_limits(shape), [39, -15, 24, 139, 145, 82]):
            self.assertAlmostEqual(a, b, places=5)
        self.assertAlmostEqual(cad.volume(shape), 320000, places=5)
        # Mirrors are resolved upstream. The translated hinge is not the local centre.
        mirrored = _board(x=50, y=80, hinge=[50, 80, -90],
                          operations=[dict(kind='drill', face='x+', u=25, v=13, depth=7, diameter=4)])
        placed = placed_shape(mirrored, local_shape(mirrored))
        self.assertEqual(_position(placed, (75, 80-156, 13)), TopAbs_OUT)
        self.assertEqual(_position(placed, (75, 80-4, 13)), TopAbs_IN)

    def test_sloping_cap_uses_developed_dimensions_only_on_reports(self):
        # A 3-4-5 roof slope. Vertical ends add a projected bevel to the
        # rectangular blank. DXF and STEP must retain the actual XZ polygon.
        blank = dict(w=265, d=100, h=20)
        p = _board(profile=[[0, 0], [200, -150], [200, -125], [0, 25]], tilted=True,
                   w=200, h=25, final=blank, core=blank, rough=blank)
        data = _data(p, ['csv', 'pdf', 'step', 'dxf'])
        data['profile'].update(columns=['length', 'width', 'thickness'], basis='finished')
        result = self.package(data)
        self.assertIn('265;100;20', result['CSV/profil.csv'].decode('utf-8-sig'))
        self.assertIn('265;100;20', result['CSV/dilce.csv'].decode('utf-8-sig'))
        self.assertTrue(result['PDF/dilce.pdf'].startswith(b'%PDF-'))
        vertices = ezdxf.read(io.StringIO(result['DXF/V001-D001_Y+.dxf'].decode())).modelspace()[0]
        self.assertEqual(list(vertices.get_points('xy'))[1], (200, -150))
        shape = _read(result['STEP/V001-D001.step'])
        self.assertAlmostEqual(cad.volume(shape), 500000, places=5)
        for a, b in zip(_limits(shape), [0, 0, -150, 200, 100, 25]):
            self.assertAlmostEqual(a, b, places=5)

    def test_elliptical_rods_and_half_thickness_rounds(self):
        for axis in 'xyz':
            shape = local_shape(_board(axis=axis))
            self.assertAlmostEqual(cad.volume(shape), 320000*math.pi/4, places=4)
        for w, d, h in ((160, 100, 30), (160, 100, 20), (20, 20, 160), (20, 20, 20)):
            body = local_shape(_board(w=w, d=d, h=h, radius=10))
            a, b, c = w-20, d-20, h-20
            expected = a*b*c+20*(a*b+b*c+a*c)+100*math.pi*(a+b+c)+4000*math.pi/3
            self.assertAlmostEqual(cad.volume(body), expected, places=5)

    def test_profile_csv_and_typed_workbook(self):
        p = _board(name='=2+2', bands=[dict(type='veneer', edge='x-', material='Dub', code='DUB.2',
                                           width=25, thickness=2, length=115, allowance=15)],
                   trims={'x+': 3.25}, rough=dict(w=161.25, d=100, h=20), core=dict(w=158, d=100, h=20))
        data = _data(p, ['csv', 'xlsx'])
        data['profile'].update(columns=['id', 'name', 'length', 'axisU', 'grainUV', 'edgeU0'],
                               headers={'length': 'Formát'}, basis='rough')
        for basis, size in (('core', 158), ('finished', 160), ('rough', 161.25)):
            data['profile']['basis'] = basis
            self.assertEqual(profile_table(data).rows[0][2], size)
        result = self.package(data)
        self.assertNotIn('vyroba.json', result)
        self.assertNotIn('PDF/dilce.pdf', result)
        rows = list(csv.reader(io.StringIO(result['CSV/profil.csv'].decode('utf-8-sig')), delimiter=';'))
        self.assertEqual(rows[0][2], 'Formát')
        self.assertEqual(rows[1], [p['id'], "'=2+2", '161,25', 'X', 'U', 'DUB.2'])
        self.assertIn('Dýha', result['CSV/hrany.csv'].decode('utf-8-sig'))
        with zipfile.ZipFile(io.BytesIO(result['vyroba.xlsx'])) as book:
            for name in book.namelist():
                root = ElementTree.fromstring(book.read(name))
                self.assertEqual(root.findall('.//{*}f'), [])
            xml = book.read('xl/worksheets/sheet1.xml').decode()
            self.assertIn('<v>161.25</v>', xml)
            self.assertIn('=2+2</t>', xml)
            self.assertIn('state="frozen"', xml)
            self.assertIn('autoFilter', xml)

    def test_saw_profile_excludes_rods_and_cushions_only_from_profile(self):
        for variant in (dict(axis='x'), dict(radius=6)):
            data = _data(_board(**variant), ['csv'])
            data['profile'].update(sheetOnly=True, bom=True)
            result = self.package(data)
            self.assertNotIn(b'V001-D001', result['CSV/profil.csv'])
            self.assertIn(b'V001-D001', result['CSV/kusovnik.csv'])
            self.assertIn(b'V001-D001', result['PRECTETE.txt'])

    def test_atomic_failure_and_cutting_guards(self):
        p = _board()
        data = _data(p, ['json'])
        sheet = dict(width=200, height=100, material=p['material'], code=p['code'], thickness=20,
                     placements=[dict(id=p['id'], x=0, y=0, w=160, h=100, rotated=False)], utilization=80)
        data['cutting'] = dict(sheets=[sheet], skipped=[], kerf=3.2)
        self.assertTrue(self.package(data))
        sheet['placements'][0]['rotated'] = True
        with self.assertRaisesRegex(ValueError, 'otočení'):
            self.package(data)
        with tempfile.TemporaryDirectory() as root:
            target = Path(root)/'existující.zip'
            target.write_bytes(b'old')
            for bad in [_data(_board(id='../bad'), ['json']),
                        _data(_board(operations=[dict(kind='unknown', face='x+')]), ['dxf']),
                        _data(_board(core={'w': 21, 'd': 100, 'h': 20}), ['csv']),
                        _data(_board(operations=[dict(kind='cutout', face='z+', through=True, depth=20,
                                                       width=160, height=100, u=0, v=0)]), ['json', 'step'])]:
                with self.assertRaises(ValueError):
                    write_package(target, bad)
                self.assertEqual(target.read_bytes(), b'old')
                self.assertEqual(list(target.parent.iterdir()), [target])


if __name__ == '__main__':
    unittest.main()
