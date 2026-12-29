"""Production 3.1 cross-checks, independent of the desktop and live customer documents."""
import copy
import csv
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import zipfile
from xml.etree import ElementTree

sys.path[:0] = ['app', 'vendor']
from production30 import write_package
from production31_purchases import validate_purchases
from PySide6.QtCore import QBuffer, QIODevice
from PySide6.QtGui import QGuiApplication
from PySide6.QtPdf import QPdfDocument

SCRIPT = """
import {orderData} from './app/production30.js'
import {newJoint} from './app/joints31.js'
import {customProduct} from './app/builder-model.js'
import {create,templates} from './app/furniture.js'
const options={formats:['csv','xlsx','pdf','json']}
const cabinet=customProduct('linenPress',{mirror:true})
cabinet.joints=[newJoint('dowel','Bok','Dno',{id:'three-dowels',count:3}),
                newJoint('cam','Bok','Puda',{id:'two-cams',count:2})]
const panel=customProduct('drillPanel')
const order=orderData('Výroba a nákup',[cabinet,panel],{},options)
const stock=orderData('Profily',templates.map(p=>create(p.id)),{},options)
const cases=['dowel','confirmat','cam','screw','shelf','hinge'].map(type=>{
    const cabinet=customProduct('cabinet',{mirror:true,angle:22.5})
    const neighbor=type==='hinge'?'Dvere':'Police'
    cabinet.nodes.find(n=>n.id===neighbor).assembly='Výběr'
    cabinet.joints=[newJoint(type,'Levy',neighbor)]
    return [orderData(type,[cabinet],{},options),orderData(type,[cabinet],{},{...options,group:'Výběr'})]
})
console.log(JSON.stringify([order,stock,cases]))
"""


