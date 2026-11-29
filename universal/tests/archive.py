"""Resolve release packages while keeping old regression fixtures usable."""
import json

def runtime_zip(root, version):
    current_version = json.loads((root / 'manifest.json').read_text('utf8'))['version']
    if version == current_version:
        prefix = 'bulkpromptqueue-ai'
    else:
        prefix = 'promptqueue-ai' if tuple(map(int, version.split('.'))) >= (3, 1, 6) else 'prompt-desk'
    return root.parent / 'dist' / f'{prefix}-{version}.zip'
