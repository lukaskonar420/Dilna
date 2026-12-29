"""Verify the asset manifest and the local preparation step without network access."""
import hashlib
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import prepare


class Prepare(unittest.TestCase):
    def test_catalog_sources(self):
        catalog = json.loads((prepare.APP / 'catalog.json').read_text('utf8'))
        seen = set()
        for item in catalog:
            self.assertTrue(item['authors'].strip())
            self.assertEqual(item['source'], 'https://polyhaven.com/a/' + item['id'])
            self.assertEqual(item['license'], 'CC0-1.0')
            self.assertIn(item['entry'], [f['path'] for f in item['files']])
            for f in item['files']:
                self.assertNotIn(f['path'].casefold(), seen)
                seen.add(f['path'].casefold())
                self.assertRegex(f['sha256'], '^[0-9a-f]{64}$')
                self.assertTrue(f['url'].startswith('https://dl.polyhaven.org/file/ph-assets/'))

    def test_integrity_and_offline(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(prepare, 'urlopen') as get:
            path = Path(folder) / 'data.bin'
            url = 'https://example.invalid/data.bin'
            expected = hashlib.sha256(b'new').hexdigest()
            path.write_bytes(b'old')
            with self.assertRaises(ValueError):
                prepare.fetch(path, url, expected, True)
            get.assert_not_called()
            get.return_value = io.BytesIO(b'incomplete')
            with self.assertRaises(ValueError):
                prepare.fetch(path, url, expected, False)
            self.assertEqual(path.read_bytes(), b'old')
            self.assertEqual(list(path.parent.iterdir()), [path])
            get.return_value = io.BytesIO(b'new')
            prepare.fetch(path, url, expected, False)
            prepare.fetch(path, url, expected, True)
            self.assertEqual(get.call_count, 2)

    def test_stays_in_target_folder(self):
        with self.assertRaises(ValueError):
            prepare.target(prepare.APP / 'assets', '../main.py')
