"""Local simulated Flow contract tests, not authenticated Google integration tests.
Uses an isolated headless Chromium profile and intercepts all network requests.
"""
import json, pathlib, struct, zlib, unittest
from playwright.sync_api import sync_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
def png():
    def chunk(t,b): return struct.pack('!I',len(b))+t+b+struct.pack('!I',zlib.crc32(t+b)&0xffffffff)
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!2I5B',256,256,8,2,0,0,0))+chunk(b'IDAT',zlib.compress((b'\0'+b'\x90\x60\xd0'*256)*256))+chunk(b'IEND',b'')

MOCK="""window.messages=[];window.listeners=[];window.allowCheckpoint=true;window.chrome={runtime:{id:'test',onMessage:{addListener:f=>listeners.push(f)},sendMessage:async m=>{
messages.push(m);
if(m.type==='FLOW_BROWSER_CLICK'){
 const target=await sendToContent({type:'FLOW_BROWSER_TARGET',queueId:m.queueId,operationId:m.operationId,projectId:'test-project'});
 if(!target.ok)return {ok:false,dispatched:false,error:target.error};
 if(!target.accepted)document.elementFromPoint(target.x,target.y).closest('button,[role="button"],input[type="submit"]').click();
 return {ok:true,dispatched:!target.accepted};
}
return {ok:allowCheckpoint};}}};
window.sendToContent=m=>new Promise(resolve=>{for(const f of listeners)f(m,{id:'test'},resolve);});"""

