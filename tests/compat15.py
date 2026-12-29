r"""Roundtrip the original 1.0 examples with the shipping storage and CAD engines.

From the repository root run .venv\Scripts\python.exe -X utf8 tests/compat15.py.
The Node test coordinates the checks. Only the full invocation creates the report.
"""
import hashlib
import importlib.util
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OLD = ROOT / 'dist' / 'Dilna-1.0'
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'app'))
import storage


def storage_10():
    spec = importlib.util.spec_from_file_location('dilna10_storage', OLD / 'app' / 'storage.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def require(ok, message):
    if not ok:
        raise ValueError(message)


def load_originals():
    legacy = storage_10()
    root = OLD / 'samples'
    documents = []
    for path in sorted(root.rglob('*.dilna')):
        with zipfile.ZipFile(path) as archive:
            require(archive.testzip() is None, f'Invalid archive {path.name}')
        doc = storage.read(path)
        require(legacy.read(path) == doc, f'1.0 and 1.5 loaders disagree for {path.name}')
        documents.append(dict(name=path.relative_to(root).as_posix(), doc=doc,
                              sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
    return documents


def rebuild(doc):
    import cad
    checks = []
    for obj in doc['objects']:
        if obj['type'] != 'cad':
            continue
        spec = dict(obj['spec'])
        if spec.get('mode') == 'step':
            spec['stepData'] = doc['assets'][spec['stepAsset']]['data']
        mesh = cad.evaluate(spec)
        prior = obj['mesh']
        require(len(mesh['dimensions']) == 3 and
                all(math.isclose(a, b, abs_tol=1e-6) for a, b in zip(mesh['dimensions'], prior['dimensions'])),
                f"Changed CAD dimensions for {obj['name']}")
        require(math.isclose(mesh['volume'], prior['volume'], rel_tol=1e-9, abs_tol=1e-6),
                f"Changed CAD volume for {obj['name']}")
        checks.append(dict(mode=spec.get('mode', 'extrude'), operations=len(spec['ops']),
                           sameDisplayMesh=mesh['data'] == prior['data'], volumeMm3=mesh['volume']))
    return checks


def roundtrip(documents, full):
    legacy = storage_10()
    results = []
    with tempfile.TemporaryDirectory(prefix='dilna-compat-') as scratch:
        for index, doc in enumerate(documents):
            path = Path(scratch) / f'{index}.dilna'
            storage.save(path, doc)
            with zipfile.ZipFile(path) as archive:
                require(archive.testzip() is None, f'Invalid new archive {index}')
            reopened = storage.read(path)
            require(doc == reopened == legacy.read(path), f'Archive changed on save {index}')
            results.append(dict(doc=reopened, cad=rebuild(reopened) if full else []))
    return results


def main():
    if len(sys.argv) == 1:
        env = dict(os.environ, DILNA_COMPAT_FULL='1', DILNA_COMPAT_PYTHON=sys.executable)
        return subprocess.run(['node', '--test', 'tests/compat15.test.js'], cwd=ROOT, env=env).returncode
    if sys.argv[1:] == ['--load']:
        result = load_originals()
    elif sys.argv[1:] == ['--roundtrip']:
        result = roundtrip(json.load(sys.stdin), os.environ.get('DILNA_COMPAT_FULL') == '1')
    else:
        raise SystemExit('Run tests/compat15.py without arguments for the complete check.')
    json.dump(result, sys.stdout, ensure_ascii=False, allow_nan=False)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
