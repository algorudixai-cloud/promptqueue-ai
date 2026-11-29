"""Installed-extension checks for visible, editable and persistent prompt imports."""
import json
import pathlib
import tempfile
import zipfile
from playwright.sync_api import sync_playwright, expect
from archive import runtime_zip

ROOT=pathlib.Path(__file__).resolve().parents[1]
VERSION=json.loads((ROOT/'manifest.json').read_text('utf8'))['version']

def csv_view(values):
    return '\n'.join('"'+value.replace('"','""')+'"' for value in values)

def main():
    report={'version':VERSION,'environment':'Exact runtime ZIP, isolated Chromium, real extension storage, no provider requests','checks':[]}
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp,sync_playwright() as pw:
        ext=pathlib.Path(tmp)/'runtime'
        with zipfile.ZipFile(runtime_zip(ROOT,VERSION)) as z:z.extractall(ext)
        context=pw.chromium.launch_persistent_context(str(pathlib.Path(tmp)/'profile'),channel='chromium',headless=True,
            args=[f'--disable-extensions-except={ext}',f'--load-extension={ext}'],viewport={'width':440,'height':900})
        worker=context.service_workers[0] if context.service_workers else context.wait_for_event('serviceworker')
        panel=context.new_page();errors=[]
        panel.on('pageerror',lambda error:errors.append(str(error)))
        panel.goto(worker.url.rsplit('/',1)[0]+'/panel.html')
        expect(panel.locator('#count')).to_have_text('0 prompts')
        editor=panel.locator('#prompts')

        def upload(name,text):
            panel.locator('#file').set_input_files({'name':name,'mimeType':'text/csv' if name.endswith('.csv') else 'text/plain','buffer':text.encode('utf8')})

        def saved(value):
            panel.wait_for_function("async value=>(await chrome.storage.local.get('deskDraft')).deskDraft?.prompts===value",arg=value)
            return panel.evaluate("async()=>(await chrome.storage.local.get('deskDraft')).deskDraft")

        values=[f'Documentary prompt {n}: paper collage' for n in range(1,27)]
        values[1]='A sign reading "Hello, 世界"'
        upload('26-prompts.txt','\ufeff'+ '\r\n\r\n'.join(values)+'\r\n')
        expect(editor).to_have_value('\n'.join(values))
        expect(panel.locator('#count')).to_have_text('26 prompts')
        expect(panel.locator('#promptLabel')).to_have_text('One prompt per line')
        data=saved('\n'.join(values))
        assert data['promptFormat']=='lines' and 'imported' not in data
        panel.locator('section').filter(has=editor).screenshot(path=str(ROOT/'tests/imported-prompts.png'))
        report['checks'].append('26 TXT prompts immediately visible; BOM/CRLF/blank lines handled')

        upload('more.csv','prompt\n"A comma, and ""quotes"""\n"A second imported prompt"')
        values+=['A comma, and "quotes"','A second imported prompt']
        expect(editor).to_have_value('\n'.join(values))
        expect(panel.locator('#count')).to_have_text('28 prompts')
        values[0]='Edited first prompt';values.pop(2)
        editor.fill('\n'.join(values))
        expect(panel.locator('#count')).to_have_text('27 prompts')
        saved('\n'.join(values));panel.reload()
        expect(editor).to_have_value('\n'.join(values))
        expect(panel.locator('#count')).to_have_text('27 prompts')
        report['checks'].append('Repeated imports append once; edits/removals and visible order persist after panel reload')

        panel.get_by_role('button',name='Clear prompts',exact=True).click()
        expect(editor).to_have_value('');expect(panel.locator('#count')).to_have_text('0 prompts')
        saved('');panel.reload()
        expect(panel.locator('#count')).to_have_text('0 prompts')
        report['checks'].append('Clear prompts removes the displayed draft and persists')

        values=['prompt','A multiline prompt,\n\nwith an empty paragraph','A quote "yes" and 中文']
        upload('multiline.csv','id,prompt\n'+ '\n'.join(str(n)+','+csv_view([value]) for n,value in enumerate(values,1)))
        expect(editor).to_have_value(csv_view(values))
        expect(panel.locator('#count')).to_have_text('3 prompts')
        expect(panel.locator('#promptLabel')).to_have_text('One prompt per CSV row')
        assert saved(csv_view(values))['promptFormat']=='csv'
        values[1]='An edited multiline prompt,\n\nwith an empty paragraph'
        editor.fill(csv_view(values));saved(csv_view(values));panel.reload()
        expect(editor).to_have_value(csv_view(values));expect(panel.locator('#count')).to_have_text('3 prompts')
        upload('append.txt','Appended prompt\nAnother appended prompt')
        values+=['Appended prompt','Another appended prompt']
        expect(editor).to_have_value(csv_view(values));expect(panel.locator('#count')).to_have_text('5 prompts')
        saved(csv_view(values))
        report['checks'].append('Multiline CSV, blank paragraphs, literal prompt row, quotes and Unicode remain separate editable entries')

        editor.fill('"An unfinished row')
        expect(editor).to_have_attribute('aria-invalid','true')
        expect(panel.locator('#promptHint')).to_contain_text('unclosed quoted field')
        expect(panel.locator('#start')).to_be_disabled()
        editor.fill(csv_view(values))
        expect(editor).to_have_attribute('aria-invalid','false')
        expect(panel.locator('#count')).to_have_text('5 prompts')
        for name,raw,error in [('bad.csv','"Unfinished','unclosed quoted field'),('empty.txt','\n','no prompts'),
                               ('too-many.txt','\n'.join('Extra '+str(n) for n in range(2001)),'2,000 prompts')]:
            upload(name,raw)
            expect(panel.locator('#notice')).to_contain_text(error)
            expect(editor).to_have_value(csv_view(values))
            expect(panel.locator('#count')).to_have_text('5 prompts')
            expect(panel.locator('#file')).to_be_enabled()
        report['checks'].append('Invalid CSV edits are visible; failed/empty/oversized-count imports preserve the current draft')

        legacy=[f'Legacy prompt {n}' for n in range(1,27)]
        panel.evaluate("async imported=>chrome.storage.local.set({deskDraft:{platform:'flow',url:'https://flow.google.com/',prompts:'Existing typed prompt',imported}})",legacy)
        panel.reload();expected='\n'.join(legacy+['Existing typed prompt'])
        expect(editor).to_have_value(expected);expect(panel.locator('#count')).to_have_text('27 prompts')
        assert 'imported' not in saved(expected)
        panel.reload();expect(editor).to_have_value(expected);expect(panel.locator('#count')).to_have_text('27 prompts')
        report['checks'].append('Older hidden imports migrate once into the visible editor in the original queue order')

        panel.evaluate("async imported=>chrome.storage.local.set({deskDraft:{platform:'flow',url:'https://flow.google.com/',prompts:'Typed prompt',imported}})",['prompt','Legacy multiline\nsecond line'])
        panel.reload();expected=csv_view(['prompt','Legacy multiline\nsecond line','Typed prompt'])
        expect(editor).to_have_value(expected);expect(panel.locator('#count')).to_have_text('3 prompts')
        assert saved(expected)['promptFormat']=='csv'
        report['checks'].append('Legacy multiline imports migrate without splitting or losing a prompt named prompt')
        assert panel.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        report['page_errors']=errors
        context.close()
    (ROOT/'tests/import-results.json').write_text(json.dumps(report,indent=2)+'\n','utf8')
    print(json.dumps(report,indent=2))

if __name__=='__main__':main()
