"""Render the project-owned SVG mark to Chrome's required PNG sizes with Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
svg = (ROOT / 'icons' / 'promptqueue.svg').read_text(encoding='utf8')

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True)
    for size in (16, 32, 48, 128):
        page = browser.new_page(viewport={'width': size, 'height': size}, device_scale_factor=1)
        page.set_content('<style>html,body{margin:0;background:transparent}svg{display:block;width:100vw;height:100vh}</style>' + svg)
        page.screenshot(path=str(ROOT / 'icons' / f'promptqueue-{size}.png'), omit_background=True)
        page.close()
    browser.close()
