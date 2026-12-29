"""Local portable projects, with an atomic last-good checkpoint."""
import json
import os
import shutil
import tempfile
import zipfile
from pathlib import Path

LIMIT = 384 * 1024**2


def atomic(path, write, backup=False, verify=None):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=path.name + '.', suffix='.part')
    try:
        with os.fdopen(fd, 'wb') as f:
            write(f)
            f.flush()
            os.fsync(f.fileno())
        if verify is not None:
            verify(Path(tmp))
        if backup and path.exists():
            with path.open('rb') as previous:
                atomic(str(path)+'.bak', lambda f: shutil.copyfileobj(previous, f))
        os.replace(tmp, path)
    finally:
        Path(tmp).unlink(missing_ok=True)


def invalid_number(value):
    raise ValueError('Soubor obsahuje neplatné číslo '+str(value)[:20]+'.')


def validate(project):
    if not isinstance(project, dict) or project.get('version') != 1:
        raise ValueError('Neznámá verze projektu. Původní soubor zůstává beze změny.')
    if not isinstance(project.get('objects'),list) or not isinstance(project.get('room'),dict):
        raise ValueError('V souboru chybí geometrie místnosti nebo seznam objektů.')
    return project


def save(path, project):
    data = json.dumps(validate(project), ensure_ascii=False, allow_nan=False).encode()
    if len(data) > LIMIT:
        raise ValueError('Velikost projektu překračuje 384 MB. Zmenšete vlastní textury nebo sítě.')
    def write(f):
        with zipfile.ZipFile(f,'w',zipfile.ZIP_DEFLATED,compresslevel=2) as z:
            z.writestr('projekt.json',data)
    atomic(path,write,True)


def read(path):
    try:
        with zipfile.ZipFile(path) as z:
            if z.namelist().count('projekt.json')!=1:
                raise ValueError('Soubor nemá jednoznačný záznam projektu.')
            if z.getinfo('projekt.json').file_size > LIMIT:
                raise ValueError('Příliš velký projekt.')
            return validate(json.loads(z.read('projekt.json'),parse_constant=invalid_number))
    except (KeyError, json.JSONDecodeError, zipfile.BadZipFile, UnicodeError, RecursionError, RuntimeError) as e:
        raise ValueError('Poškozený projekt. Otevřete předchozí verzi s příponou .bak.') from e


def recover(path):
    for file in (path, Path(str(path)+'.bak')):
        try:
            return read(file)
        except (ValueError,OSError):
            continue
