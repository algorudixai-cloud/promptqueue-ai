"""Regression for ChatGPT rebuilding its user bubble while an image is still processing."""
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
PROMPTS = [
    (title+' '+('Hand-cut documentary paper collage on aged newsprint with authentic archival detail. '*5)).strip()
    for title in ['A torn calendar page as the hero element.','An airport photograph as the hero element.','A man in a dark suit as the hero element.']
]
HTML = r'''<!doctype html><meta charset=utf-8>
<style>section,[contenteditable],button{display:block;min-height:25px}img{width:256px;height:256px}</style>
<main></main><div id="prompt-textarea" contenteditable="true"></div>
<button data-testid="send-button">Send</button><button data-testid="composer-speech-button">Voice</button>
<script>
window.submissions=[];window.finished=[];window.overlap=0;window.running=false;window.clickedAt=[];window.finishedAt=[];
const editor=document.querySelector('#prompt-textarea');
document.querySelector('[data-testid="send-button"]').onclick=()=>{
  if(running)overlap++;running=true;
  const prompt=editor.innerText;editor.innerText='';
  submissions.push(prompt);clickedAt.push(performance.now());
  const n=submissions.length;
  let user=document.createElement('section');user.dataset.turn='user';user.dataset.testid='conversation-turn-user-'+n;
  user.innerHTML='<div data-message-author-role="user" data-message-id="temporary-user-'+n+'"></div>';
  user.firstChild.textContent=prompt;document.querySelector('main').append(user);
  const answer=document.createElement('section');answer.dataset.testid='conversation-turn-answer-'+n;
  answer.innerHTML='<div role="progressbar">Creating image</div>';document.querySelector('main').append(answer);
  const stop=document.createElement('button');stop.setAttribute('aria-label','Stop streaming');stop.textContent='Stop';document.body.append(stop);
  if(n===1 && location.pathname==='/'){
    history.replaceState({},'', '/c/local-chatgpt%3A00000000-1111-4222-8333-444444444444');
    setTimeout(()=>{
      history.replaceState({},'', '/c/persisted-image-thread');
      user.remove();
      answer.dataset.testid='conversation-turn-rebuilt-answer-'+n;
    },200);
    setTimeout(()=>{
      // The restored bubble has neither the old role nor the old message ID.
      user=document.createElement('div');user.className='whitespace-pre-wrap';
      user.textContent=window.collapse?prompt.slice(0,240)+'...':prompt;
      if(window.collapse){const more=document.createElement('div');more.setAttribute('role','button');more.textContent='Show more';user.append(more);}
      answer.before(user);
    },2500);
  }
  setTimeout(()=>{
    const preview=document.createElement('button');preview.setAttribute('aria-label','Edit image');
    const image=document.createElement('img');image.alt='Generated image';image.src='/media/preview-'+n+'.png';preview.append(image);answer.append(preview);
    const good=document.createElement('button');good.dataset.testid='good-response-turn-action-button';good.textContent='Good response';answer.append(good);
  },350);
  // A loaded preview and feedback controls are insufficient while Stop remains.
  setTimeout(()=>{
    answer.querySelector('[role="progressbar"]').remove();
    answer.querySelector('img').src='/media/final-'+n+'.png';
    stop.remove();running=false;finished.push(prompt);finishedAt.push(performance.now());
  },n===1?6500:900);
};
</script>'''

