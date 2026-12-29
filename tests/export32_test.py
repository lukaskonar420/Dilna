"""Receiver-side regression tests. All target files are real, in a temporary directory."""
from copy import deepcopy
import csv
import errno
from hashlib import sha256
import io
import json
from pathlib import Path
from random import Random
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

sys.path[:0] = ['app', 'vendor']
import ezdxf
from PySide6.QtCore import QBuffer, QIODevice
from PySide6.QtGui import QGuiApplication
from PySide6.QtPdf import QPdfDocument

import production30
import production30_cad
import production30_dxf
import production30_pdf
import storage


FORMATS = ['json', 'csv', 'xlsx', 'pdf', 'step', 'dxf']


def approved(d, formats=None, **extra):
    d.update(schema='dilna.production/1', units='mm', application='Dílna 3.2.0',
             jobId='ZK-0032', revision='REV-010', issues=d.get('issues', []), formats=formats or FORMATS)
    d['profile'] = dict(name='Zkušební dílna', basis='rough', workBasis='finished',
                        mode='workshop', alongGrain=False, units='mm', origin='min',
                        delimiter=';', decimal=',')
    d['profile'].update(extra)
    d.pop('snapshot', None)
    d['snapshot'] = json.dumps(d, ensure_ascii=False)
    return d


def reference(holes=6, grain='x', **extra):
    # Dimensions from the independent drawing, written explicitly for each stock state.
    tapes = [('x-', 2, 400, 3), ('x+', 1, 400, 5), ('y-', .8, 600, 4), ('y+', 2, 600, 6)]
    stations = [('z+',37,64,5,11), ('z-',511,273,7,9), ('x-',109,9,8,22),
                ('x+',214,9,6,16), ('y-',141,9,5,21), ('y+',384,9,8,25)]
    p = dict(id='V001-D001', name='Zkušební deska', productId='V001', product='Kontrola předání',
             material='Překližka', code='000527', decor='Bříza', grain=grain, rotate=False,
             w=600, d=400, h=18, x=0, y=0, z=0, angle=0, thicknessAxis='z', hardware=[], quantity=1,
             core=dict(w=597, d=397.2, h=18), rough=dict(w=605, d=407.2, h=18),
             trims={'x-':3, 'x+':5, 'y-':4, 'y+':6})
    p['bands'] = [dict(edge=edge, thickness=th, trim=trim, length=l, width=23, type='ABS',
                       code=f'{i:04d}', material='Páska')
                  for i, (edge, th, l, trim) in enumerate(tapes, 1)]
    p['operations'] = [dict(id=f'v{i}', kind='drill', face=face, u=u, v=v, diameter=d, depth=depth)
                       for i, (face, u, v, d, depth) in enumerate(stations[:holes], 1)]
    return approved(dict(name='Žluťoučký kůň', parts=[p], bom=[dict(deepcopy(p), ids=[p['id']])]), **extra)


def sample(token='na kol', **extra):
    path = next(Path(__file__).with_name('fixtures').glob('*'+token+'*.json'))
    return approved(json.loads(path.read_text('utf8')), **extra)


def _pdf(raw):
    buf = QBuffer()
    buf.setData(raw)
    buf.open(QIODevice.ReadOnly)
    doc = QPdfDocument(None)
    try:
        doc.load(buf)
        assert doc.pageCount() > 0
        return [' '.join(doc.getAllText(i).text().split()) for i in range(doc.pageCount())]
    finally:
        doc.close()
        buf.close()


def _rows(raw, delimiter=';'):
    return list(csv.reader(io.StringIO(raw.decode('utf-8-sig')), delimiter=delimiter, strict=True))


