# Temporary ChatGPT conversation URLs

Version 3.0.4 fixes the route error shown in the user's screenshot. ChatGPT used a route shaped like /c/local-chatgpt%3A00000000-1111-4222-8333-444444444444 while its first response was generating.

The earlier parser accepted only letters, digits, underscores and hyphens in a conversation ID. The encoded colon in the temporary ID failed that check, causing the queue to pause after its first submission.

The parser now decodes one conversation path segment and recognizes temporary local-chatgpt UUIDs. It supports encoded and raw colons, continued generation on a temporary URL, and promotion to a saved conversation ID. Encoded path separators, malformed escapes and invalid temporary UUIDs are rejected.

When a temporary conversation receives a saved ID, the content adapter verifies that the submitted user message remains in the current transcript. It can recognize a remounted user turn by its stable message ID. Between prompts, the worker asks the same document to confirm continuity before accepting the new URL. A different established conversation or a different temporary conversation is rejected.

## Verification

The previous 3.0.3 runtime reproduces the failure on the temporary route. It submits one prompt and changes that item to review.

The 3.0.4 installed-extension regression passes five three-image sequences with exactly three submissions per sequence and zero overlapping generations.

- The temporary URL becomes a saved URL during generation.
- The URL remains temporary for the complete queue.
- The temporary ID contains a raw colon.
- The user turn remounts while retaining its message ID.
- The URL becomes saved between prompts.

A separate scenario switches to an unrelated conversation. The item goes to review and the next prompt remains pending after one submission.

Eleven Node policy/API/worker checks pass. Machine-readable browser results are in tests/temporary-route-results.json. The previous-version reproduction is recorded in tests/temporary-route-reproduction.json.

These are installed Chromium tests using an intercepted ChatGPT UI with test-origin access pregranted. Signed-in account verification remains pending because this session cannot reach the user's browser.

## Continue the existing queue

1. Let the image already being generated finish.
2. Copy the 3.0.4 runtime ZIP files over the same extension folder already loaded in Chrome.
3. Open chrome://extensions and click Reload on Prompt Desk.
4. Refresh the ChatGPT conversation tab and confirm the extension header shows v3.0.4.
5. Paste that tab's current complete conversation URL into the extension and click Connect.
6. Click Skip on the first review item because that prompt was already submitted.
7. Click Resume to continue with prompt 2.

New submissions follow the temporary URL automatically and continue after the current response finishes.

## Reproduce

Run from the workspace root

```powershell
python universal/package.py
python universal/tests/temporary_chat.py
```

The optional --verify-old flag requires dist/prompt-desk-3.0.3.zip and replays the old failure. The current-runtime test requires only the current package.

