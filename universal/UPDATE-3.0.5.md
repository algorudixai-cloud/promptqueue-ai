# Wait for the current GPT response

The reported error was caused by the extension's own continuity check. ChatGPT rebuilt the user-message bubble while converting a temporary conversation into a saved conversation. Version 3.0.4 expected the original element or message ID to remain available and paused the queue while the site was still creating an image.

Version 3.0.5 matches the submitted prompt across rebuilt message elements and collapsed Show more bubbles. A temporarily missing message leaves the operation waiting within the configured timeout. The adapter recognizes Stop streaming and related Stop controls and holds the next prompt while those controls are present. Loaded previews and feedback buttons cannot complete an item while generation is still active.

The queue resumes after the current response has usable output, no active processing controls and stable completion state.

## Resume an already submitted prompt

For a GPT browser item in review, Resume starts observation of its existing response. It matches the submitted prompt in the current conversation, captures the completed result, and continues the remaining queue. This observation path does not insert text or activate Send.

The item keeps its submission-attempt count. A new observation operation ID prevents an older result message from completing the newly observed operation. The row's Retry button is hidden for a submitted GPT review item. Resume and Skip remain available.

This recovery also works when the first response finished before the extension was updated or the panel reopened. A draft in the composer is preserved during observation.

## Update the existing queue

1. Let any image currently being generated finish.
2. Replace the files in the same unpacked extension folder with the 3.0.5 runtime ZIP contents.
3. Reload Prompt Desk at chrome://extensions and refresh the ChatGPT conversation tab.
4. Confirm v3.0.5 appears in the panel header.
5. Paste the current complete conversation URL from the address bar and click Connect.
6. Click Resume.

The first response will be captured and marked completed before prompt 2 is submitted. The existing review item can remain in place.

## Verification

The previous runtime reproduces the reported review/error while a Stop streaming control remains visible. See tests/hold-reproduction.json.

The current installed-extension tests cover rebuilt user bubbles with replaced IDs, collapsed bubbles with an ARIA Show more control, recovery of an in-flight response, recovery of an already completed response, and waiting for a pre-existing generation. They check the queue repeatedly while the first response is processing, assert that a second prompt has not been sent, and verify that every later send occurs after the previous generation finishes. Preview images and feedback buttons are displayed early to check that they cannot trigger an early advance.

Thirteen Node policy/API/worker checks pass, including response observation without another submission and waiting for a restoring document without consuming retries.

Additional image, project URL, temporary conversation, export and installed-package checks are recorded in tests. These tests use real MV3 runtime scripts and Chrome storage/download APIs with intercepted provider pages and pregranted test-origin access. Live signed-in acceptance remains pending because the user's browser is inaccessible from this session.

## Reproduce

Run from the workspace root

```powershell
python universal/package.py
python universal/tests/chatgpt_hold.py
node --test --test-isolation=none universal/tests/policy.cjs universal/tests/worker.cjs universal/tests/api.cjs
```

The optional --verify-old flag requires dist/prompt-desk-3.0.4.zip and demonstrates the earlier premature pause.

