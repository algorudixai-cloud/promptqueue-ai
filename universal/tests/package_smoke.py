"""Load the exact release ZIP without permission changes and check panel layout."""
import json
import pathlib
import tempfile
import zipfile
from playwright.sync_api import sync_playwright
from archive import runtime_zip

ROOT=pathlib.Path(__file__).resolve().parents[1]
VERSION=json.loads((ROOT/'manifest.json').read_text('utf8'))['version']
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp, sync_playwright() as pw:
    target=pathlib.Path(tmp)/'extension'
    with zipfile.ZipFile(runtime_zip(ROOT,VERSION)) as z:
        z.extractall(target)
    c=pw.chromium.launch_persistent_context(str(pathlib.Path(tmp)/'profile'),channel='chromium',headless=True,
        args=[f'--disable-extensions-except={target}',f'--load-extension={target}'],viewport={'width':400,'height':900})
    worker=c.service_workers[0] if c.service_workers else c.wait_for_event('serviceworker')
    p=c.new_page()
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(worker.url.rsplit('/',1)[0]+'/panel.html')
    p.wait_for_selector('#prompts')
    p.wait_for_timeout(300)
    assert p.title()=='PromptQueue AI'
    assert p.locator('header h1').inner_text()=='PromptQueue AI'
    assert p.locator('.brand-mark').evaluate('e=>e.complete && e.naturalWidth>0')
    assert worker.evaluate('()=>chrome.runtime.getManifest().name')=='PromptQueue AI'
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    assert p.locator('#start').is_disabled()
    p.locator('#platform').select_option('gpt')
    assert p.locator('#mode').input_value()=='web'
    assert p.locator('#api').is_hidden()
    assert p.locator('#diagnostics').is_visible()
    p.locator('#platform').select_option('flow')
    permissions=worker.evaluate('()=>chrome.permissions.getAll()')
    assert not permissions.get('origins'),permissions
    assert 'debugger' in permissions['permissions'],permissions
    assert p.locator('#version').inner_text()=='v'+VERSION
    p.screenshot(path=str(ROOT/'tests/panel-400.png'),full_page=True)
    report={'version':VERSION,'exact_release_zip_loaded':True,'optional_hosts_ungranted':True,'browser_input_permission_granted':True,'width':400,'no_horizontal_overflow':True,'page_errors':errors}
    (ROOT/'tests/package-results.json').write_text(json.dumps(report,indent=2)+'\n','utf8')
    print(json.dumps(report))
    c.close()








