"""Reuse the original Flow regression cases against the universal adapter."""
import pathlib
import sys
import unittest
import flow_regressions as browser_tests

ROOT=pathlib.Path(__file__).resolve().parents[1]
class FlowContracts(browser_tests.BrowserContracts):
    def setUp(self):
        self.context=self.browser.new_context()
        def serve(route):
            if '/test-media/' in route.request.url:
                route.fulfill(status=200,content_type='image/png',body=browser_tests.png())
            else:
                route.fulfill(status=200,content_type='text/html',body=(ROOT/'tests/flow.html').read_text('utf8'))
        self.context.route('**/*',serve)
        self.page=self.context.new_page()
        self.page.goto('https://flow.google.com/project/test-project')
        self.page.add_script_tag(content=browser_tests.MOCK)
        for name in ['core.js','content.js']:
            self.page.add_script_tag(path=str(ROOT/'flow'/name))
    def test_existing_draft_is_preserved(self):
        self.page.locator('[contenteditable]').fill('Existing user draft')
        self.task()
        self.assertIn('existing draft',self.outcome()['error']['message'])
        self.assertEqual(self.page.locator('[contenteditable]').inner_text(),'Existing user draft')
        self.assertEqual(self.page.evaluate('clicks'),0)
    def test_sparkle_control_before_arrow_is_not_used_for_submission(self):
        self.page.evaluate("""()=>{
            window.sparkleClicks=0;
            const button=document.createElement('button');
            button.innerHTML='<mat-icon>auto_awesome</mat-icon>';
            button.onclick=()=>sparkleClicks++;
            document.querySelector('#generate').before(button);
        }""")
        self.task()
        self.assertIn('outputs',self.outcome())
        self.assertEqual(self.page.evaluate('sparkleClicks'),0)
        self.assertEqual(self.page.evaluate('clicks'),1)
    def test_disabled_arrow_is_awaited_instead_of_clicking_sparkle(self):
        self.page.evaluate("""()=>{
            window.sparkleClicks=0;
            const button=document.createElement('button');
            button.innerHTML='<mat-icon>auto_awesome</mat-icon>';
            button.onclick=()=>sparkleClicks++;
            document.querySelector('#generate').before(button);
            editor.addEventListener('input',()=>{
                document.querySelector('#generate').disabled=true;
                setTimeout(()=>document.querySelector('#generate').disabled=false,800);
            });
        }""")
        self.task()
        self.assertIn('outputs',self.outcome())
        self.assertEqual(self.page.evaluate('sparkleClicks'),0)
        self.assertEqual(self.page.evaluate('clicks'),1)
    def test_svg_arrow_attribute_is_supported(self):
        self.page.locator('#generate').evaluate("e=>e.innerHTML='<svg data-icon=\"arrow-forward\" width=\"20\" height=\"20\"><path d=\"M0 10h20\"/></svg>'")
        self.task()
        self.assertIn('outputs',self.outcome())
        self.assertEqual(self.page.evaluate('clicks'),1)
    def test_prompt_is_committed_on_blur_before_generate(self):
        self.page.evaluate("""()=>{
            const generate=document.querySelector('#generate'),original=generate.onclick;
            window.committedPrompt='';
            editor.addEventListener('input',()=>generate.disabled=true);
            editor.addEventListener('blur',()=>{committedPrompt=editor.textContent;generate.disabled=false;});
            generate.onclick=()=>{if(committedPrompt===editor.textContent)original();};
        }""")
        self.task()
        self.assertIn('outputs',self.outcome())
        self.assertEqual(self.page.evaluate('committedPrompt'),'A complete prompt with 中文 and 🌺')
        self.assertEqual(self.page.evaluate('clicks'),1)
    def test_rebuilt_editor_after_blur_keeps_the_queued_prompt(self):
        self.page.locator('[contenteditable]').evaluate("""e=>e.addEventListener('blur',()=>{
            const replacement=e.cloneNode(true);e.replaceWith(replacement);
        },{once:true})""")
        self.task()
        self.assertIn('outputs',self.outcome())
        self.assertEqual(self.page.evaluate('clicks'),1)
    def test_rebuilt_send_button_is_revalidated_before_click(self):
        self.page.locator('#generate').evaluate("""e=>e.addEventListener('focus',()=>{
            const replacement=e.cloneNode(true);replacement.onclick=e.onclick;e.replaceWith(replacement);
        },{once:true})""")
        self.task()
        self.assertIn('outputs',self.outcome())
        self.assertEqual(self.page.evaluate('clicks'),1)
    def test_acceptance_is_required_before_waiting_for_outputs(self):
        self.page.evaluate("nextBehavior='timeout'")
        self.task(timeout=1800)
        result=self.outcome()
        self.assertIn('did not confirm',result['error']['message'])
        self.assertTrue(result['error']['review'])
        self.assertEqual(self.page.evaluate('clicks'),1)
        self.assertFalse(self.page.evaluate("messages.some(m=>m.type==='FLOW_CHECKPOINT' && m.phase==='waiting')"))
    def test_delayed_acceptance_stays_submitting(self):
        self.page.evaluate("""()=>{
            const generate=document.querySelector('#generate');
            const original=generate.onclick;
            window.nativeClicks=0;
            generate.onclick=()=>{nativeClicks++;setTimeout(original,1500);};
        }""")
        self.task()
        self.page.wait_for_function('nativeClicks===1')
        self.page.wait_for_timeout(500)
        self.assertFalse(self.page.evaluate("messages.some(m=>m.type==='FLOW_CHECKPOINT' && m.phase==='waiting')"))
        self.assertIn('outputs',self.outcome())
        self.assertEqual(self.page.evaluate('nativeClicks'),1)
    def test_busy_generate_control_confirms_pending_submission(self):
        self.page.evaluate("""()=>{
            const generate=document.querySelector('#generate'),original=generate.onclick;
            generate.onclick=()=>{generate.disabled=true;setTimeout(original,1800);};
        }""")
        self.task(timeout=8000)
        self.page.wait_for_function("messages.some(m=>m.type==='FLOW_CHECKPOINT' && m.phase==='waiting')")
        self.assertEqual(self.page.evaluate('clicks'),0)
        self.assertIn('outputs',self.outcome())
        self.assertEqual(self.page.evaluate('clicks'),1)
    def test_matching_existing_prompt_is_sent_without_retyping(self):
        prompt='A matching prompt already in the Flow composer'
        self.page.locator('[contenteditable]').fill(prompt)
        self.page.evaluate("window.inputEvents=0;editor.addEventListener('input',()=>inputEvents++)")
        self.task(prompt=prompt)
        self.assertIn('outputs',self.outcome())
        self.assertEqual(self.page.evaluate('lastPrompt'),prompt)
        self.assertEqual(self.page.evaluate('inputEvents'),0)
        self.assertEqual(self.page.evaluate('clicks'),1)
    def test_ambiguous_arrow_controls_do_not_submit(self):
        self.page.locator('#generate').evaluate("e=>e.after(e.cloneNode(true))")
        self.task()
        self.assertIn('Multiple Flow Generate',self.outcome()['error']['message'])
        self.assertEqual(self.page.evaluate('clicks'),0)
    def test_covered_arrow_does_not_submit(self):
        self.page.evaluate("""()=>{
            const cover=document.createElement('div');
            cover.style='position:fixed;inset:0;z-index:9999;background:#ffffff44';
            document.body.append(cover);
        }""")
        self.task()
        self.assertIn('covered by another panel',self.outcome()['error']['message'])
        self.assertEqual(self.page.evaluate('clicks'),0)
if __name__=='__main__':
    unittest.main(module=__name__,verbosity=2)

