from pathlib import Path
import tempfile,unittest
from app import drafts,storage


class DraftIsolation(unittest.TestCase):
    def test_windows_do_not_overwrite_or_clear_other_drafts(self):
        with tempfile.TemporaryDirectory() as d:
            base=Path(d)/'obnova.dilna'
            a,lock=drafts.reserve(base)
            self.assertEqual(a,base)
            first=dict(version=1,room={},objects=[],title='Kuchyň')
            storage.save(a,first)
            b,other=drafts.reserve(base)
            self.assertNotEqual(a,b)
            second=dict(first,title='Ložnice')
            storage.save(b,second)
            a.unlink()
            lock.unlock()
            self.assertEqual(storage.recover(b),second)
            other.unlock()
            c,restored=drafts.reserve(base)
            self.assertEqual(b,c)
            restored.unlock()

    def test_recover_secondary_backup_without_primary(self):
        with tempfile.TemporaryDirectory() as d:
            base=Path(d)/'obnova.dilna'
            backup=base.with_name('obnova-3.dilna.bak')
            doc=dict(version=1,room={},objects=[])
            storage.save(backup,doc)
            (base.parent/'obnova-cizi.dilna').write_bytes(b'')
            target,lock=drafts.reserve(base)
            self.assertEqual(target.name,'obnova-3.dilna')
            self.assertEqual(storage.recover(target),doc)
            lock.unlock()
