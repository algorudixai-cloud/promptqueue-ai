"""Installed MV3 regression for Flow's automatic Generate arrow."""
import json
import pathlib
import sys
import tempfile
import time
import zipfile
from playwright.sync_api import sync_playwright, expect
from archive import runtime_zip
from browser import PNG

ROOT=pathlib.Path(__file__).resolve().parents[1]
PROMPTS=['A documentary calendar collage','A documentary airport collage','A documentary portrait collage']
EXTRA=r'''<script>
window.sparkleClicks=0;window.nativeSends=0;window.sentPrompts=[];window.overlap=0;window.running=false;window.committed='';
window.trustedClicks=0;window.rejectedClicks=0;window.trustedPointerDown=false;
const generate=document.querySelector('#generate'),original=generate.onclick;
generate.addEventListener('pointerdown',event=>{trustedPointerDown=event.isTrusted && event.button===0;});
const sparkle=document.createElement('button');sparkle.className='other-prompt-action';
sparkle.innerHTML='<mat-icon>auto_awesome</mat-icon>';sparkle.onclick=()=>sparkleClicks++;generate.before(sparkle);
editor.addEventListener('input',()=>{
 if(window.commitOnBlur)generate.disabled=true;
 if(window.enableLater){generate.disabled=true;setTimeout(()=>generate.disabled=false,800);}
});
function commitEditor(){
 committed=editor.textContent;if(window.commitOnBlur)generate.disabled=false;
 if(window.rebuildEditor){
  const replacement=editor.cloneNode(true);editor.replaceWith(replacement);editor=replacement;
  editor.addEventListener('input',()=>generate.disabled=window.commitOnBlur||!editor.textContent.trim());
  editor.addEventListener('blur',commitEditor);
 }
}
editor.addEventListener('blur',commitEditor);
generate.onclick=event=>{
 if(window.requireTrustedInput && (!event.isTrusted || !trustedPointerDown)){rejectedClicks++;return;}
 if(event.isTrusted)trustedClicks++;
 trustedPointerDown=false;
 nativeSends++;
 if(window.ignoreSend)return;
 if(window.commitOnBlur && committed!==editor.textContent)return;
 const start=()=>{
  if(running)overlap++;running=true;sentPrompts.push(editor.textContent);
  original();setTimeout(()=>running=false,800);
 };
 if(window.delayAcceptance)setTimeout(start,1200);else start();
};
</script>'''

