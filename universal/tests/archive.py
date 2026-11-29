"""Resolve release packages while keeping old regression fixtures usable."""

def runtime_zip(root, version):
    prefix = 'promptqueue-ai' if tuple(map(int, version.split('.'))) >= (3, 1, 6) else 'prompt-desk'
    return root.parent / 'dist' / f'{prefix}-{version}.zip'