class BrowserContracts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw=sync_playwright().start()
        cls.browser=cls.pw.chromium.launch(headless=True)
    @classmethod
    def tearDownClass(cls):
        cls.browser.close();cls.pw.stop()
    def setUp(self):
        self.context=self.browser.new_context()
        def serve(route):
            if '/test-media/' in route.request.url:
                route.fulfill(status=200,content_type='image/png',body=png())
            else: route.fulfill(status=200,content_type='text/html',body=(ROOT/'tests/flow.html').read_text(encoding='utf-8'))
        self.context.route('**/*',serve)
        self.page=self.context.new_page();self.page.goto('https://flow.google.com/project/test-project')
        self.page.add_script_tag(content=MOCK)
        for name in ['core.js','content.js']:self.page.add_script_tag(path=str(ROOT/'flow'/name))
    def tearDown(self):self.context.close()
    def task(self,refs=None,settings=None,timeout=10000,prompt='A complete prompt with 中文 and 🌺',operation='operation'):
        payload={'type':'FLOW_TASK','queueId':'q','projectId':'test-project','item':{'operationId':operation,'text':prompt,'refs':refs or []},'options':{'timeoutMs':timeout,'settings':settings}}
        self.assertTrue(self.page.evaluate('m=>sendToContent(m)',payload)['ok'])
    def outcome(self):
        self.page.wait_for_function("messages.some(m=>m.type==='FLOW_TASK_RESULT')",timeout=20000)
        return self.page.evaluate("messages.find(m=>m.type==='FLOW_TASK_RESULT').result")
    def test_current_angular_composer_submits_exactly_once(self):
        self.task();r=self.outcome();self.assertEqual(len(r['outputs']),1)
        self.assertEqual(self.page.evaluate('clicks'),1)
        self.assertEqual(self.page.evaluate('lastPrompt'),'A complete prompt with 中文 and 🌺')
    def test_all_requested_outputs_are_observed(self):
        self.task(settings={'mode':'image','aspect':'16:9','outputs':'2x'})
        self.assertEqual(len(self.outcome()['outputs']),2)
    def test_image_references_use_exact_asset_names_and_clear_previous_bindings(self):
        self.page.evaluate("chip('old_reference')")
        self.task(refs=['hero_face']);self.assertEqual(len(self.outcome()['outputs']),1)
        self.assertEqual(self.page.evaluate('lastReferences'),['hero_face'])
    def test_missing_reference_blocks_submission(self):
        self.task(refs=['missing_reference']);r=self.outcome()
        self.assertIn('Reference asset not found',r['error']['message']);self.assertEqual(self.page.evaluate('clicks'),0)
    def test_agent_mode_blocks_submission(self):
        self.page.locator('.agent-mode-chip').click();self.task();r=self.outcome()
        self.assertIn('Agent mode',r['error']['message']);self.assertEqual(self.page.evaluate('clicks'),0)
    def test_validation_errors_remain_visible_and_require_review(self):
        self.page.evaluate("nextBehavior='reject'");self.task();r=self.outcome()
        self.assertTrue(r['error']['review']);self.assertFalse(r['error']['retryable'])
        self.assertTrue(self.page.get_by_role('alert').is_visible());self.assertEqual(self.page.evaluate('clicks'),1)
    def test_partial_generation_cannot_silently_succeed(self):
        self.page.evaluate("nextBehavior='partial'")
        self.task(settings={'mode':'image','outputs':'2x'},timeout=3500)
        self.assertTrue(self.outcome()['error']['review']);self.assertEqual(self.page.evaluate('clicks'),1)
    def test_video_mode_and_ingredients_settings(self):
        self.task(refs=['hero_face'],settings={'mode':'video','videoType':'Ingredients','outputs':'1x','duration':'6s','aspect':'16:9'})
        r=self.outcome();self.assertEqual(r['outputs'][0]['kind'],'video');self.assertEqual(self.page.evaluate('configuration.mode'),'video')
    def test_start_and_end_frame_mapping(self):
        self.task(refs=['start.png','end.png'],settings={'mode':'video','videoType':'Frames','outputs':'1x'})
        r=self.outcome();self.assertIn('outputs',r,str(r));self.assertEqual(self.page.evaluate('lastReferences'),['start.png','end.png'])
    def test_model_menu_selection(self):
        self.task(settings={'mode':'image','model':'Nano Banana 2','outputs':'1x'})
        self.assertIn('outputs',self.outcome())
    def test_duplicate_asset_names_are_rejected(self):
        self.page.evaluate("assets.push('hero_face')")
        self.task(refs=['hero_face']);r=self.outcome()
        self.assertIn('ambiguous',r['error']['message']);self.assertEqual(self.page.evaluate('clicks'),0)
    def test_managed_reference_does_not_leak_into_next_prompt(self):
        self.task(refs=['hero_face']);self.assertIn('outputs',self.outcome())
        self.page.evaluate('messages=[]');self.task(operation='operation-2');self.assertIn('outputs',self.outcome())
        self.assertEqual(self.page.evaluate('lastReferences'),[])
    def test_reinjection_and_duplicate_delivery_are_idempotent(self):
        self.page.add_script_tag(path=str(ROOT/'flow/content.js'));self.assertEqual(self.page.evaluate('listeners.length'),1)
        self.task();self.task();self.outcome();self.assertEqual(self.page.evaluate('clicks'),1)
    def test_replayed_completed_operation_is_not_submitted_again(self):
        self.task();self.outcome();self.page.evaluate('messages=[]');self.task();self.outcome()
        self.assertEqual(self.page.evaluate('clicks'),1)
    def test_reference_words_in_a_generated_image_alt_do_not_hide_results(self):
        self.task(prompt='A reference portrait of a medieval ingredient merchant')
        self.assertIn('outputs',self.outcome())
    def test_pause_before_submission_does_not_click(self):
        self.page.evaluate('allowCheckpoint=false');self.task()
        self.page.wait_for_timeout(500);self.assertEqual(self.page.evaluate('clicks'),0)
    def test_existing_tiles_are_not_returned_as_new_outputs(self):
        self.page.evaluate("const tile=document.createElement('flow-image-tile');tile.innerHTML='<img src=\"/test-media/old.png\" alt=\"Old output\">';document.querySelector('#grid').append(tile)")
        self.page.wait_for_function("document.querySelector('#grid img').complete")
        self.task();r=self.outcome();self.assertEqual(len(r['outputs']),1);self.assertNotIn('old.png',r['outputs'][0]['url'])
    def test_legacy_slate_composer(self):
        self.page.evaluate("""const box=document.querySelector('flow-prompt-box');const form=document.createElement('form');form.setAttribute('onsubmit','return false');while(box.firstChild)form.append(box.firstChild);box.replaceWith(form);document.querySelector('[contenteditable]').setAttribute('data-slate-editor','true');const gen=document.querySelector('#generate');gen.onclick=()=>{clicks++;lastPrompt=editor.textContent;setTimeout(()=>{const img=document.createElement('img');img.alt='Generated image';img.src='/test-media/legacy.png';document.querySelector('#grid').append(img);},150);};void 0;""")
        self.task();r=self.outcome();self.assertIn('outputs',r,str(r));self.assertEqual(len(r['outputs']),1);self.assertEqual(self.page.evaluate('clicks'),1)

if __name__=='__main__':unittest.main(verbosity=2)

