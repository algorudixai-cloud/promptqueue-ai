"""Installed MV3 reset recovery without cancelling a provider's generation."""
import json
import pathlib
import tempfile
import time
import zipfile
from playwright.sync_api import sync_playwright, expect
from archive import runtime_zip
from browser import CASES, PNG, markup

ROOT=pathlib.Path(__file__).resolve().parents[1]
VERSION=json.loads((ROOT/'manifest.json').read_text('utf8'))['version']

def main():
    report={'version':VERSION,'environment':'Installed Chromium runtime, intercepted provider interfaces, test-only host grants','scenarios':{}}
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp,sync_playwright() as pw:
        ext=pathlib.Path(tmp)/'runtime'
        with zipfile.ZipFile(runtime_zip(ROOT,VERSION)) as z:z.extractall(ext)
        manifest=json.loads((ext/'manifest.json').read_text('utf8'))
        manifest['host_permissions']=['https://chatgpt.com/*','https://flow.google.com/*']
        (ext/'manifest.json').write_text(json.dumps(manifest),'utf8')
        context=pw.chromium.launch_persistent_context(str(pathlib.Path(tmp)/'profile'),channel='chromium',headless=True,
            args=[f'--disable-extensions-except={ext}',f'--load-extension={ext}'])
        flow_fixture=(ROOT/'tests/flow.html').read_text('utf8').replace('},150+n*250);','},(window.lag||150)+n*250);')+'''<script>
            window.submissions=[];window.overlap=0;
            const generate=document.querySelector('#generate'),original=generate.onclick;
            generate.onclick=()=>{if(document.querySelector('#grid [role="progressbar"]'))overlap++;
                submissions.push(editor.textContent);original();};
            </script>'''
        def serve(route):
            if '/test-media/' in route.request.url:route.fulfill(content_type='image/png',body=PNG)
            elif 'flow.google.com' in route.request.url:route.fulfill(content_type='text/html',body=flow_fixture)
            else:route.fulfill(content_type='text/html',body=markup(CASES['gpt']))
        context.route('https://**/*',serve)
        worker=context.service_workers[0] if context.service_workers else context.wait_for_event('serviceworker')
        panel=context.new_page();errors=[]
        panel.on('pageerror',lambda error:errors.append(str(error)))
        panel.goto(worker.url.rsplit('/',1)[0]+'/panel.html')
        expect(panel.locator('#count')).to_have_text('0 prompts')
        panel.get_by_role('button',name='Reset',exact=True).click()
        expect(panel.locator('#notice')).to_contain_text('Reset complete')
        assert panel.evaluate("document.querySelector('main').lastElementChild.contains(document.getElementById('reset'))")
        report['scenarios']['empty_reset']={'working':True,'bottomButton':True}

        def clean_defaults(page):
            expect(page.locator('#prompts')).to_have_value('')
            expect(page.locator('#count')).to_have_text('0 prompts')
            expect(page.locator('#run')).to_be_hidden()
            expect(page.locator('#clearImport')).to_be_hidden()
            expect(page.locator('#start')).to_be_disabled()
            expect(page.locator('#file')).to_be_enabled()
            assert page.locator('#history option').count()==0
            assert page.locator('#items li').count()==0
            expect(page.locator('#exportJson')).to_be_disabled()
            expect(page.locator('#exportTxt')).to_be_disabled()
            defaults={'platform':'flow','url':'https://flow.google.com/','mode':'web','prompts':'','file':'','secret':'',
                'delay':'5','retries':'2','timeout':'600','folder':'BulkPromptQueue AI','refs':'','flowMode':'',
                'videoType':'','outputs':'','aspect':'','duration':'','flowModel':'','model':''}
            for key,value in defaults.items():expect(page.locator('#'+key)).to_have_value(value)
            for key in ['authorized','enter','downloads','consistency']:expect(page.locator('#'+key)).not_to_be_checked()
            for key in ['input','send','busy','reply','done']:expect(page.locator('#css-'+key)).to_have_value('')
            assert page.evaluate("async()=>Object.keys(await chrome.storage.local.get(null)).length")==0
            assert page.evaluate("async()=>Object.keys(await chrome.storage.session.get(null)).length")==0
        clean_defaults(panel)

        def queue():return panel.evaluate("async()=>(await chrome.storage.local.get('deskRun')).deskRun")
        def wait_queue(predicate):
            deadline=time.monotonic()+60
            while time.monotonic()<deadline:
                q=queue()
                if q and predicate(q):return q
                panel.wait_for_timeout(100)
            raise AssertionError(queue())
        def connect(platform,url):
            panel.evaluate("()=>chrome.permissions.request=async p=>chrome.permissions.contains(p)")
            panel.locator('#platform').select_option(platform)
            panel.locator('#url').fill(url);panel.locator('#url').press('Tab')
            if platform=='gpt':
                panel.locator('#mode').select_option('web');panel.locator('#authorized').check()
            panel.locator('#connect').click();expect(panel.locator('#connection')).to_contain_text('Connected')
            panel.locator('#delay').evaluate("e=>{e.value=0;e.dispatchEvent(new Event('input'))}")
            panel.locator('#timeout').evaluate("e=>{e.value=40;e.dispatchEvent(new Event('input'))}")
        def start(prompts):
            panel.locator('#prompts').fill('\n'.join(prompts));panel.locator('#start').click()

        for platform,phase in [('gpt','waiting'),('flow','waiting'),('gpt','preparing')]:
            case=platform+'_'+phase
            url=('https://flow.google.com/project/reset-' if platform=='flow' else 'https://chatgpt.com/c/reset-')+case
            provider=context.new_page();provider.goto(url);provider.evaluate('window.lag=9000')
            connect(platform,url)
            before=[case+' before reset',case+' pending before reset']
            if phase=='preparing':
                provider.locator('#prompt-textarea').fill('Manual response already running')
                provider.locator('[data-testid="send-button"]').click()
            start(before)
            old=wait_queue(lambda q:q['items'][0]['status']==phase)
            provider.wait_for_function('()=>submissions.length===1')
            old_connection=old['connection'];old_id=old['id']
            panel.evaluate("""async()=>{
                document.getElementById('delay').value='37';document.getElementById('retries').value='5';
                document.getElementById('folder').value='Custom folder';document.getElementById('downloads').checked=true;
                document.getElementById('secret').value='LOCAL_TEST_KEY';document.getElementById('css-input').value='.old-selector';
                document.getElementById('delay').dispatchEvent(new Event('input'));
                await chrome.storage.local.set({'run:older':{response:'Old result'},'run:orphaned':{response:'Old unlisted result'},
                    deskHistory:[{id:'older',created:1,platform:'gpt',count:1}]});
                await chrome.storage.session.set({'api:gpt':'LOCAL_TEST_KEY',otherKey:'old'});
            }""")
            panel.get_by_role('button',name='Reset',exact=True).click()
            expect(panel.locator('#notice')).to_contain_text('Reset complete')
            clean_defaults(panel)
            busy='#grid [role="progressbar"]' if platform=='flow' else '[data-testid="stop-button"]'
            assert provider.locator(busy).is_visible(),'Reset interrupted the provider generation'
            panel.wait_for_function("async c=>!(await chrome.tabs.sendMessage(c.tabId,{type:'FLOW_TASK_STATUS'},{documentId:c.doc})).operationId",arg=old_connection,timeout=5000)
            panel.reload();expect(panel.locator('#count')).to_have_text('0 prompts');clean_defaults(panel)
            connect(platform,url);provider.evaluate('window.lag=300')
            after=[case+' after reset',case+' next after reset']
            start(after)
            fresh=wait_queue(lambda q:q['status']=='running')
            assert fresh['id']!=old_id
            if provider.locator(busy).is_visible():
                panel.wait_for_timeout(300)
                assert provider.evaluate('submissions.length')==1
            finished=wait_queue(lambda q:q['status']=='complete')
            expected=['Manual response already running' if phase=='preparing' else before[0],*after]
            assert provider.evaluate('submissions')==expected
            assert provider.evaluate('overlap')==0
            assert [i['status'] for i in finished['items']]==['completed','completed']
            assert panel.locator('#history option[value="'+old_id+'"]').count()==0
            assert panel.evaluate("async id=>(await chrome.storage.local.get('run:'+id))['run:'+id]",old_id) is None
            panel.locator('#support').screenshot(path=str(ROOT/'tests/reset-button.png'))
            report['scenarios'][case]={'allExtensionDataCleared':True,'defaultsRestored':True,'emptyAfterReopen':True,'adapterReleased':True,
                'providerGenerationContinued':True,'reconnectCompleted':2,'pendingOldPromptSent':False,'overlap':0}
            print(case,'PASS',flush=True)
            provider.close()

        # Reset while a TXT import is still reading. A second open panel must reset too.
        panel.get_by_role('button',name='Reset',exact=True).click()
        expect(panel.locator('#count')).to_have_text('0 prompts')
        panel.evaluate("""()=>{
            const original=File.prototype.text;
            File.prototype.text=async function(){window.importStarted=true;await new Promise(r=>setTimeout(r,1200));
                const value=await original.call(this);window.importFinished=true;return value;};
        }""")
        other=context.new_page();other.goto(worker.url.rsplit('/',1)[0]+'/panel.html')
        expect(other.locator('#count')).to_have_text('0 prompts')
        other.locator('#prompts').fill('Data visible in another panel')
        values='\n'.join('Imported prompt '+str(n) for n in range(1,27))
        panel.locator('#file').set_input_files({'name':'26-prompts.txt','mimeType':'text/plain','buffer':values.encode()})
        panel.wait_for_function('()=>window.importStarted===true')
        panel.get_by_role('button',name='Reset',exact=True).click()
        expect(panel.locator('#notice')).to_contain_text('Reset complete')
        panel.wait_for_function('()=>window.importFinished===true')
        clean_defaults(panel);clean_defaults(other)
        report['scenarios']['pending_file_and_other_panel']={'lateImportIgnored':True,'otherPanelCleared':True,'allExtensionDataCleared':True}
        other.close()

        # A permission response from an older Connect click must not reconnect after Reset.
        panel.locator('#platform').select_option('gpt');panel.locator('#authorized').check()
        panel.evaluate("""()=>{
            window.connectSends=0;const original=chrome.runtime.sendMessage.bind(chrome.runtime);
            chrome.runtime.sendMessage=m=>{if(m.type==='DESK_CONNECT')window.connectSends++;return original(m);};
            chrome.permissions.request=()=>new Promise(resolve=>{window.resolveOldGrant=resolve;});
        }""")
        panel.locator('#connect').click();panel.wait_for_function('()=>!!window.resolveOldGrant')
        panel.get_by_role('button',name='Reset',exact=True).click()
        expect(panel.locator('#notice')).to_contain_text('Reset complete')
        panel.evaluate('window.resolveOldGrant(true)');panel.wait_for_timeout(100)
        assert panel.evaluate('window.connectSends')==0
        clean_defaults(panel)
        panel.locator('section').filter(has=panel.locator('#prompts')).screenshot(path=str(ROOT/'tests/reset-empty-prompts.png'))
        panel.locator('#support').screenshot(path=str(ROOT/'tests/reset-button.png'))
        report['scenarios']['late_connection']={'oldConnectIgnored':True,'allExtensionDataCleared':True}
        assert not errors,errors
        report['page_errors']=errors
        context.close()
    (ROOT/'tests/reset-results.json').write_text(json.dumps(report,indent=2)+'\n','utf8')
    print(json.dumps(report,indent=2))

if __name__=='__main__':main()