class PurchaseReport(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = QGuiApplication.instance() or QGuiApplication(['Dilna', '-platform', 'offscreen'])
        cls.data, cls.stock, cls.cases = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', SCRIPT]))

    def test_each_joint_on_complete_and_partial_scope(self):
        for whole, partial in self.cases:
            with self.subTest(kind=whole['name']):
                validate_purchases(whole)
                validate_purchases(partial)
                self.assertTrue(all(p['group'] == 'Výběr' for p in partial['parts']))
                if whole['name'] == 'hinge':
                    self.assertEqual({h['type']: h['count'] for h in whole['hardware']}, {'plate': 2, 'hinge': 2})
                if whole['name'] == 'dowel':
                    self.assertEqual(whole['hardware'][0]['count'], 6)
                    self.assertEqual(partial['hardware'], [])

    def test_validate_materials_and_corrupted_order(self):
        validate_purchases(self.data)
        validate_purchases(self.stock)
        self.assertTrue({'sheet', 'rod', 'unplaced'} <= {r['kind'] for r in self.stock['purchases']})
        for alteration in ('double', 'orphan', 'lost', 'tamper', 'unit', 'charge'):
            d = copy.deepcopy(self.data)
            rows = d['purchases']
            item = next(r for r in rows if r['kind'] == 'hardware')
            if alteration == 'double':
                rows.append(dict(item))
            elif alteration == 'orphan':
                item['ids'].append('V999-D999')
            elif alteration == 'lost':
                rows.pop()
            elif alteration == 'tamper':
                item['quantity'] += 1
            elif alteration == 'unit':
                item['unit'] = 'm'
            else:
                p = next(p for p in d['parts'] if p['hardware'])
                p['hardware'].append(dict(p['hardware'][0]))
            with self.subTest(alteration), self.assertRaisesRegex(ValueError, 'Nákup'):
                validate_purchases(d)

    def test_uncounted_counterparts_and_missing_or_duplicated_real_components(self):
        for alteration in ('double', 'orphan', 'removed', 'wrong_count'):
            d = copy.deepcopy(self.data)
            sides = [p for p in d['parts'] if p['key'].startswith('Bok_')]
            side = sides[0]
            bottom = next(p for p in d['parts'] if p['key'] == 'Dno_0')
            pin = next(h for h in side['hardware'] if h['type'] == 'dowel')
            if alteration == 'double':
                bottom['hardware'].append(dict(pin, mate=side['key']))
            elif alteration == 'orphan':
                bottom['operations'].pop()
            elif alteration == 'removed':
                side['hardware'].remove(pin)
            else:
                pin['count'] += 1
            with self.subTest(alteration), self.assertRaisesRegex(ValueError, 'Nákup'):
                validate_purchases(d)

    def test_corruption_rejected_before_destination_change(self):
        d = copy.deepcopy(self.data)
        d['purchases'][0]['quantity'] = 99999
        with tempfile.TemporaryDirectory() as root:
            target = Path(root)/'archive.zip'
            target.write_bytes(b'preserve this destination')
            with self.assertRaisesRegex(ValueError, 'Nákup'):
                write_package(target, d)
            self.assertEqual(target.read_bytes(), b'preserve this destination')

    def test_csv_xlsx_pdf_and_links(self):
        d = copy.deepcopy(self.data)
        with tempfile.TemporaryDirectory() as root:
            target = Path(root)/'výroba.zip'
            write_package(target, d)
            with zipfile.ZipFile(target) as z:
                self.assertIsNone(z.testzip())
                records = {name: z.read(name) for name in z.namelist()}

        def read_csv(name):
            raw = records['CSV/'+name+'.csv']
            return list(csv.DictReader(io.StringIO(raw.decode('utf-8-sig')), delimiter=';'))

        shop = read_csv('nakup')
        self.assertEqual(len(shop), len(d['purchases']))
        self.assertEqual([r['Množství'] for r in shop if r['Kód'] == 'ABS-DUB-1'], ['2,788'])
        self.assertEqual([r['Množství'] for r in shop if r['Kód'] == 'P-01'], ['4'])
        self.assertEqual(sum(int(r['Množství']) for r in shop if r['Kategorie'] == 'Spojovací materiál'), 14)
        ids = {p['key']: p['id'] for p in d['parts']}
        for name in ('operace', 'kovani', 'spoje'):
            linked = [r for r in read_csv(name) if r['ID spoje'] == 'three-dowels']
            self.assertEqual(len(linked), 12 if name == 'operace' else 2)
            for row in linked:
                if row['ID dílce'] == ids['Dno_0']:
                    self.assertIn(row['Protilehlý dílec'], (ids['Bok_0'], ids['Bok_1']))
                else:
                    self.assertEqual(row['Protilehlý dílec'], ids['Dno_0'])
            if name != 'operace':
                self.assertEqual(sum(int(r['Množství']) for r in linked), 6)
        cams = [r for r in read_csv('spoje') if r['ID spoje'] == 'two-cams']
        self.assertEqual(len({r['Kód'] for r in cams}), 2)
        self.assertEqual(sum(int(r['Množství']) for r in cams), 8)
        with zipfile.ZipFile(io.BytesIO(records['vyroba.xlsx'])) as book:
            xml = ElementTree.fromstring(book.read('xl/workbook.xml'))
            tabs = [s.get('name') for s in xml.findall('.//{*}sheet')]
            self.assertIn('Spoje', tabs)
            number = tabs.index('Nákup')+1
            sheet = ElementTree.fromstring(book.read(f'xl/worksheets/sheet{number}.xml'))
            cells = sheet.findall('.//{*}row')[1:]
            self.assertEqual(len(cells), len(shop))
            for line, text in zip(cells, shop):
                self.assertEqual(''.join(line[1].itertext()), text['Kód'])
                self.assertEqual(float(line[3].findtext('{*}v')), float(text['Množství'].replace(',', '.')))
        pdf = QPdfDocument()
        buffer = QBuffer()
        buffer.setData(records['PDF/nakup.pdf'])
        buffer.open(QIODevice.ReadOnly)
        try:
            pdf.load(buffer)
            self.assertEqual(pdf.status(), QPdfDocument.Status.Ready)
            body = pdf.getAllText(0).text()
            for keyword in ('Nákup materiálu', 'P-01', 'U-01', 'ABS-DUB-1', 'VZ-36'):
                self.assertIn(keyword, body)
        finally:
            pdf.close()
            buffer.close()


if __name__ == '__main__':
    unittest.main()
