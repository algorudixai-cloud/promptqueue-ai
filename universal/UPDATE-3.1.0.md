# Flow automatic submission in 3.1.0

The reported symptom is a filled Flow composer with an enabled arrow and a queue paused at “Flow did not confirm the Generate action.” Version 3.0.6 used the page's `button.click()`. That dispatches an untrusted DOM click and does not produce a browser mouse press/release sequence. A local fixture that requires trusted pointer input reproduces the symptom with the 3.0.6 runtime, while a browser mouse click on the same draft starts generation. This establishes a missing input case in the earlier tests. The signed-in account's exact cause has not been observed in this session.

Version 3.1.0 sends Flow's arrow a browser-level mouse action using Chrome's `debugger` API. It rechecks the target after attachment and after mouse movement, validates the current document/project and exact prompt, and verifies acceptance from Flow's UI. It waits for completed media before the next prompt. There is one possible mouse press per operation. A record is saved before pressing, so a lost reply or transport failure cannot automatically trigger another press. An explicit user Retry creates a new operation.

If the target becomes covered, the project changes, another debugger owns the tab, or input fails before pressing, the extension reports a failure without sending. If input may have happened, it observes the page for acceptance and outputs. An unresolved submission becomes a review item and the next prompt remains pending. It never treats the mere act of clicking as a completed generation.

## Update the installed extension

1. Stop the old queue. Wait for any real Flow generation to finish.
2. Extract `prompt-desk-3.1.0.zip` into the same unpacked extension folder, replacing its files. Keep the same folder to retain Chrome extension storage and the saved queue.
3. Open `chrome://extensions`, reload Prompt Desk, and enable it again if Chrome disables it for the added permission. Approve the required debugger permission when Chrome asks. Chrome may show a debugging notice during Flow clicks.
4. Confirm the panel header shows **v3.1.0**.
5. Refresh the Flow project page to remove the old injected code. Copy its complete project URL and click Connect again.
6. For the old review item, inspect Flow first. If the prompt is still unsent, use Retry once, accept the duplicate-risk confirmation and then Resume. The matching filled draft can be sent without retyping it. If it already generated, use Skip for that item before Resume to avoid creating it again.
7. New queues require Connect, prompts, and Start queue. Do not click Flow's arrow manually during the queue.

Close DevTools or another debugger on the connected Flow tab if the extension reports an attachment conflict. The new permission cannot be optional in Chrome. Its API-level capability is broad; this code uses only `Input.dispatchMouseEvent` on the connected Flow project and detaches after each action. It does not enable network inspection or collect credentials.

## Verification

The installed-Chromium fixture tests use the real MV3 worker and Chrome debugger API. A trusted-pointer-only fixture rejects the old scripted click and accepts the new mouse sequence. Other scenarios cover blur-committed form state, rebuilt editors, SVG arrows, delayed enabled state, delayed acceptance, recovery of a matching draft and an unconfirmed click. Successful queues must have one send per prompt, captured outputs, and no overlapping generation.

Additional worker tests verify caller/document binding, queue state, target changes, uncertain transport, duplicate suppression, debugger cleanup, already-started generations and explicit Retry. See TESTING.md and tests/flow-send-results.json for the recorded run. These are local fixtures, not signed-in Google integration tests. Live account verification remains pending because the browser connection service was unavailable.

## Chrome Web Store permission justification

`debugger` is used to send browser-level mouse input to the Generate button in the user's explicitly connected Google Flow project. Flow can ignore ordinary scripted DOM clicks. The extension validates the queue, tab, document, project, prompt and button target before dispatch, attaches only for the mouse action, and detaches afterward. Only the Input mouse-event command is used; the extension does not inspect network traffic or read credentials through the debugger API.

This release also requires updating the public privacy policy and the store permission disclosure before submitting an update. Nothing was published as part of this repair.

References are [Chrome debugger API](https://developer.chrome.com/docs/extensions/reference/api/debugger), [Chrome optional-permission restrictions](https://developer.chrome.com/docs/extensions/reference/api/permissions#permissions_that_can_not_be_specified_as_optional), and [DevTools mouse-input command](https://chromedevtools.github.io/devtools-protocol/tot/Input/#method-dispatchMouseEvent).
