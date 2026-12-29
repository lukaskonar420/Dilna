import base64,json,sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path('app').resolve()))
import main


class Import(unittest.TestCase):
    def test_external_files_and_traversal(self):
        with tempfile.TemporaryDirectory() as d:
            folder=Path(d)/'Model'
            folder.mkdir()
            (folder/'mesh.bin').write_bytes(b'123')
            (folder/'texture.png').write_bytes(b'abc')
            doc=dict(asset={'version':'2.0'},buffers=[{'uri':'mesh.bin'}],images=[{'uri':'texture.png'}])
            gltf=folder/'test.gltf'
            gltf.write_text(json.dumps(doc))
            value=main.asset(gltf)
            packed=json.loads(base64.b64decode(value['data'].split(',')[1]))
            self.assertTrue(packed['images'][0]['uri'].startswith('data:image/png;base64,'))
            self.assertEqual(base64.b64decode(packed['buffers'][0]['uri'].split(',')[1]),b'123')
            doc['buffers'][0]['uri']='../outside.bin'
            gltf.write_text(json.dumps(doc))
            with self.assertRaises(ValueError):main.asset(gltf)

    def test_portable_texture(self):
        # A local JPEG also available in a source checkout without downloaded assets.
        file=Path('app/thumbs/demo-kitchen.jpg')
        asset=main.asset(file)
        self.assertTrue(asset['data'].startswith('data:image/jpeg;base64,'))
        self.assertEqual(base64.b64decode(asset['data'].split(',')[1]),file.read_bytes())

    def test_wavefront_materials(self):
        with tempfile.TemporaryDirectory() as d:
            folder=Path(d)/'room'
            folder.mkdir()
            obj=folder/'box.obj'
            obj.write_text('mtllib box.mtl\nusemtl drevo\n')
            (folder/'dub.jpg').write_bytes(b'local')
            lib=folder/'box.mtl'
            lib.write_text('newmtl drevo\nKd 0.1 0.5 0.4\nd 0.8\nmap_Kd dub.jpg\n')
            mat=main.asset(obj)['materials']['drevo']
            self.assertEqual(mat['color'],[0.1,0.5,0.4])
            self.assertEqual(mat['opacity'],.8)
            self.assertEqual(base64.b64decode(mat['map'].split(',')[1]),b'local')
            lib.write_text('newmtl drevo\nmap_Kd ../invalid.jpg\n')
            with self.assertRaises(ValueError):main.asset(obj)

    def test_examples_are_local_and_unsaved(self):
        from types import SimpleNamespace
        from unittest.mock import patch
        link=SimpleNamespace(window=None,pending=Path('old.dilna'),recent=[],current=None)
        for key in main.EXAMPLES:
            doc=main.Bridge.execute(link,'example',key)
            self.assertTrue(doc['objects'])
            self.assertIsNone(link.pending)
        with self.assertRaises(ValueError):main.Bridge.execute(link,'example','../invalid')
        self.assertEqual(len(main.Bridge.execute(link,'presets',None)['templates']),21)
        with patch.object(main.QFileDialog,'getOpenFileName',return_value=(str(main.ROOT/'samples/Kuchyně L.dilna'),'')):
            main.Bridge.execute(link,'read','dialog')
        self.assertIsNone(link.pending)
        with tempfile.TemporaryDirectory() as d:
            own=Path(d)/'vlastní.dilna'
            main.storage.save(own,doc)
            with patch.object(main.QFileDialog,'getOpenFileName',return_value=(str(own),'')):
                main.Bridge.execute(link,'read','dialog')
            self.assertEqual(link.pending,own)
