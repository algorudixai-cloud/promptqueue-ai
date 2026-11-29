"""Reproduce the reported encoded temporary ChatGPT route in an installed MV3 runtime."""
import json
import pathlib
import sys
import tempfile
import time
import zipfile
from playwright.sync_api import sync_playwright, expect
from archive import runtime_zip
from browser import PNG

ROOT = pathlib.Path(__file__).resolve().parents[1]
TEMP_ID = 'local-chatgpt%3A00000000-1111-4222-8333-444444444444'
HTML = r'''<!doctype html><meta charset="utf-8">
<style>main,section,[contenteditable],button{display:block;min-height:25px}img{width:256px;height:256px}</style>
<main></main><div id="prompt-textarea" contenteditable="true"></div>
<button data-testid="send-button">Send</button><button data-testid="composer-speech-button">Voice</button>
<script>
window.submissions=[];window.finished=[];window.overlap=0;window.running=false;
const editor=document.querySelector('#prompt-textarea');
document.querySelector('[data-testid="send-button"]').onclick=()=>{
  if(running)overlap++;running=true;
  const text=editor.innerText;submissions.push(text);editor.innerText='';
  const n=submissions.length;
  const user=document.createElement('section');user.dataset.testid='conversation-turn-'+(n*2-1);user.dataset.turn='user';
  const message=document.createElement('div');message.dataset.messageAuthorRole='user';message.dataset.messageId='user-message-'+n;message.textContent=text;
  user.append(message);document.querySelector('main').append(user);
  const answer=document.createElement('section');answer.dataset.testid='conversation-turn-'+(n*2);
  answer.innerHTML='<div role="progressbar">Creating image</div>';document.querySelector('main').append(answer);
  const stop=document.createElement('button');stop.dataset.testid='stop-button';stop.textContent='Stop';document.body.append(stop);
  if(n===1)history.replaceState({},'',window.temporaryRoute);
  if(n===1 && window.persistDuring)setTimeout(()=>{
    // React can remount the user turn while retaining its message ID.
    if(window.remountUser)user.replaceWith(user.cloneNode(true));
    history.replaceState({},'', '/c/saved-conversation');
  },200);
  setTimeout(()=>{
    answer.querySelector('[role="progressbar"]').remove();
    const preview=document.createElement('button');preview.setAttribute('aria-label','Edit image');
    const image=document.createElement('img');image.alt='Generated image';image.src='/media/'+n+'.png';
    preview.append(image);answer.append(preview);
    const good=document.createElement('button');good.dataset.testid='good-response-turn-action-button';good.textContent='Good response';answer.append(good);
    stop.remove();running=false;finished.push(text);
  },450);
};
</script>'''

