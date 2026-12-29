from pathlib import Path
import tempfile,unittest,zipfile
from app import storage


class InvalidCheckpoint(unittest.TestCase):
    def test_bad_checkpoint_is_skipped(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'working.dilna'
            doc=dict(version=1,room={},objects=[])
            storage.save(Path(str(f)+'.bak'),doc)
            for bad in ['NaN','-Infinity','Infinity']:
                with zipfile.ZipFile(f,'w') as z:
                    z.writestr('projekt.json','{"version":1,"room":{},"objects":[], "width":'+bad+'}')
                with self.assertRaises(ValueError):storage.read(f)
                self.assertEqual(storage.recover(f),doc)
