# ChatGPT website connection update

GPT now defaults to Browser tab. Selecting ChatGPT connects to its website composer using the account already signed in on that tab. Saved connection preferences remain available, so an older saved API selection can be changed to Browser tab.

The image observer also checks newly appearing large image previews in the main conversation when they are outside both assistant-role blocks and conversation-turn containers. Media identity excludes rotating signature parameters. Previously present images, user uploads, navigation images and small avatars are excluded. Pending images and completion-signal checks continue to gate the next send.

## Diagnostic report

Download diagnostics is available at the bottom of the panel for browser chat connections. It saves a local JSON file containing the extension version, redacted route structure, control counts, queue/item statuses, document match, busy state, media loading/dimensions and recent container structure.

Prompt text, reply text, raw HTML, media URLs, keys and conversation identifiers are excluded. The report is downloaded locally and is not sent to the publisher.

## Updating a saved queue

1. Copy the runtime ZIP contents over the files in the same extension folder already loaded in Chrome.
2. Reload Prompt Desk at chrome://extensions and refresh the ChatGPT tab.
3. Confirm v3.0.3 appears in the panel header.
4. Choose ChatGPT / GPT and Browser tab, paste the current conversation URL and Connect.
5. Skip any reviewed item whose response already finished, then Resume.

## Verification

The image regression covers nine sequential image prompts across normal chats, project chats and images outside turn wrappers, with no overlapping generation. It includes generic image labels and verifies that old images and user uploads are excluded. The diagnostic download is checked for exclusion of prompt text and conversation IDs.

The packaged panel is checked at 400 pixels wide and verifies GPT selects Browser tab with API fields hidden. Ten policy/API/worker tests pass.

The signed-in user browser is inaccessible to this session. The earlier broad browser fixture suite passed on 3.0.2. Current targeted website/image/diagnostic checks validate this change locally. A diagnostic report from the affected live page is needed if the remaining account-specific problem persists.