def main():
    verify_old = '--verify-old' in sys.argv
    version = '3.0.3' if verify_old else json.loads((ROOT/'manifest.json').read_text('utf8'))['version']
    report = {'version':version,'environment':'Installed Chromium runtime with intercepted ChatGPT UI and pregranted test-origin access','scenarios':{}}
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp, sync_playwright() as pw:
        ext = pathlib.Path(tmp)/'runtime'
        with zipfile.ZipFile(runtime_zip(ROOT,version)) as z:
            z.extractall(ext)
        manifest = json.loads((ext/'manifest.json').read_text('utf8'))
        manifest['host_permissions'] = ['https://chatgpt.com/*']
        (ext/'manifest.json').write_text(json.dumps(manifest),'utf8')
        context = pw.chromium.launch_persistent_context(str(pathlib.Path(tmp)/'profile'),channel='chromium',headless=True,
            args=[f'--disable-extensions-except={ext}',f'--load-extension={ext}'])
        def serve(route):
            if '/media/' in route.request.url:
                route.fulfill(content_type='image/png',body=PNG)
            else:
                route.fulfill(content_type='text/html',body=HTML)
        context.route('https://chatgpt.com/**',serve)
        worker = context.service_workers[0] if context.service_workers else context.wait_for_event('serviceworker')
        panel = context.new_page()
        panel.goto(worker.url.rsplit('/',1)[0]+'/panel.html')
        panel.evaluate("()=>chrome.permissions.request=async p=>chrome.permissions.contains(p)")
        chat = context.new_page()
        def queue():
            return panel.evaluate("async()=>(await chrome.storage.local.get('deskRun')).deskRun")
        def wait_state(predicate):
            deadline = time.monotonic()+45
            while time.monotonic()<deadline:
                q = queue()
                if q and predicate(q):
                    return q
                panel.wait_for_timeout(100)
            raise AssertionError(queue())
        def setup(name):
            chat.goto('https://chatgpt.com/')
            route = '/c/'+TEMP_ID
            if name=='raw_colon':
                route = route.replace('%3A',':')
            chat.evaluate("""o=>{
                window.temporaryRoute=o.route;window.persistDuring=o.persist;window.remountUser=o.remount;
            }""",{'route':route,'persist':name in ('persist_during_generation','remounted_message'),'remount':name=='remounted_message'})
            panel.locator('#platform').select_option('gpt')
            panel.locator('#mode').select_option('web')
            panel.locator('#authorized').check()
            panel.locator('#connect').click()
            expect(panel.locator('#connection')).to_contain_text('Connected')
            panel.locator('#delay').evaluate("e=>{e.value=0;e.dispatchEvent(new Event('input'))}")
            if name=='persist_between_prompts':
                panel.locator('#delay').evaluate("e=>{e.value=2;e.dispatchEvent(new Event('input'))}")
            if name=='different_conversation':
                panel.locator('#timeout').evaluate("e=>{e.value=10;e.dispatchEvent(new Event('input'))}")
            else:
                panel.locator('#timeout').evaluate("e=>{e.value=600;e.dispatchEvent(new Event('input'))}")
            panel.locator('#prompts').fill('First documentary image\nSecond documentary image\nThird documentary image')
            panel.locator('#start').click()
        scenarios = ['persist_during_generation'] if verify_old else [
            'persist_during_generation','stay_temporary','raw_colon','remounted_message',
            'persist_between_prompts','different_conversation']
        for name in scenarios:
            setup(name)
            if verify_old:
                q = wait_state(lambda q:q['status']=='paused')
                assert q['items'][0]['status']=='review',q
                assert 'local-chatgpt%3A' in chat.url,chat.url
                assert 'Conversation changed' in q['items'][0]['error'] or q['items'][0]['error']=='Queue paused or page changed.',q
                assert len(chat.evaluate('submissions'))==1
                report['scenarios'][name] = {'reproduced':True,'status':'review','submissions':1}
                print('3.0.3 reproduced the reported temporary-URL failure',flush=True)
                continue
            if name=='persist_between_prompts':
                wait_state(lambda q:q['items'][0]['status']=='completed')
                chat.evaluate("history.replaceState({},'', '/c/saved-conversation')")
                # Force the next pump to test the document-bound confirmation.
                worker.evaluate("()=>lock(async()=>{const q=await current();q.nextAt=0;await save(q);await reconcile();})")
            if name=='different_conversation':
                wait_state(lambda q:q['items'][0]['status']=='waiting')
                chat.evaluate("""()=>{
                    document.querySelector('main').innerHTML='<section data-turn="user"><div data-message-author-role="user" data-message-id="unrelated">Different user prompt</div></section>';
                    history.replaceState({},'', '/c/unrelated-conversation');
                }""")
                q = wait_state(lambda q:q['status']=='paused')
                assert q['items'][0]['status']=='review',q
                assert q['items'][1]['status']=='pending',q
                assert len(chat.evaluate('submissions'))==1
                report['scenarios'][name]={'rejected':True,'submissions':1,'nextPrompt':'pending'}
                print(name,'PASS',flush=True)
                continue
            q = wait_state(lambda q:q['status'] in ('complete','paused'))
            assert q['status']=='complete',q
            assert chat.evaluate('submissions')==['First documentary image','Second documentary image','Third documentary image']
            assert chat.evaluate('overlap')==0
            assert all(i['status']=='completed' and len(i['outputs'])==1 for i in q['items']),q
            saved = panel.evaluate("async()=>(await chrome.storage.local.get('deskConnection')).deskConnection")
            assert saved['url']==q['connection']['url']==chat.url,(saved,q,chat.url)
            report['scenarios'][name]={'completed':3,'submissions':3,'overlap':0,'capturedImages':3,'connectionURLSynchronized':True}
            print(name,'PASS',flush=True)
        context.close()
    filename = 'temporary-route-reproduction.json' if verify_old else 'temporary-route-results.json'
    (ROOT/'tests'/filename).write_text(json.dumps(report,indent=2)+'\n','utf8')
    print(json.dumps(report,indent=2))

if __name__=='__main__':
    main()