def main():
    old='--verify-old' in sys.argv
    old_input='--verify-untrusted' in sys.argv
    version='3.0.5' if old else '3.0.6' if old_input else json.loads((ROOT/'manifest.json').read_text('utf8'))['version']
    report={'version':version,'environment':'Installed Chromium runtime with intercepted Flow UI and pregranted test-origin access','scenarios':{}}
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp,sync_playwright() as pw:
        ext=pathlib.Path(tmp)/'runtime'
        with zipfile.ZipFile(runtime_zip(ROOT,version)) as z:z.extractall(ext)
        manifest=json.loads((ext/'manifest.json').read_text('utf8'))
        manifest['host_permissions']=['https://flow.google.com/*']
        (ext/'manifest.json').write_text(json.dumps(manifest),'utf8')
        context=pw.chromium.launch_persistent_context(str(pathlib.Path(tmp)/'profile'),channel='chromium',headless=True,
            args=[f'--disable-extensions-except={ext}',f'--load-extension={ext}'])
        fixture=(ROOT/'tests/flow.html').read_text('utf8').replace('const editor=document.querySelector','let editor=document.querySelector')+EXTRA
        def serve(route):
            if '/test-media/' in route.request.url:route.fulfill(content_type='image/png',body=PNG)
            else:route.fulfill(content_type='text/html',body=fixture)
        context.route('https://flow.google.com/**',serve)
        worker=context.service_workers[0] if context.service_workers else context.wait_for_event('serviceworker')
        flow=context.new_page()
        panel=context.new_page();panel.goto(worker.url.rsplit('/',1)[0]+'/panel.html')
        panel.evaluate("()=>chrome.permissions.request=async p=>chrome.permissions.contains(p)")
        def queue():return panel.evaluate("async()=>(await chrome.storage.local.get('deskRun')).deskRun")
        def wait_state(predicate):
            deadline=time.monotonic()+45
            while time.monotonic()<deadline:
                q=queue()
                if q and predicate(q):return q
                panel.wait_for_timeout(100)
            raise AssertionError(queue())
        scenarios=['arrow_before_sparkle'] if old else ['trusted_pointer_required'] if old_input else [
            'trusted_pointer_required','arrow_before_sparkle','commit_on_blur','rerendered_editor','svg_arrow','disabled_arrow','delayed_acceptance','saved_draft_retry','no_acceptance']
        recovery_only='--recovery-only' in sys.argv
        if recovery_only:scenarios=['saved_draft_retry']
        for scenario in scenarios:
            url='https://flow.google.com/project/send-'+scenario
            flow.goto(url)
            flow.evaluate("""scenario=>{
                commitOnBlur=['commit_on_blur','rerendered_editor'].includes(scenario);rebuildEditor=scenario==='rerendered_editor';enableLater=scenario==='disabled_arrow';
                delayAcceptance=scenario==='delayed_acceptance';ignoreSend=scenario==='no_acceptance';
                requireTrustedInput=scenario==='trusted_pointer_required';
                if(scenario==='svg_arrow')generate.innerHTML='<svg data-icon="arrow-forward" width="20" height="20"><path d="M0 10h20"/></svg>';
            }""",scenario)
            panel.locator('#platform').select_option('flow');panel.locator('#url').fill(url);panel.locator('#url').press('Tab')
            panel.locator('#connect').click()
            expect(panel.locator('#connection')).to_contain_text('Connected')
            panel.locator('#delay').evaluate("e=>{e.value=0;e.dispatchEvent(new Event('input'))}")
            panel.locator('#timeout').evaluate("e=>{e.value=10;e.dispatchEvent(new Event('input'))}")
            panel.locator('#prompts').fill('\n'.join(PROMPTS))
            if scenario=='saved_draft_retry':
                flow.locator('[contenteditable]').fill(PROMPTS[0])
                panel.evaluate("""async prompts=>{
                    const connection=(await chrome.storage.local.get('deskConnection')).deskConnection;
                    await chrome.storage.local.set({deskRun:{id:crypto.randomUUID(),created:Date.now(),status:'paused',connection,
                        options:{delay:0,maxRetries:2,timeoutMs:10000,autoDownload:false},events:[],nextAt:0,
                        items:prompts.map((text,n)=>({ordinal:n+1,text,status:n?'pending':'review',attempts:n?0:1,
                            refs:[],outputs:[],downloads:[],error:n?null:'Inspect the unsent Flow draft before retrying.'}))}});
                }""",PROMPTS)
                panel.once('dialog',lambda dialog:dialog.accept())
                panel.get_by_role('button',name='Retry',exact=True).click()
                panel.get_by_role('button',name='Resume',exact=True).click()
                wait_state(lambda q:q['status']=='running')
            else:
                panel.locator('#start').click()
            if old:
                q=wait_state(lambda q:q['items'][0]['status']=='waiting')
                assert flow.evaluate('sparkleClicks')==1
                assert flow.evaluate('nativeSends')==0
                assert flow.locator('[contenteditable]').inner_text()==PROMPTS[0]
                assert flow.locator('#generate').is_enabled()
                report['scenarios'][scenario]={'reproducedWrongControl':True,'promptInserted':True,'nativeSendCount':0,'sparkleClicks':1}
                print('3.0.5 reproduces prompt-filled waiting with no Generate click',flush=True)
                continue
            if old_input:
                q=wait_state(lambda q:q['status']=='paused')
                assert q['items'][0]['status']=='review',q
                assert 'did not confirm' in q['items'][0]['error'],q
                assert flow.evaluate('rejectedClicks')==1
                assert flow.evaluate('nativeSends')==0
                assert flow.locator('[contenteditable]').inner_text()==PROMPTS[0]
                assert flow.locator('#generate').is_enabled()
                assert q['items'][1]['status']=='pending'
                # A real browser click succeeds on the same filled draft and same fixture.
                flow.locator('#generate').click()
                flow.wait_for_function('clicks===1')
                assert flow.evaluate('trustedClicks')==1
                report['scenarios'][scenario]={'reproducedUnconfirmedGenerate':True,'rejectedScriptClicks':1,
                    'sendsBeforeManualClick':0,'manualBrowserClickWorked':True,'nextPrompt':'pending'}
                print('3.0.6 reproduces unconfirmed Generate on trusted-input fixture; browser click works',flush=True)
                continue
            if scenario=='delayed_acceptance':
                flow.wait_for_function('nativeSends===1')
                assert queue()['items'][0]['status']=='submitting'
                assert flow.evaluate('clicks')==0
            q=wait_state(lambda q:q['status'] in ('complete','paused'))
            assert flow.evaluate('sparkleClicks')==0
            if scenario=='no_acceptance':
                assert q['status']=='paused' and q['items'][0]['status']=='review',q
                assert 'did not confirm' in q['items'][0]['error'],q
                assert q['items'][1]['status']=='pending'
                assert flow.evaluate('nativeSends')==1
                report['scenarios'][scenario]={'nativeSends':1,'accepted':False,'nextPrompt':'pending','queueStatus':'paused'}
            else:
                assert q['status']=='complete',q
                assert flow.evaluate('nativeSends')==3
                assert flow.evaluate('sentPrompts')==PROMPTS
                assert flow.evaluate('overlap')==0
                assert flow.evaluate('trustedClicks')==3
                assert flow.evaluate('rejectedClicks')==0
                assert all(i['status']=='completed' and len(i['outputs'])==1 for i in q['items']),q
                assert all(i['browserInput']['state']=='released' for i in q['items']),q
                report['scenarios'][scenario]={'nativeSends':3,'trustedClicks':3,'sparkleClicks':0,'completed':3,'overlap':0}
            with panel.expect_download() as download:panel.locator('#diagnostics').click()
            raw=pathlib.Path(download.value.path()).read_text('utf8');diagnostic=json.loads(raw)
            assert diagnostic['platform']=='flow'
            assert diagnostic['page']['lastSubmission']['clicks']==1
            assert diagnostic['page']['lastSubmission']['method']=='browser-input'
            assert diagnostic['page']['lastSubmission']['accepted']==(scenario!='no_acceptance')
            assert PROMPTS[0] not in raw and '/project/send-' not in raw
            report['scenarios'][scenario]['diagnosticsVerified']=True
            print(scenario,'PASS',flush=True)
            if scenario=='no_acceptance':
                panel.get_by_role('button',name='Skip',exact=True).first.click()
                panel.get_by_role('button',name='Stop',exact=True).click()
        context.close()
    filename='flow-send-reproduction.json' if old else 'flow-input-reproduction.json' if old_input else 'flow-recovery-results.json' if recovery_only else 'flow-send-results.json'
    (ROOT/'tests'/filename).write_text(json.dumps(report,indent=2)+'\n','utf8')
    print(json.dumps(report,indent=2))

if __name__=='__main__':main()

