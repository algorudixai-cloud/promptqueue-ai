# PromptQueue AI 3.1.6 — Chrome Web Store privacy fields

These drafts are based on the local PromptQueue AI 3.1.6 extension source. Check that the uploaded ZIP is the same version and that the statements match all of your publishing and support practices before submitting them.

## Single purpose description

Manage user-requested queues of prompts for connected AI platforms, including sequential submission, progress tracking, response capture, and optional downloads or exports.

## storage justification

Saves prompt drafts, queues, responses, connected URLs, settings, progress, and history in Chrome storage so users can continue their work. In optional API mode, the user's API key is kept in session storage for the current browser session.

## unlimitedStorage justification

Allows large prompt queues, captured responses, media links, and execution history to be saved locally without the standard extension-storage quota interrupting the user's queue.

## sidePanel justification

Displays the prompt editor, platform connection controls, queue status, and response and export options beside the user's selected AI website.

## scripting justification

Injects bundled extension scripts into a user-connected website, after site access is granted, to find the prompt input, submit queued prompts, observe completion, and capture requested results.

## alarms justification

Schedules delays between prompts and allows the extension's background worker to check queue progress and recover coordination when it wakes up.

## downloads justification

Saves user-requested generated media, response exports, execution logs, and diagnostics using Chrome Downloads, and monitors the status of generated-media downloads.

## debugger justification

Sends a browser-level mouse click to the Generate button in the user's connected Google Flow project because ordinary scripted clicks may not activate it. The extension checks the queue and project, attaches to the selected Flow tab for the action, and detaches afterward. It uses the debugger API for mouse input, not network inspection or collecting credentials.

## Host permission justification

Supports user-selected AI sites and custom HTTPS URLs, plus the supported OpenAI and Anthropic APIs. The extension requests access to the selected origin when the user connects. It uses that access to submit queued prompts, observe responses or generations, and capture requested outputs.

## Remote code

The 3.1.6 runtime bundles its executable JavaScript. It uses API responses as data and does not load remotely hosted extension code. Select “No, I am not using remote code” if the uploaded package matches this source.

## Data usage

Based on the current extension's features, disclose:

- Authentication information: optional API keys are held in session storage and sent to the selected provider API.
- Personal communications: the extension handles prompts and AI chat replies, which may include chat messages.
- Web history: it handles the URL of the chat or project the user connects to. It does not read the general Chrome browsing-history database.
- Website content: it reads the relevant prompt, response, and generated-media information on a connected site.

Review the other categories if your product or intended uses also handle those types of data. User-provided prompts and results can contain additional sensitive information. Google requires disclosure even when data is processed or stored locally.

The three Limited Use certifications should be selected only if each statement is true of your complete publishing and data-handling practices. Prompts are sent to the provider selected by the user, and API keys are sent to the selected API provider in API mode; do not claim that there are no third-party transfers.

## Privacy policy URL

The policy linked from the Store must accurately describe this version, including API keys, connected URLs, locally stored prompts and responses, selected AI-provider transfers, and the Flow debugger permission. Do not use the old Flow-only policy if it says API keys are not handled.

The user's PromptQueue AI website is configured as public at `https://promptqueue-ai-316.epiccherry16.chatgpt.site`. A policy page exists in the local website source at `sites/promptqueue-ai/dist/privacy.html`; its public availability and exact deployed contents could not be independently verified in this session. Confirm it loads and accurately reflects the released extension before using it in the Store.

Google guidance: https://developer.chrome.com/docs/webstore/cws-dashboard-privacy and https://developer.chrome.com/docs/webstore/program-policies/user-data-faq.
