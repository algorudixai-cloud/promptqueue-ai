"""Create a complete delivery ZIP with the store package and listing media."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile
import json
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
manifest = json.loads((ROOT / 'universal' / 'manifest.json').read_text('utf8'))
version = manifest['version']

# Build the actual extension package separately, with manifest.json at its root.
subprocess.run([sys.executable, str(ROOT / 'universal' / 'package.py')], check=True)
store_zip = DIST / f'bulkpromptqueue-ai-{version}.zip'
with ZipFile(store_zip) as package:
    assert package.testzip() is None
    assert json.loads(package.read('manifest.json'))['version'] == version

assets = ROOT / 'assets' / 'brand'
website = ROOT / 'website' / 'dist' / 'assets'
contents = {
    f'1-Extension-Upload/{store_zip.name}': store_zip,
    '2-Store-Images/Store-Icon-128x128.png': assets / 'BulkPromptQueue-AI-Store-Icon-128x128.png',
    '2-Store-Images/Extension-Screenshot-1280x800.jpg': assets / 'BulkPromptQueue-AI-Store-Screenshot-1280x800.jpg',
    '2-Store-Images/Overview-1280x800.jpg': assets / 'BulkPromptQueue-AI-Homepage-Store-1280x800.jpg',
    '2-Store-Images/Logo.png': assets / 'BulkPromptQueue-AI-Logo.png',
    '2-Store-Images/Wordmark.svg': assets / 'BulkPromptQueue-AI-Wordmark.svg',
    '3-Video/BulkPromptQueue-AI-Demo-3.1.6.mp4': website / 'bulkpromptqueue-promo.mp4',
    '3-Video/English-Captions.vtt': website / 'bulkpromptqueue-captions.vtt',
    '4-Guide/User-Manual-3.1.6.pdf': website / 'bulkpromptqueue-user-manual.pdf',
}
for name, path in contents.items():
    if not path.is_file():
        raise FileNotFoundError(f'{name}: {path}')

instructions = f'''BulkPromptQueue AI {version} - COMPLETE DELIVERY

First, extract this complete ZIP to a folder on your computer.

TO UPLOAD THE EXTENSION:
1. Open the Chrome Web Store Developer Dashboard and select your extension.
2. In Package, upload the ZIP in the 1-Extension-Upload folder.
   Do not unzip that inner extension ZIP. Do not upload this complete ZIP.

TO ADD THE IMAGES:
1. Open Store listing > Graphic assets in the Developer Dashboard.
2. Upload Store-Icon-128x128.png as the Store icon.
3. Upload Extension-Screenshot-1280x800.jpg as a screenshot. The Overview
   image and logo are also supplied for your promotional use.

TO ADD THE VIDEO:
1. Upload the MP4 from the 3-Video folder to your YouTube account.
2. Copy its YouTube link and paste it into the promotional video field in
   Store listing. Chrome Web Store listing media is added separately from
   the extension package.
3. Save the draft and submit it for review when the listing is ready.

The video and manual demonstrate version 3.1.6. Version {version} retains
the same workflow; the video's responses are simulated for the demonstration.

Website: https://bulkpromptqueue-ai-316.epiccherry16.chatgpt.site/
Support: algorudixai@gmail.com
'''

output = DIST / f'BulkPromptQueue-AI-{version}-Complete.zip'
with ZipFile(output, 'w') as bundle:
    bundle.writestr('READ-ME-FIRST.txt', instructions, compress_type=ZIP_DEFLATED)
    for name, path in contents.items():
        compression = ZIP_STORED if path.suffix.lower() in {'.zip', '.mp4', '.jpg', '.png', '.pdf'} else ZIP_DEFLATED
        bundle.write(path, name, compress_type=compression)
with ZipFile(output) as bundle:
    assert bundle.testzip() is None
    assert set(bundle.namelist()) == {'READ-ME-FIRST.txt', *contents}
print('Complete delivery ZIP:', output)
