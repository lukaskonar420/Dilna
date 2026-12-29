"""Opt-in end-to-end catalog export, including STEP re-import, on the desktop worker.

PowerShell: $env:DILNA_CATALOG='1'; .venv/Scripts/python tests/production30_catalog_test.py
"""
import io
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
import zipfile
from concurrent.futures import ThreadPoolExecutor
from xml.etree import ElementTree

sys.path[:0] = ['app', 'vendor']
from production30 import write_package


_CATALOG = """
import {orderData} from './app/production30.js'
import {create,templates} from './app/furniture.js'
import {customProduct} from './app/builder-model.js'
import {presets} from './app/builder-presets.js'
const product = [...templates.map(({id})=>create(id)),
                 ...Object.keys(presets).filter(k=>k!=='blank').map(k=>customProduct(k))]
for (const [i,o] of product.entries()){
    o.mirror=!!(i%2)
    o.angle=i*11%360
}
const first=orderData('Běžný formát',product,{})
if(!first.issues.some(i=>i.blocking&&i.field==='stock'))throw Error('Chybí upozornění na přesah formátu')
console.log(JSON.stringify(orderData('Dílna 3.2.0', product, {},{width:4000,height:3000})))
"""


def _read_step(payload):
    import cad
    reader = cad.STEPControl_Reader()
    if reader.ReadStream('part.step', io.BytesIO(payload)) != cad.IFSelect_RetDone or not reader.TransferRoots():
        raise ValueError('STEP import failed')
    shape = reader.OneShape()
    box = cad.Bnd_Box()
    cad.BRepBndLib.AddOptimal_s(shape, box, False, False)
    return cad.volume(shape), box.Get()


def _bounds(p):
    low, high = [0, 0, 0], [p['w'], p['d'], p['h']]
    for field, second in [('profile', 2), ('plan', 1)]:
        if p.get(field):
            x, y = zip(*p[field])
            low[0], low[second], high[0], high[second] = min(x), min(y), max(x), max(y)
    return low+high


@unittest.skipUnless(os.environ.get('DILNA_CATALOG') == '1', 'Set DILNA_CATALOG=1 to run the catalog test.')
class CatalogExport(unittest.TestCase):
    def test_all_kits_and_recipes(self):
        from PySide6.QtGui import QGuiApplication
        app = QGuiApplication.instance() or QGuiApplication(['Dilna', '-platform', 'offscreen'])
        job = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', _CATALOG]))
        self.assertGreaterEqual(len(job['products']), 211)
        parts = job['parts']
        self.assertTrue(any(p.get('tilted') for p in parts))
        for p in parts:
            if p['key'] in ('left', 'right', 'cap') or p['key'].endswith('partition'):
                if not p.get('profile') and not p.get('axis'):
                    # Check the factory boards that have exact rectangular XZ
                    # helper profiles in the renderer but different stock axes.
                    if p['productId'] == 'V001':
                        self.assertEqual(p['thicknessAxis'], 'z' if p['key'] == 'cap' else 'x')
        with tempfile.TemporaryDirectory() as root:
            target = Path(root)/'Katalog.zip'
            start = time.perf_counter()
            with ThreadPoolExecutor(max_workers=1) as pool:
                pool.submit(write_package, target, job).result()
            elapsed = time.perf_counter() - start
            with zipfile.ZipFile(target) as archive:
                print(json.dumps(dict(seconds=elapsed, bytes=target.stat().st_size,
                                      products=len(job['products']), parts=len(parts),
                                      sheets=len(job['cutting']['sheets']), files=len(archive.namelist()))),
                      file=sys.stderr, flush=True)
                self.assertIsNone(archive.testzip())
                self.assertEqual(len(json.loads(archive.read('vyroba.json'))['parts']), len(parts))
                with zipfile.ZipFile(io.BytesIO(archive.read('vyroba.xlsx'))) as book:
                    for name in book.namelist():
                        ElementTree.fromstring(book.read(name))
                import ezdxf
                totals = {}
                for p in parts:
                    with self.subTest(key=p['id'], product=p['product'], name=p['name']):
                        volume, limits = _read_step(archive.read(f"STEP/{p['id']}.step"))
                        self.assertGreater(volume, 0)
                        for actual, expected in zip(limits, _bounds(p)):
                            self.assertAlmostEqual(actual, expected, delta=0.0001)
                        totals[p['productId']] = totals.get(p['productId'], 0)+volume
                for i, volume in enumerate(totals.values(), 1):
                    with self.subTest(assembly=i):
                        actual, _ = _read_step(archive.read(f'Sestavy/{i:03d}.step'))
                        self.assertTrue(math.isclose(actual, volume, rel_tol=1e-8), (actual, volume))
                for name in archive.namelist():
                    if name.endswith('.dxf'):
                        drawing = ezdxf.read(io.StringIO(archive.read(name).decode()))
                        self.assertEqual(drawing.units, ezdxf.units.MM)
                        self.assertFalse(drawing.audit().has_errors, name)
                    if name.endswith('.pdf'):
                        contents = archive.read(name)
                        self.assertTrue(contents.startswith(b'%PDF-') and contents.rstrip().endswith(b'%%EOF'))
            self.assertIsNotNone(app)


if __name__ == '__main__':
    unittest.main()