def main():
    verify_old = '--verify-old' in sys.argv
    version = '3.0.4' if verify_old else json.loads((ROOT/'manifest.json').read_text('utf8'))['version']
    report = {'version':version,'environment':'Installed Chromium extension with intercepted ChatGPT UI and test-origin access','scenarios':{}}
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
        def wait_for(predicate):
            deadline = time.monotonic()+55
            while time.monotonic()<deadline:
                q = queue()
                if q and predicate(q):
                    return q
                panel.wait_for_timeout(100)
            raise AssertionError(queue())
        def connect(url):
            panel.locator('#platform').select_option('gpt')
            panel.locator('#url').fill(url)
            panel.locator('#url').press('Tab')
            panel.locator('#mode').select_option('web')
            panel.locator('#authorized').check()
            panel.locator('#connect').click()
            expect(panel.locator('#connection')).to_contain_text('Connected')
            panel.locator('#delay').evaluate("e=>{e.value=0;e.dispatchEvent(new Event('input'))}")
        scenarios = ['rebuilt_user_bubble'] if verify_old else [
            'rebuilt_user_bubble','collapsed_user_bubble','resume_existing_response','resume_completed_response','preexisting_generation']
        for scenario in scenarios:
            chat.goto('https://chatgpt.com/c/existing-thread' if scenario=='preexisting_generation' else 'https://chatgpt.com/')
            chat.evaluate("collapse=>window.collapse=collapse",scenario=='collapsed_user_bubble')
            connect(chat.url)
            if scenario in ('resume_existing_response','resume_completed_response','preexisting_generation'):
                chat.locator('#prompt-textarea').fill(PROMPTS[0])
                chat.locator('[data-testid="send-button"]').click()
            if scenario in ('resume_existing_response','resume_completed_response'):
                chat.wait_for_url('**/c/persisted-image-thread')
                if scenario=='resume_completed_response':
                    chat.wait_for_function('finished.length===1')
                connect(chat.url)
                panel.evaluate("""async prompts=>{
                    const connection=(await chrome.storage.local.get('deskConnection')).deskConnection;
                    await chrome.storage.local.set({deskRun:{id:crypto.randomUUID(),created:Date.now(),status:'paused',connection,
                      options:{delay:0,maxRetries:2,timeoutMs:30000,autoDownload:false},events:[],nextAt:0,
                      items:prompts.map((text,n)=>({ordinal:n+1,text,status:n?'pending':'review',operationId:n?undefined:crypto.randomUUID(),
                        error:n?null:'The temporary conversation changed without the submitted user message. Inspect the chat.',
                        attempts:n?0:1,refs:[],outputs:[],downloads:[]}))}});
                }""",PROMPTS)
                expect(panel.get_by_role('button',name='Retry',exact=True)).to_have_count(0)
                panel.get_by_role('button',name='Resume',exact=True).click()
            else:
                selected = PROMPTS[1:] if scenario=='preexisting_generation' else PROMPTS
                panel.locator('#prompts').fill('\n'.join(selected))
                panel.locator('#start').click()
            chat.wait_for_function('submissions.length===1')
            if verify_old:
                q = wait_for(lambda q:q['status']=='paused')
                assert q['items'][0]['status']=='review',q
                assert 'temporary conversation changed without the submitted user message' in q['items'][0]['error'],q
                assert chat.locator('button[aria-label="Stop streaming"]').is_visible()
                assert len(chat.evaluate('submissions'))==1
                report['scenarios'][scenario]={'reproducedPrematureReview':True,'generationStillActive':True,'submissions':1}
                print('3.0.4 reproduces the reported premature review',flush=True)
                continue
            wait_for(lambda q:q['status']=='running' and q['items'][0]['status'] in ('preparing','submitting','waiting'))
            # Check repeatedly while ChatGPT still has its Stop control.
            checks = 0
            deadline = time.monotonic()+8
            while time.monotonic()<deadline:
                state = queue()
                live=chat.evaluate('({finished:finished.length,submissions:submissions.length})')
                if live['finished']:
                    break
                assert state['status']=='running',state
                assert state['items'][0]['status'] in ('preparing','submitting','waiting'),state
                assert live['submissions']==1,state
                expect(panel.get_by_role('button',name='Retry',exact=True)).to_have_count(0)
                checks += 1
                panel.wait_for_timeout(120)
            if scenario!='resume_completed_response':
                assert checks>=2
            q = wait_for(lambda q:q['status'] in ('complete','paused'))
            assert q['status']=='complete',q
            assert chat.evaluate('submissions')==PROMPTS,(chat.evaluate('submissions'),PROMPTS,q)
            assert chat.evaluate('overlap')==0
            assert chat.evaluate('clickedAt.every((time,n)=>!n||time>=finishedAt[n-1])')
            assert all(i['status']=='completed' and len(i['outputs'])==1 and '/final-' in i['outputs'][0]['url'] for i in q['items']),q
            if scenario in ('resume_existing_response','resume_completed_response'):
                assert q['items'][0]['attempts']==1,q
            report['scenarios'][scenario]={'submissions':3,'overlap':0,'heldWhileProcessing':True if checks else None,'holdChecks':checks,
                'queueCompleted':True,'observedWithoutResending':scenario in ('resume_existing_response','resume_completed_response')}
            print(scenario,'PASS',flush=True)
        context.close()
    name = 'hold-reproduction.json' if verify_old else 'hold-results.json'
    (ROOT/'tests'/name).write_text(json.dumps(report,indent=2)+'\n','utf8')
    print(json.dumps(report,indent=2))

if __name__=='__main__':
    main()

