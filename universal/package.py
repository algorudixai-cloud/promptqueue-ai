"""Build a clean, loadable MV3 ZIP plus the reproducible source archive."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import json

ROOT = Path(__file__).resolve().parent
DIST = ROOT.parent / 'dist'
DIST.mkdir(exist_ok=True)
runtime = [p for p in ROOT.iterdir() if p.suffix in ('.js', '.css', '.html') or p.name == 'manifest.json']
runtime += list((ROOT / 'flow').glob('*.js')) + list((ROOT / 'icons').glob('promptqueue-*')) + [ROOT / 'icons' / 'promptqueue.svg']
manifest = json.loads((ROOT / 'manifest.json').read_text('utf8'))
prefix = 'bulkpromptqueue-ai-' + manifest['version']
def write_zip(path, files):
    with ZipFile(path, 'w', ZIP_DEFLATED) as z:
        for f in sorted(files):
            z.write(f, f.relative_to(ROOT))
    with ZipFile(path) as z:
        assert z.testzip() is None
        assert 'manifest.json' in z.namelist()
        for item in [manifest['background']['service_worker'],manifest['side_panel']['default_path'],*manifest.get('icons',{}).values(),'icons/promptqueue.svg']:
            assert item in z.namelist()
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    (DIST / (path.name+'.sha256')).write_text(digest+'  '+path.name+'\n',encoding='ascii')
    print(path, digest)
write_zip(DIST / (prefix+'.zip'),runtime)
source = [p for p in ROOT.rglob('*') if p.is_file() and '__pycache__' not in p.parts and p.suffix!='.pyc']
write_zip(DIST / (prefix+'-source.zip'),source)

