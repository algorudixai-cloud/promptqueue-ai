# ChatGPT image queue continuation

Version 3.0.2 addresses image responses that remain in the waiting state.

The prior adapter watched assistant role elements and excluded images inside buttons. Some ChatGPT image replies are rendered in conversation-turn sections without an assistant role, with their image inside a clickable preview. The adapter now watches those turns, tracks their stable IDs, captures loaded image previews, and recognizes finished-response controls. Intermediate text/tool turns can precede the final image. Every captured part must be free of pending media/progress, and the final part must have a completion signal before the next submission.

The adapter also recognizes the same conversation ID when its route moves between /c/ID and /g/PROJECT/c/ID. Project IDs remain stable when ChatGPT adds a display slug. Switching to a different established conversation still requires reconnecting.

The panel now shows version v3.0.2 and reports whether it is waiting for the response container, watching generation, or checking completion.

## Verification

The installed-extension image regression uses local Chromium fixtures. Three image prompts complete sequentially in each of two scenarios, with three clicks and zero overlapping generations. The fixtures include image-only turns, intermediate assistant text, clickable image previews, delayed image loading, completion controls, absent Stop controls, and conversation/project URL rewrites.

The existing three route-recovery scenarios and 10 Node policy/API/worker tests pass. Broader browser results are recorded in tests/browser-results.json. Live signed-in acceptance remains pending.

A public DOM report describing image replies outside assistant role elements informed the added selectors. [DOM report](https://github.com/YosefHayim/ai-browser-bridge/issues/2)

## Keep the saved queue when updating

1. Extract prompt-desk-3.0.2.zip.
2. Replace the files in the same unpacked extension folder that Chrome already uses.
3. Open chrome://extensions and click Reload on Prompt Desk.
4. Refresh the ChatGPT conversation tab and reopen Prompt Desk. Its header must show v3.0.2.
5. Paste the current conversation URL and click Connect.
6. If the first image already finished, click Skip on prompt 1. This avoids requesting that image again.
7. Click Resume.

New queues automatically advance after a completed image response. An existing review item from the earlier build needs the one-time Skip above.

