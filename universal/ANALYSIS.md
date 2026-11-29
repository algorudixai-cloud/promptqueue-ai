# Existing extension analysis and changes

The original Chrome Web Store item is Bulk Image Generator for Google Flow, ID cmgigbjkfiangkfiikhlangiibokojlo, version 1.0.1. Its original package was retrieved from Google's CRX service and retained in the workspace's research folder. SHA-256 was 41be4bf7d4ef91b8167d9bea4c851af7c103ed7b959127b7383e595fa79a19d4.

The original manifest matched only labs.google/fx. Its UI offered bulk TXT prompts, generation settings, reference-asset mapping, random delays, numbered downloads and pause/continue. Its automation assumed the older Slate/React UI and used implementation-specific traversal and repeated click paths.

The previous repair introduced the current Flow project route, Angular/ProseMirror controls, exact reference matching and one submission per durable operation ID. Prompt Desk reuses that repaired adapter and shared filename/route policy, with additional draft protection and waiting for an existing Flow generation. The new universal panel and icons are newly implemented.

Flow's current public entry is https://flow.google.com/ and projects use /project/ACTUAL_PROJECT_ID. A bare /project/ has no project ID. Legacy localized Labs project parsing remains available. Flow's public page was checked during this task. Authenticated controls require live acceptance on each rollout.

The Flow adapter uses structural selectors such as flow-prompt-box, editable ProseMirror content, settings-trigger-button, Angular overlay controls, flow-add-menu-popover-content, exact asset options, chip controls, flow-image-tile and flow-video-tile. It observes generated tiles and progress indicators through DOM APIs.

Chat adapters use provider-specific input, send, busy and assistant-turn selector profiles with visible semantic fallbacks. Manual selectors override each profile. Ambiguous inputs and Send controls pause. A new assistant turn must complete before the next item is dispatched.

The worker serializes state mutations, saves submission checkpoints before clicking, binds content messages to a tab/document/operation, and preserves ambiguous operations for explicit review. Site access is optional and requested per origin. Runtime scripts are packaged locally.

Original source inspection and the earlier repair's detailed recon remain in the workspace under docs/REVERSE_ENGINEERING.md. The original extension's broader image-upload wording refers to assets already uploaded to Flow. This build maps those existing project assets.

Sources

- [Reference listing](https://chromewebstore.google.com/detail/bulk-image-generator-for/cmgigbjkfiangkfiikhlangiibokojlo)
- [Current Flow entry](https://flow.google.com/)
- [Flow Help](https://support.google.com/flow/)
- [OpenAI API reference](https://developers.openai.com/api/reference/resources/chat)
- [Claude Messages API](https://platform.claude.com/docs/en/api/messages/create)

