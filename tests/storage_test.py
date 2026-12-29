import unittest, tempfile
from pathlib import Path
from app import storage as store


class Storage(unittest.TestCase):
    def test_roundtrip(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'Čelo.dilna'
            data={'version':1, 'objects':[{'čelo':600}], 'room':{},'assets':{'dekor':'data:'}}
            store.save(f,data)
            self.assertEqual(store.read(f),data)
            store.save(f,dict(data,objects=[]))
            f.write_bytes(b'broken')
            with self.assertRaises(ValueError):
                store.read(f)
            self.assertEqual(store.recover(f),data)
            with self.assertRaises(ValueError):
                store.save(f,dict(data,version=2))

    def test_interruption(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'autosave.dilna'
            data={'version':1,'objects':[], 'room':{}}
            store.save(f,data)
            with self.assertRaises(OSError):
                store.atomic(f, lambda file: (_ for _ in ()).throw(OSError()))
            self.assertEqual(store.read(f),data)
            self.assertFalse(list(Path(d).glob('*.part')))

    def test_worker_stops_during_real_zip_flush(self):
        import subprocess,sys
        # The child has a private temporary profile. Terminate after the new
        # ZIP is flushed but before atomic publication of the checkpoint.
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'obnova.dilna'
            data={'version':1,'objects':[{'w':600}],'room':{},'draft':{'s':{'shape':'poly'}}}
            store.save(path,data)
            worker="""from app import storage
import os,sys
old=os.fsync
def flush(fd):
    old(fd)
    os._exit(79)
os.fsync=flush
storage.save(sys.argv[1],{'version':1,'objects':[{'w':800}],'room':{}})
"""
            result=subprocess.run([sys.executable,'-c',worker,str(path)],timeout=30)
            self.assertEqual(result.returncode,79)
            self.assertTrue(list(Path(d).glob('*.part')))
            self.assertEqual(store.recover(path),data)
            store.save(path,dict(data,objects=[{'w':750}]))
            self.assertEqual(store.read(path)['objects'][0]['w'],750)
            self.assertEqual(store.read(str(path)+'.bak'),data)
