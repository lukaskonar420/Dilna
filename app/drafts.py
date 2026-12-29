"""Reserve a recovery slot per open desktop window, including portable mode."""
from pathlib import Path
import re
from PySide6.QtCore import QLockFile


def reserve(base):
    """Reuse abandoned drafts before opening a fresh slot. Never take a live one."""
    base=Path(base)
    def slot(i):
        return base if i==0 else base.with_name(f'{base.stem}-{i}{base.suffix}')
    pattern=re.compile(re.escape(base.stem)+r'(?:-([1-9][0-9]{0,5}))?'+re.escape(base.suffix)+r'(?:\.bak)?$')
    existing={}
    for path in base.parent.glob(base.stem+'*'):
        match=pattern.fullmatch(path.name)
        if not match:continue
        i=int(match[1] or 0)
        try:existing[i]=max(existing.get(i,0),path.stat().st_mtime_ns)
        except FileNotFoundError:continue

    def acquire(i):
        path=slot(i)
        lock=QLockFile(str(path)+'.lock')
        # A long work session does not make the file stale. Qt can still
        # reclaim it when the owning process has actually exited.
        lock.setStaleLockTime(0)
        if lock.tryLock(0):return path,lock
        if lock.error()!=QLockFile.LockError.LockFailedError:
            raise OSError('Nelze rezervovat automatickou zálohu ve složce '+str(path.parent))
    for i in sorted(existing,key=existing.get,reverse=True):
        result=acquire(i)
        if result:return result
    for i in range(1000000):
        if i not in existing:
            result=acquire(i)
            if result:return result
    raise OSError('Není volné místo pro další automatickou zálohu.')
