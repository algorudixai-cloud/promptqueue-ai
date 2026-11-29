"""Load the runtime ZIP in Chromium. Intercept provider traffic with local UI fixtures."""
import json, pathlib, tempfile, zipfile, struct, zlib, sys, time
from playwright.sync_api import sync_playwright, expect
from archive import runtime_zip

ROOT=pathlib.Path(__file__).resolve().parents[1]
VERSION=json.loads((ROOT/'manifest.json').read_text('utf8'))['version']
PACKAGE=runtime_zip(ROOT,VERSION)
def chunk(t,b):return struct.pack('!I',len(b))+t+b+struct.pack('!I',zlib.crc32(t+b)&0xffffffff)
PNG=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!2I5B',256,256,8,2,0,0,0))+chunk(b'IDAT',zlib.compress((b'\0'+b'\x90\x60\xd0'*256)*256))+chunk(b'IEND',b'')
# Each mapping describes a different provider's composer, Send, Stop and assistant-turn markup.
CASES={
 'gpt':('https://chatgpt.com/c/test','<div id="prompt-textarea" contenteditable="true"></div>','data-testid="send-button"','data-testid="stop-button"','div','data-message-author-role="assistant"'),
 'claude':('https://claude.ai/chat/test','<div class="ProseMirror" contenteditable="true"></div>','aria-label="Send message"','aria-label="Stop response"','div','data-is-streaming="false"'),
 'gemini':('https://gemini.google.com/app/test','<rich-textarea><div contenteditable="true"></div></rich-textarea>','class="send-button"','class="stop-button"','model-response',''),
 'grok':('https://grok.com/c/test','<textarea aria-label="Ask Grok"></textarea>','aria-label="Submit"','aria-label="Stop generating"','div','class="response-content-markdown"'),
 'deepseek':('https://chat.deepseek.com/a/chat/s/test','<textarea id="chat-input"></textarea>','role="button" aria-label="Send"','role="button" aria-label="Stop"','div','class="ds-markdown"'),
 'perplexity':('https://www.perplexity.ai/search/test','<div id="ask-input" contenteditable="true"></div>','aria-label="Submit"','aria-label="Stop"','div','data-testid="answer-content"'),
 'custom':('https://chat.prompt-desk.test/room','<textarea id="custom-editor"></textarea>','id="custom-send"','id="custom-busy"','section','class="custom-reply"')}
def markup(case):
    url,editor,send,busy,tag,attr=case
    return f'''<!doctype html><meta charset=utf-8><style>textarea,[contenteditable],button,model-response,section{{display:block;min-height:26px;width:180px}}</style>
    <main><{tag} {attr}>Older reply</{tag}></main>{editor}<button {send}>Submit</button>
    <template id=busy><button {busy}>Stop</button></template><template id=answer><{tag} {attr}></{tag}></template>
    <script>
    const field=document.querySelector('textarea,[contenteditable]'),send=document.querySelector('button');window.submissions=[];window.overlap=0;
    function generate(){{if(window.running)overlap++;window.running=true;
      const value=field.value??field.innerText;submissions.push(value);if(field.tagName==='TEXTAREA')field.value='';else field.innerText='';
      const indicator=busy.content.cloneNode(true).firstElementChild;document.body.append(indicator);
      const reply=answer.content.cloneNode(true).firstElementChild;document.querySelector('main').append(reply);reply.textContent='Working';
      setTimeout(()=>{{reply.textContent='Complete: '+value;indicator.remove();window.running=false;}},window.lag||500);
    }} send.onclick=generate;field.onkeydown=e=>{{if(e.key==='Enter'&&!e.shiftKey){{e.preventDefault();generate();}}}};
    </script>'''
