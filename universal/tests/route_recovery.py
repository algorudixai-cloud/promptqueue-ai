"""Regression for a new ChatGPT conversation changing its URL during a queue."""
import json,pathlib,tempfile,zipfile,time
from playwright.sync_api import sync_playwright,expect
from archive import runtime_zip
from browser import markup,CASES
ROOT=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp,sync_playwright() as pw:
    ext=pathlib.Path(tmp)/'runtime'
    version=json.loads((ROOT/'manifest.json').read_text('utf8'))['version']
    with zipfile.ZipFile(runtime_zip(ROOT,version)) as z:z.extractall(ext)
    m=json.loads((ext/'manifest.json').read_text('utf8'));m['host_permissions']=['https://chatgpt.com/*'];(ext/'manifest.json').write_text(json.dumps(m),'utf8')
    c=pw.chromium.launch_persistent_context(str(pathlib.Path(tmp)/'profile'),channel='chromium',headless=True,args=[f'--disable-extensions-except={ext}',f'--load-extension={ext}'])
    fixture=markup(CASES['gpt']).replace("window.running=true;","window.running=true;if(location.pathname==='/')history.replaceState({},'', '/c/new-conversation');")
    c.route('https://chatgpt.com/**',lambda r:r.fulfill(content_type='text/html',body=fixture))
    worker=c.service_workers[0] if c.service_workers else c.wait_for_event('serviceworker')
    chat=c.new_page();panel=c.new_page();panel.goto(worker.url.rsplit('/',1)[0]+'/panel.html')
    panel.evaluate("()=>chrome.permissions.request=async p=>chrome.permissions.contains(p)")
    def q():return panel.evaluate("async()=>(await chrome.storage.local.get('deskRun')).deskRun")
    def complete():
        panel.wait_for_timeout(150)
        deadline=time.monotonic()+35
        while time.monotonic()<deadline:
            state=q()
            if state and state['status']=='complete':return state
            if state and state['status']=='paused':raise AssertionError(state)
            panel.wait_for_timeout(100)
        raise AssertionError(q())
    def connect():
        panel.locator('#platform').select_option('gpt')
        panel.locator('#url').fill('https://chatgpt.com/');panel.locator('#url').press('Tab')
        panel.locator('#mode').select_option('web');panel.locator('#authorized').check()
        panel.locator('#connect').click()
        expect(panel.locator('#connection')).to_contain_text('Connected')
        panel.locator('#delay').evaluate("e=>{e.value=0;e.dispatchEvent(new Event('input'))}")
    report={}
    for scenario in ['during_submission','before_start','saved_failure']:
        chat.goto('https://chatgpt.com/');connect()
        if scenario!='during_submission':chat.evaluate("history.replaceState({},'', '/c/new-conversation')")
        if scenario=='saved_failure':
            panel.evaluate("""async()=>{
                const connection=(await chrome.storage.local.get('deskConnection')).deskConnection;
                await chrome.storage.local.set({deskRun:{id:crypto.randomUUID(),created:Date.now(),status:'paused',connection,
                  options:{delay:0,maxRetries:2,timeoutMs:30000,autoDownload:false},events:[],nextAt:0,
                  items:['one','two'].map((text,n)=>({ordinal:n+1,text,status:n?'pending':'failed',
                    error:n?null:'Page changed. Connect the exact chat or project URL again.',refs:[],outputs:[],downloads:[],attempts:1}))}});
            }""")
            panel.get_by_role('button',name='Resume',exact=True).click()
        else:
            panel.locator('#prompts').fill('one\ntwo');panel.locator('#start').click()
        result=complete()
        assert result['connection']['url']=='https://chatgpt.com/c/new-conversation',result
        assert chat.evaluate('submissions')==['one','two']
        assert chat.evaluate('overlap')==0
        assert all(i['status']=='completed' for i in result['items'])
        report[scenario]='2 completed prompts, exactly 2 submissions, no overlap'
        print(scenario,'PASS',flush=True)
    c.close()
    (ROOT/'tests/route-results.json').write_text(json.dumps(report,indent=2)+'\n','utf8')

