"""Installed MV3 regression for image-only turns, tool turns and project URL rewrites."""
import json,pathlib,tempfile,time,zipfile
from playwright.sync_api import sync_playwright,expect
from archive import runtime_zip
from browser import PNG
ROOT=pathlib.Path(__file__).resolve().parents[1]
PROJECT='g-p-'+'a'*32
HTML=r'''<!doctype html><meta charset=utf-8>
<style>section,button,[contenteditable]{display:block;min-height:25px}img{width:256px;height:256px}</style>
<main><section data-testid="conversation-turn-0" data-turn="assistant"><div data-message-author-role="assistant">Older reply</div></section>
<img src="/media/old.png" alt="Artwork">
<section data-testid="conversation-turn-user" data-turn="user"><div data-message-author-role="user"><img src="/media/user.png" alt="Uploaded image"></div></section></main>
<div id="prompt-textarea" contenteditable="true"></div>
<button data-testid="send-button">Send</button><button data-testid="composer-speech-button">Voice</button>
<script>
window.submissions=[];window.finished=[];window.overlap=0;window.index=1;window.running=false;
const input=document.querySelector('[contenteditable]');
document.querySelector('[data-testid="send-button"]').onclick=()=>{
 if(running)overlap++;running=true;
 const prompt=input.innerText;submissions.push(prompt);input.innerText='';
 if(location.pathname.endsWith('/project')||location.pathname==='/')history.replaceState({},'',window.nextRoute);
 const user=document.createElement('section');user.dataset.testid='conversation-turn-'+index++;
 user.innerHTML='<div data-message-author-role="user"></div>';user.firstChild.textContent=prompt;document.querySelector('main').append(user);
 const think=document.createElement('section');think.dataset.testid='conversation-turn-'+index++;
 think.innerHTML='<div data-message-author-role="assistant">Preparing artwork</div>';document.querySelector('main').append(think);
 const image=document.createElement('section');image.dataset.testid='conversation-turn-'+index++;
 if(window.orphan)image.dataset.testid='image-card-'+index;
 image.innerHTML='<div class="animate-spin">...</div><button aria-label="Edit image"><img alt="Generated image"></button>';
 if(window.orphan)image.querySelector('img').alt='Artwork';
 document.querySelector('main').append(image);
 // The image preview and toolbar arrive after text streaming has already ended.
 setTimeout(()=>{image.querySelector('img').src='/media/'+submissions.length+'.png';image.querySelector('.animate-spin').remove();},700);
 setTimeout(()=>{
  if(window.rewrite)history.replaceState({},'',window.rewrite);
  const good=document.createElement('button');good.dataset.testid='good-response-turn-action-button';good.textContent='Good response';image.append(good);
  running=false;finished.push(prompt);
 },1000);
};
</script>'''
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp,sync_playwright() as pw:
    ext=pathlib.Path(tmp)/'ext'
    version=json.loads((ROOT/'manifest.json').read_text('utf8'))['version']
    with zipfile.ZipFile(runtime_zip(ROOT,version)) as z:z.extractall(ext)
    m=json.loads((ext/'manifest.json').read_text('utf8'));m['host_permissions']=['https://chatgpt.com/*'];(ext/'manifest.json').write_text(json.dumps(m),'utf8')
    ctx=pw.chromium.launch_persistent_context(str(pathlib.Path(tmp)/'profile'),channel='chromium',headless=True,
        args=[f'--disable-extensions-except={ext}',f'--load-extension={ext}'])
    def serve(r):
        if '/media/' in r.request.url:r.fulfill(content_type='image/png',body=PNG)
        else:r.fulfill(content_type='text/html',body=HTML)
    ctx.route('https://chatgpt.com/**',serve)
    worker=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
    chat=ctx.new_page();panel=ctx.new_page();panel.goto(worker.url.rsplit('/',1)[0]+'/panel.html')
    panel.evaluate("()=>chrome.permissions.request=async p=>chrome.permissions.contains(p)")
    report={}
    scenarios=[
      ('normal_chat','https://chatgpt.com/','/c/image-thread','/g/'+PROJECT+'-named/c/image-thread'),
      ('project_chat','https://chatgpt.com/g/'+PROJECT+'/project','/g/'+PROJECT+'-named/c/project-thread',None),
      ('image_outside_turns','https://chatgpt.com/','/c/outside-turn',None)]
    for name,url,next_route,rewrite in scenarios:
        chat.goto(url);chat.evaluate("v=>{window.nextRoute=v[0];window.rewrite=v[1]}",[next_route,rewrite])
        chat.evaluate("orphan=>window.orphan=orphan",name=='image_outside_turns')
        panel.locator('#platform').select_option('gpt');panel.locator('#url').fill(url);panel.locator('#url').press('Tab')
        assert panel.locator('#mode').input_value()=='web'
        panel.locator('#authorized').check();panel.locator('#connect').click()
        expect(panel.locator('#connection')).to_contain_text('Connected')
        panel.locator('#delay').evaluate("e=>{e.value=0;e.dispatchEvent(new Event('input'))}")
        panel.locator('#prompts').fill('First artwork\nSecond artwork\nThird artwork')
        panel.locator('#start').click();panel.wait_for_timeout(200)
        deadline=time.monotonic()+45
        while time.monotonic()<deadline:
            q=panel.evaluate("async()=>(await chrome.storage.local.get('deskRun')).deskRun")
            if q['status']=='complete':break
            assert q['status']!='paused',q
            panel.wait_for_timeout(150)
        assert q['status']=='complete',q
        assert chat.evaluate('submissions')==['First artwork','Second artwork','Third artwork']
        assert chat.evaluate('overlap')==0
        assert all(len(i['outputs'])==1 for i in q['items']),q
        assert all('/media/old.png' not in i['outputs'][0]['url'] and '/media/user.png' not in i['outputs'][0]['url'] for i in q['items'])
        assert all(i['status']=='completed' for i in q['items'])
        with panel.expect_download() as download:
            panel.locator('#diagnostics').click()
        raw=pathlib.Path(download.value.path()).read_text('utf8')
        diagnostic=json.loads(raw)
        assert diagnostic['page']['generatedImages'],diagnostic
        assert 'First artwork' not in raw and 'Second artwork' not in raw and 'image-thread' not in raw,raw
        report[name]={'prompts':3,'clicks':3,'overlap':0,'captured_images':3}
        print(name,'PASS',flush=True)
    ctx.close()
    (ROOT/'tests/image-results.json').write_text(json.dumps(report,indent=2)+'\n','utf8')