def main():
    report={}
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp, sync_playwright() as pw:
        root=pathlib.Path(tmp);ext=root/'runtime'
        with zipfile.ZipFile(PACKAGE) as z:z.extractall(ext)
        manifest=json.loads((ext/'manifest.json').read_text('utf8'))
        manifest['host_permissions']=['https://*/*']
        (ext/'manifest.json').write_text(json.dumps(manifest),'utf8')
        # Grant optional hosts through the browser's test installation prompt.
        context=pw.chromium.launch_persistent_context(str(root/'profile'),channel='chromium',headless=True,
            args=[f'--disable-extensions-except={ext}',f'--load-extension={ext}','--apps-gallery-install-auto-confirm-for-tests=accept'])
        worker=context.service_workers[0] if context.service_workers else context.wait_for_event('serviceworker')
        paths={case[0]:markup(case) for case in CASES.values()}
        flowurl='https://flow.google.com/project/fixture'
        paths[flowurl]=(ROOT/'tests/flow.html').read_text('utf8')
        def serve(route):
            if route.request.url in paths:route.fulfill(content_type='text/html',body=paths[route.request.url])
            elif '/test-media/' in route.request.url:route.fulfill(content_type='image/png',body=PNG)
            else:route.abort()
        context.route('https://**/*',serve)
        panelurl=worker.url.rsplit('/',1)[0]+'/panel.html'
        panel=context.new_page();errors=[];panel.on('pageerror',lambda e:errors.append(str(e)))
        panel.goto(panelurl)
        panel.evaluate("()=>chrome.permissions.request=async p=>chrome.permissions.contains(p)")
        def configure(key,url):
            panel.locator('#platform').select_option(key)
            panel.locator('#url').fill(url);panel.locator('#url').press('Tab')
            if key in ('gpt','claude'):panel.locator('#mode').select_option('web')
            if key!='flow':panel.locator('#authorized').check()
            if key=='custom':
                panel.locator('#selectors').evaluate("e=>e.open=true")
                for name,selector in [('input','#custom-editor'),('send','#custom-send'),('busy','#custom-busy'),('reply','.custom-reply')]:
                    panel.locator('#css-'+name).fill(selector)
            panel.locator('#connect').click()
            try:expect(panel.locator('#connection')).to_contain_text('Connected ·',timeout=15000)
            except Exception:
                print('Connection UI:',panel.locator('#connection').inner_text(),panel.locator('#notice').text_content(),panel.evaluate('()=>({connection,fields:getFields(),connected:connected(),css:css()})'),errors,flush=True);raise
        def queue():return panel.evaluate("async()=>(await chrome.storage.local.get('deskRun')).deskRun")
        def wait_status(status):
            deadline=time.monotonic()+45
            while time.monotonic()<deadline:
                if (queue() or {}).get('status')==status:return
                panel.wait_for_timeout(100)
            raise AssertionError(queue())
        def start(text):
            previous=(queue() or {}).get('id')
            panel.locator('#prompts').fill(text);panel.locator('#start').click()
            deadline=time.monotonic()+15
            while time.monotonic()<deadline:
                current=queue()
                if current and current.get('id')!=previous:return
                panel.wait_for_timeout(100)
            raise AssertionError('New queue did not start: '+str(queue()))
        panel.locator('#delay').evaluate("e=>{e.value=0;e.dispatchEvent(new Event('input'));}")
        for key,case in CASES.items():
            url=case[0];p=context.new_page();p.goto(url);configure(key,url)
            start('First '+key+'\nSecond '+key)
            wait_status('complete');q=queue()
            assert [i.get('response') for i in q['items']]==['Complete: First '+key,'Complete: Second '+key],q
            assert p.evaluate('submissions')==['First '+key,'Second '+key] and not p.evaluate('overlap')
            report[key]='2 sequential replies, exactly 2 sends';print(key,'OK',flush=True)
            if key!='custom':p.close()
        # User draft is preserved. Retry and skip use the real panel controls.
        p.locator('textarea').fill('private unfinished draft')
        start('Skip me\nRetry me');wait_status('paused');assert not queue()['items'][0]['response'] if 'response' in queue()['items'][0] else True
        assert p.locator('textarea').input_value()=='private unfinished draft'
        panel.get_by_role('button',name='Skip',exact=True).first.click();p.locator('textarea').fill('')
        panel.get_by_role('button',name='Resume',exact=True).click();wait_status('complete')
        assert p.evaluate('submissions.slice(-1)[0]')=='Retry me'
        report['draft_and_skip']='passed'
        print('draft and skip OK',flush=True)
        p.evaluate("window.lag=3500")
        start('Wait one\nWait two')
        p.wait_for_function("submissions.at(-1)==='Wait one'")
        panel.get_by_role('button',name='Pause',exact=True).click()
        panel.close()
        deadline=time.monotonic()+20
        while time.monotonic()<deadline:
            state=worker.evaluate("async()=>(await chrome.storage.local.get('deskRun')).deskRun")
            if state['items'][0]['status']=='completed':break
            time.sleep(.1)
        panel=context.new_page();panel.goto(panelurl);panel.evaluate("()=>chrome.permissions.request=async p=>chrome.permissions.contains(p)");q=queue()
        assert q['status']=='paused' and q['items'][0]['status']=='completed' and q['items'][1]['status']=='pending'
        panel.get_by_role('button',name='Resume',exact=True).click();wait_status('complete')
        report['pause_close_resume']='passed'
        print('pause and resume OK',flush=True)
        # Exactly one send when the document disappears after submission.
        start('Ambiguous delivery');p.wait_for_function("submissions.at(-1)==='Ambiguous delivery'")
        p.reload();worker.evaluate("()=>lock(reconcile)");wait_status('paused')
        assert queue()['items'][0]['status']=='review' and p.evaluate('submissions.length')==0
        panel.get_by_role('button',name='Skip',exact=True).click()
        panel.get_by_role('button',name='Stop',exact=True).click();report['reload_no_replay']='passed'
        print('reload safety OK',flush=True)
        panel.locator('#prompts').fill('')
        panel.locator('#file').set_input_files({'name':'prompts.csv','mimeType':'text/csv','buffer':b'id,prompt\n1,"Line one,\nline two"\n2,"Another ""line"""'})
        expect(panel.locator('#count')).to_have_text('2 prompts')
        assert panel.locator('#prompts').input_value()=='"Line one,\nline two"\n"Another ""line"""'
        panel.locator('#connect').click();expect(panel.locator('#start')).to_be_enabled()
        panel.locator('#start').click();wait_status('complete')
        assert p.evaluate('submissions')==['Line one,\nline two','Another "line"']
        with panel.expect_download() as d:panel.locator('#exportJson').click()
        assert json.loads(pathlib.Path(d.value.path()).read_text('utf8'))['items'][1]['response']=='Complete: Another "line"'
        with panel.expect_download() as d:panel.locator('#exportTxt').click()
        assert 'Line one,' in pathlib.Path(d.value.path()).read_text('utf8')
        report['csv_and_exports']='visible multiline CSV prompts, exactly one send per row and exports passed'
        print('CSV and exports OK',flush=True)
        panel.locator('#clearImport').click()
        p.close();flow=context.new_page();flow.goto(flowurl);configure('flow',flowurl)
        panel.locator('details').filter(has=panel.locator('#downloads')).evaluate("e=>e.open=true")
        panel.locator('#downloads').check()
        start('First Flow image\nSecond Flow image');wait_status('complete')
        assert flow.evaluate('clicks')==2 and all(i['outputs'] for i in queue()['items'])
        deadline=time.monotonic()+15
        while time.monotonic()<deadline:
            if all(i['downloads'] and i['downloads'][0]['state']=='complete' for i in queue()['items']):break
            panel.wait_for_timeout(100)
        assert all(i['downloads'][0]['state']=='complete' for i in queue()['items']),queue()
        report['flow_downloads']='2 actual Chrome Downloads completed'
        panel.screenshot(path=str(ROOT/'tests/panel.png'),full_page=True)
        report['flow']='2 generations, exactly 2 clicks'
        assert not errors,errors
        report['environment']='Isolated Chromium '+context.browser.version+'; provider traffic intercepted; runtime ZIP with test-only pregranted host access because headless Chrome cannot answer runtime permission dialogs'
        context.close()
    (ROOT/'tests/browser-results.json').write_text(json.dumps(report,indent=2)+'\n','utf8')
    print(json.dumps(report,indent=2))
if __name__=='__main__':main()








