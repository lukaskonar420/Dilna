"""Prepare local dependencies for running Dílna from source (Python 3.12)."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import tarfile
from tempfile import NamedTemporaryFile
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / 'app'
PACKAGES = {
    'three': ('https://registry.npmjs.org/three/-/three-0.187.0.tgz',
              'ff540832ded0cfe919764d24a3d88f3e2a05f23303f876423e4f893841e90728'),
    'icons': ('https://registry.npmjs.org/lucide-static/-/lucide-static-0.545.0.tgz',
              '504ff853e30a745ec91c82a8ddcfc0a0d4e0fe7474f341ff87cbe5f24668d7dc'),
}


def target(folder, name):
    path = (folder / name).resolve()
    if not path.is_relative_to(folder.resolve()) or path == folder.resolve():
        raise ValueError(f'Neplatná cesta: {name}')
    return path


def checksum(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def fetch(path, url, expected, offline):
    if path.is_file() and checksum(path) == expected:
        return
    if offline:
        raise ValueError(f'Chybí soubor nebo nesouhlasí SHA-256: {path}')
    path.parent.mkdir(parents=True, exist_ok=True)
    request = Request(url, headers={'User-Agent': 'Dilna/3.2.0 (desktop furniture editor)'})
    with NamedTemporaryFile(dir=path.parent, suffix='.part', delete=False) as tmp:
        partial = Path(tmp.name)
    try:
        with urlopen(request, timeout=60) as response, partial.open('wb') as out:
            shutil.copyfileobj(response, out)
        if checksum(partial) != expected:
            raise ValueError(f'Nesouhlasí SHA-256: {url}')
        partial.replace(path)
    finally:
        partial.unlink(missing_ok=True)


def prepare_package(name, offline):
    path = ROOT / 'deps' / (name + '.tgz')
    fetch(path, *PACKAGES[name], offline)
    with tarfile.open(path, 'r:gz') as package:
        for member in package:
            if not member.isfile() or not member.name.startswith('package/'):
                continue
            file = member.name.removeprefix('package/')
            if name == 'three':
                if file not in ('LICENSE', 'package.json', 'build/three.module.js',
                                'build/three.core.js') and not file.startswith('examples/jsm/'):
                    continue
            else:
                if file != 'LICENSE' and not (file.startswith('icons/') and file.endswith('.svg')):
                    continue
                file = file.removeprefix('icons/')
            dest = target(APP / name, file)
            dest.parent.mkdir(parents=True, exist_ok=True)
            with package.extractfile(member) as source:
                dest.write_bytes(source.read())
    if not (APP / name / 'LICENSE').is_file():
        raise ValueError(f'Chybí licence balíčku {name}.')


def prepare_assets(offline):
    catalog = json.loads((APP / 'catalog.json').read_text('utf8'))
    for i, item in enumerate(catalog, start=1):
        if item['license'] != 'CC0-1.0' or item['source'] != 'https://polyhaven.com/a/' + item['id']:
            raise ValueError(f"Nelze ověřit původ položky {item['id']}.")
        print(f"Poly Haven {i}/{len(catalog)} – {item['id']}", flush=True)
        for file in item['files']:
            name, url = file['path'], file['url']
            if not (url.startswith('https://dl.polyhaven.org/file/ph-assets/')
                    and re.fullmatch(r'05_POLYHAVEN/[a-zA-Z0-9_./-]+[.](gltf|jpg|bin|hdr)', name)
                    and '..' not in name.split('/')):
                raise ValueError(f'Neplatný zdroj: {name}')
            fetch(target(APP / 'assets', name), url, file['sha256'], offline)


def main():
    parser = argparse.ArgumentParser(description='Příprava zdrojové verze Dílny')
    parser.add_argument('--offline', action='store_true', help='Ověřit místní soubory bez stahování.')
    parser.add_argument('--web-only', action='store_true', help='Jen Three.js a ikony pro testy.')
    args = parser.parse_args()
    for name in PACKAGES:
        print(f'Připravuji {name}…', flush=True)
        prepare_package(name, args.offline)
    if not args.web_only:
        prepare_assets(args.offline)
    print('Hotovo.')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, tarfile.TarError) as error:
        raise SystemExit(f'Příprava se nezdařila. {error}') from error