class Release(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = QGuiApplication.instance() or QGuiApplication(['Dilna', '-platform', 'offscreen'])

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name)/'Předání dílně 0005.zip'
        self.path.write_bytes(b'old')

    def intact(self):
        self.assertEqual(self.path.read_bytes(), b'old')
        self.assertEqual(list(self.path.parent.iterdir()), [self.path])

    def build(self, d):
        production30.write_package(self.path, d)
        with zipfile.ZipFile(self.path) as z:
            self.assertIsNone(z.testzip())
            return {k:z.read(k) for k in z.namelist()}

    def reject(self, d, pattern, error=ValueError):
        with self.assertRaisesRegex(error, pattern):
            production30.write_package(self.path, d)
        self.intact()

    def test_six_faces_and_revision(self):
        d = reference()
        outputs = self.build(d)
        guide = outputs['PRECTETE.txt'].decode('utf-8-sig')
        self.assertIn('Montáž', guide)
        self.assertIn('REV-010', guide)
        self.assertNotIn('snapshot', json.loads(outputs['vyroba.json']))
        files = json.loads(outputs['manifest.json'])
        self.assertFalse(files['verification']['physicalAssembly'])
        self.assertFalse(files['verification']['externalImport'])
        self.assertEqual(set(files['files']), set(outputs)-{'manifest.json'})
        for name, row in files['files'].items():
            self.assertEqual(row['sha256'], sha256(outputs[name]).hexdigest())
        refs = {'Z+':(37,64,5,11), 'Z-':(511,273,7,9), 'X-':(109,9,8,22),
                'X+':(214,9,6,16), 'Y-':(141,9,5,21), 'Y+':(384,9,8,25)}
        for face, (x, y, diameter, depth) in refs.items():
            raw = outputs[f'DXF/V001-D001_{face}.dxf']
            doc = ezdxf.read(io.StringIO(raw.decode()))
            self.assertEqual(doc.units, 4)
            self.assertFalse(doc.audit().has_errors)
            outline, circle = doc.modelspace()
            self.assertTrue(outline.closed)
            self.assertEqual(circle.dxf.layer, f'DRILL_DEPTH_{depth}')
            self.assertEqual(circle.dxf.radius, diameter/2)
            self.assertEqual(tuple(circle.dxf.center), (x,y,0))
        page = _pdf(outputs['PDF/dilce.pdf'])[0]
        self.assertIn('37 mm od levé hrany', page)
        self.assertIn('64 mm od zadní hrany', page)
        self.assertIn('REV-010', page)
        self.assertIn('000527', _rows(outputs['CSV/profil.csv'])[1])

    def test_two_face_basis_and_grain(self):
        # The second orientation maps finished (X,Y) to (Y,600-X).
        for basis, pair in [('finished',((37,64),(511,273))),
                            ('core',((35,63.2),(509,272.2))),
                            ('rough',((38,67.2),(512,276.2)))]:
            for rotate in [False, True]:
                with self.subTest(basis=basis, rotate=rotate):
                    d = reference(2, 'y', workBasis=basis, alongGrain=rotate, delimiter='|', decimal='.',
                                  columns='id code length width grainUV axisU axisV edgeU0 edgeU1 edgeV0 edgeV1'.split())
                    outputs = self.build(d)
                    if rotate:
                        pair = {'finished':((64,563),(273,89)), 'core':((63.2,562),(272.2,88)),
                                'rough':((67.2,567),(276.2,93))}[basis]
                    saw = _rows(outputs['CSV/profil.csv'], '|')[1]
                    self.assertEqual(saw[1], '000527')
                    self.assertEqual(saw[2:], ['407.2','605','U','Y','−X','0003','0004','0002','0001'] if rotate
                                     else ['605','407.2','V','X','Y','0001','0002','0003','0004'])
                    work = _rows(outputs['CSV/upnuti.csv'], '|')
                    for i, face in enumerate(['Z+','Z-']):
                        row = work[1+i]
                        self.assertEqual(row[7], face)
                        self.assertAlmostEqual(float(row[13]), pair[i][0])
                        self.assertAlmostEqual(float(row[14]), pair[i][1])
                        self.assertEqual(row[19], ['Z-', 'Z+'][i])
                        name = next(k for k in outputs if k.endswith('_'+face+'.dxf'))
                        circle = list(ezdxf.read(io.StringIO(outputs[name].decode())).modelspace())[1]
                        self.assertAlmostEqual(circle.dxf.center.x, pair[i][0])
                        self.assertAlmostEqual(circle.dxf.center.y, pair[i][1])
                    if rotate or basis != 'finished':
                        self.assertEqual(_rows(outputs['CSV/operace.csv'], '|')[1][-1], 'HOTOVY · REFERENCE')

    def test_six_face_turn_and_blocked_setup(self):
        d = reference(6, 'y', alongGrain=True)
        for basis in ('rough', 'core'):
            self.reject(reference(workBasis=basis), 'X-.*páska')
        result = self.build(d)
        work = _rows(result['CSV/upnuti.csv'])
        for i, (face, u, v) in enumerate([('Z+',64,563),('Z-',273,89),('Y+',109,9),
                                          ('Y-',214,9),('X-',459,9),('X+',216,9)], 1):
            self.assertEqual((work[i][7],float(work[i][13]),float(work[i][14])), (face,u,v))

    def test_reject_changed_revision(self):
        for target, key, value, reason in [
                ('drill','u',67,'U'), ('drill','face','x+','Plocha'), ('drill','depth',11,'Hloubka'),
                ('drill','diameter',6,'Průměr'), ('band','edge','y-','Hrana'), ('board','grain','y','Směr vláken'),
                ('bom','d',-5,'Kusovník'), ('order','count',12,'Kování'), ('profile','origin','max','origin'),
                ('profile','units','inch','Jednotky'), ('profile','decimal','.', 'decimal'),
                ('profile','alongGrain',True,'alongGrain'), ('profile','workBasis','core','workBasis')]:
            with self.subTest(target=target,key=key):
                d = sample(formats=['json'])
                p = d['parts'][0]
                row = dict(drill=p['operations'][0], band=p['bands'][0], board=p,
                           order=d['hardware'][0], bom=d['bom'][0], profile=d['profile'])[target]
                row[key] = row[key] + value if target == 'bom' else value
                self.reject(d, 'Odchylka od revize.*'+reason)
        d = sample('Blum')
        d['hardware'] = [h for h in d['hardware'] if h['type']!='plate']
        self.reject(d, 'Odchylka od revize.*Kování')
        d = sample()
        d['hardware'].append(d['hardware'][0])
        self.reject(d, 'Odchylka od revize.*Kování')
        d = sample()
        d['parts'].pop(1)
        self.reject(d, 'Odchylka od revize.*Dílce')
        d = sample()
        d['formats'] = ['csv']
        self.reject(d, 'Odchylka od revize.*formats')
        d = sample()
        d.pop('snapshot')
        d.pop('revision')
        self.reject(d, 'chybí schválená revize')
        d = sample()
        del d['profile']['mode']
        d.pop('snapshot')
        d['snapshot'] = json.dumps(d)
        d['profile']['origin'] = 'max'
        self.reject(d, 'Odchylka od revize.*origin')
        d = sample()
        d['profile']['alongGrain'] = 0
        self.reject(d, 'Odchylka od revize.*alongGrain')

    def test_unreliable_even_if_snapshot_matches(self):
        self.reject(reference(origin='max'), 'nulový bod')
        self.reject(reference(units='inch'), 'Jednotky')
        self.reject(reference(delimiter=','), 'oddělovač')
        self.reject(reference(mode='machine'), 'import.*není ověřen')
        d = sample()
        p = d['parts'][0]
        p['operations'][0]['u'] += 5
        d['bom'][0]['operations'][0]['u'] += 5
        self.reject(approved(d), 'souosý protikus')
        d = sample()
        d['bom'][0]['d'] += 5
        self.reject(approved(d), 'Kusovník')
        d = sample()
        d['materials'][0]['thickness'] += 1
        self.reject(approved(d), 'Materiál .*tloušťku')
        d = sample()
        d['hardware'][0]['count'] = 12
        self.reject(approved(d), 'Nákup.*12.*16')
        d = sample('Blum')
        d['hardware'] = [h for h in d['hardware'] if h['type']!='plate']
        self.reject(approved(d), 'Nákup.*neúplný')

    def test_reject_invalid_geometry_or_offer_watermarked_review(self):
        d = reference(2)
        d['parts'][0]['operations'][0].update(u=100, v=100, depth=12)
        d['parts'][0]['operations'][1].update(u=100, v=100, depth=12)
        d['bom'][0]['operations'] = deepcopy(d['parts'][0]['operations'])
        self.reject(approved(d), 'V001-D001.*6 mm')
        d['issues'] = [dict(id='V001-D001', message='Vrtání se potká o 6 mm.', blocking=True)]
        self.reject(approved(d), 'V001-D001.*6 mm')
        outputs = self.build(approved(d, mode='preview'))
        self.assertTrue(all(k.endswith('.pdf') or k in ('PRECTETE.txt','manifest.json') for k in outputs))
        self.assertIn('Vrtání se potká o 6 mm', outputs['PRECTETE.txt'].decode('utf-8-sig'))
        for key in outputs:
            if key.endswith('.pdf'):
                for page in _pdf(outputs[key]):
                    self.assertIn('NEVYRÁBĚT', page)

    def test_slot_swallowing_and_unsupported_operation(self):
        d = reference(1)
        d['parts'][0]['operations'].append(dict(kind='slot', face='z+', u=30,v=60,width=60,height=10,depth=14))
        self.reject(approved(d), 'odebere celé uložení')
        d = reference()
        d['parts'][0]['operations'][0]['kind'] = 'alien'
        self.reject(approved(d), 'V001-D001.*Operace 1.*Neznámá')

    def test_wrong_document_or_unsupported_dxf(self):
        draw = production30_dxf._draw
        def damaged(*args):
            return draw(*args).replace(b'DRILL_DEPTH_11', b'WRONG_DEPTH_11')
        with patch.object(production30_dxf, '_draw', damaged):
            self.reject(reference(formats=['dxf']), 'V001-D001_Z.*vrstva DRILL')
        labels = production30_pdf._labels
        def swapped(pdf):
            pdf.data = dict(pdf.data, parts=list(reversed(pdf.data['parts'])))
            labels(pdf)
        with patch.object(production30_pdf, '_labels', swapped):
            self.reject(sample(formats=['pdf']), 'stitky.pdf.*záměna štítku')
        original = production30.make_tables
        def transposed(data):
            for table in original(data):
                if table.key == 'operace':
                    table.rows[0][7] += 5
                yield table
        for fmt in ['csv', 'xlsx']:
            with patch.object(production30, 'make_tables', transposed):
                self.reject(reference(formats=[fmt]), 'CSV/operace|XLSX.*Obrábění')

    def test_readback_invalid_step_and_assembly_shift(self):
        local = production30_cad.local_shape
        def shifted(part):
            p = deepcopy(part)
            p['operations'][0]['u'] += 5
            return local(p)
        with patch.object(production30_cad, 'local_shape', shifted):
            self.reject(reference(formats=['step']), 'V001-D001.step.*vrtání 1')
        place = production30_cad.placed_shape
        def open_drawer(p, shape):
            return place(dict(p, y=p['y']+125), shape)
        with patch.object(production30_cad, 'placed_shape', open_drawer):
            self.reject(reference(formats=['step']), 'Sestavy/001.step.*poloha')

    def test_ellipse_aliasing_regression(self):
        d = reference(0)
        p = d['parts'][0]
        p.update(w=1800, d=1030, h=40, axis='z', bands=[], trims={},
                 core=dict(w=1800,d=1030,h=40), rough=dict(w=1800,d=1030,h=40))
        d['bom'] = [dict(p, ids=[p['id']])]
        self.assertIn('STEP/V001-D001.step', self.build(approved(d, formats=['step'])))

    def test_transformed_pocket_and_core_shift(self):
        d = reference(0, 'y')
        p = d['parts'][0]
        p['operations'] = [dict(kind='pocket', face='z-', u=50, v=20, width=11, height=28, depth=4)]
        d['bom'][0]['operations'] = deepcopy(p['operations'])
        d = approved(d, formats=['csv', 'dxf', 'step'], alongGrain=True, workBasis='core')
        local = production30_cad.local_shape

        def moved(part):
            q = deepcopy(part)
            q['operations'][0]['u'] += 5
            return local(q)

        with patch.object(production30_cad, 'local_shape', moved):
            self.reject(d, 'operace 1 Z-.*odebraný materiál')
        out = self.build(d)
        row = _rows(out['CSV/upnuti.csv'])[1]
        self.assertAlmostEqual(float(row[13].replace(',','.')), 19.2)
        self.assertAlmostEqual(float(row[14].replace(',','.')), 538.0)

    def test_rotated_assemblies(self):
        for angle in (-90, 90, 180, 270, 37.5):
            with self.subTest(angle=angle):
                d = reference()
                p = d['parts'][0]
                p.update(x=220, y=-85, z=145, angle=angle, hinge=[220,-85,angle])
                out = self.build(approved(d, formats=['step']))
                self.assertIn('Sestavy/001.step', out)

    def test_margin_and_kerf(self):
        d = reference(0)
        d['cutting'] = dict(kerf=4, skipped=[], sheets=[dict(
            width=620,height=420,code='000527',material='Překližka',decor='Bříza',thickness=18,margin=5,
            utilization=100*605*407.2/620/420,
            placements=[dict(id='V001-D001',x=5,y=5,w=605,h=407.2,rotated=False)])])
        s = d['cutting']['sheets'][0]
        s['placements'][0]['x'] = 4.99
        self.reject(approved(d, formats=['json']), 'Nářez.*V001-D001')
        s['placements'][0]['x'] = 5
        self.assertIn('vyroba.json', self.build(approved(d, formats=['json'])))

    def test_tape_and_malformed_dxf_transform(self):
        d = reference(2, 'y', workBasis='rough', alongGrain=True)
        convert = production30.convert
        def shifted(part, profile):
            q = convert(part, profile)
            q['operations'][0]['v'] += 5
            return q
        with patch.object(production30, 'convert', shifted):
            self.reject(d, 'V001-D001.*upnutí Z.*operace 1.*střed otvoru')
        d = sample()
        d['edges'][0]['length'] -= 2
        self.reject(approved(d), 'Páska.*délka')

    def test_seeded_recipients_1024(self):
        # A separate set from the JS configurator test. Start at the drilling
        # table (known locations on rough stock), derive the design by hand,
        # then read the written table with the recipient's numeric conventions.
        rng = Random(0x32C5)
        d = reference(2, 'x', workBasis='rough', alongGrain=True, formats=['csv'])
        parts, expected = [], {}
        for i in range(1024):
            p = deepcopy(d['parts'][0])
            axis = 'xyz'[i%3]
            a, b = 'xyz'.replace(axis, '')
            keys = dict(zip('xyz', 'wdh'))
            length = 400+i*.25
            width = 300+rng.randrange(900)*.5
            first_tape = rng.choice([.4,.8,1,2])
            first_trim = rng.randrange(8)
            second_tape = rng.choice([.4,.8,1,2])
            second_trim = rng.randrange(8)
            rough_length = length-first_tape-1+first_trim+5
            rough_width = width-second_tape-2+second_trim+6
            rotate = bool(i%2)
            p.update(id=f'V{i+1:04d}-D001', productId=f'V{i+1:04d}', angle=rng.choice([0,31,90,180,270]),
                     thicknessAxis=axis, grain=b if rotate else a)
            for stock, size in [(p,(length,width)), (p['core'], (length-first_tape-1,width-second_tape-2)),
                                (p['rough'], (rough_length,rough_width))]:
                stock[keys[a]], stock[keys[b]], stock[keys[axis]] = *size, 18
            for tape, edge, thickness, trim, span in zip(p['bands'], [a+'-',a+'+',b+'-',b+'+'],
                    [first_tape,1,second_tape,2], [first_trim,5,second_trim,6], [width,width,length,length]):
                tape.update(edge=edge, thickness=thickness, trim=trim, length=span)
            p['trims'] = {t['edge']: t['trim'] for t in p['bands']}
            for n, op in enumerate(p['operations']):
                op['face'] = axis+('+' if n==0 else '-')
                tx, ty = 32 + rng.randrange(80) + n*130, 35 + rng.randrange(120)
                expected[p['id'],op['face'].upper()] = (tx,ty)
                if rotate:
                    op['u'] = rough_length-ty+first_tape-first_trim
                    op['v'] = tx+second_tape-second_trim
                else:
                    op['u'] = tx+first_tape-first_trim
                    op['v'] = ty+second_tape-second_trim
            parts.append(p)
        d['parts'] = parts
        d['bom'] = [dict(p,ids=[p['id']]) for p in parts]
        out = self.build(approved(d, formats=['csv'], alongGrain=True, workBasis='rough'))
        table = _rows(out['CSV/upnuti.csv'])
        for row in table[1:]:
            tx, ty = expected.pop((row[2], row[7]))
            self.assertAlmostEqual(float(row[13].replace(',','.')), tx, msg=row[2])
            self.assertAlmostEqual(float(row[14].replace(',','.')), ty, msg=row[2])
        self.assertFalse(expected)

    def test_write_failures_and_concurrent_change(self):
        d = reference(formats=['json'])
        with patch.object(storage.os, 'fsync', side_effect=OSError(errno.ENOSPC, 'disk full')):
            self.reject(d, 'disk full', OSError)
        with patch.object(storage.os, 'replace', side_effect=InterruptedError('before replace')):
            self.reject(d, 'before replace', InterruptedError)
        verify = production30.verify_package
        def corrupt(path, *args):
            path.write_bytes(b'PK\x03\x04invalid')
            verify(path, *args)
        with patch.object(production30, 'verify_package', corrupt):
            self.reject(d, 'ZIP|zip', (ValueError, zipfile.BadZipFile))
        def concurrent(*args):
            verify(*args)
            d['parts'][0]['name'] = 'jiný výkres'
        with patch.object(production30, 'verify_package', concurrent):
            self.reject(d, 'během exportu změnila')


if __name__ == '__main__':
    unittest.main()
