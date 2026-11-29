# BulkPromptQueue AI

BulkPromptQueue AI 3.1.7 is a Manifest V3 Chrome extension for sequential bulk prompt queues. It includes Google Flow media automation and browser adapters for ChatGPT, Claude, Gemini, Grok, DeepSeek, Perplexity and custom HTTPS sites. It was previously named Prompt Desk.

## Install

1. Extract `bulkpromptqueue-ai-3.1.7.zip` into a permanent folder.
2. Open `chrome://extensions`.
3. Turn on Developer mode.
4. Click Load unpacked and select the extracted folder containing manifest.json.
5. Enable the extension and approve its required permissions if Chrome asks. Version 3.1.0 adds `debugger` for Flow's browser-level mouse input. Chrome may display a debugging notice while a click is being sent.
6. Pin BulkPromptQueue AI in Chrome. Click its toolbar button to open the panel.

Chrome loads an unpacked folder. To distribute through Add to Chrome, submit the runtime ZIP through your Chrome Web Store developer account and complete Google's review.

To update an existing unpacked Prompt Desk installation, extract the new ZIP over the **same folder**, then reload it at `chrome://extensions`. Chrome will show the new name and icon. This keeps the extension's existing local data when the extension ID stays the same. Wait for any active generation before reloading. See UPDATE-3.1.6.md.

## Run

1. Open a signed-in AI chat or Flow project.
2. Choose its platform and paste the complete URL into BulkPromptQueue AI.
3. For a browser connection, verify that your agreement permits automation and response capture. Click Connect and allow access to that site when Chrome asks.
4. Paste one prompt per line or import TXT/CSV.
5. Click Start queue.

Queue rows use colored status labels and side borders. Completed is green, pending is amber, processing is blue, and failed/review/skipped is red. Status text remains visible for every item. See UPDATE-3.1.5.md.

Click the information button beside Chat or project URL for help copying the complete address from an open chat or project into the extension when a link does not work.

Reset at the bottom of Troubleshooting clears all saved extension data and restores default settings. It removes imported and typed prompts, queues, history, connections, reference maps, custom selectors and API keys. The panel returns to 0 prompts, empty History, Google Flow and the default queue controls. Files on your computer and generations already submitted to the provider remain. Check an existing generation before submitting it again. See UPDATE-3.1.4.md.

Imported TXT and CSV prompts appear immediately in the editable Prompts box. New imports append to the visible list, and the counter and Start queue use that same list. Clear prompts clears the complete visible draft. The list and edits persist after closing the panel. Saved imports from older versions are moved into the box automatically without adding a second copy.

CSV files with multiline prompts use a quoted CSV row per prompt in the box. Keep the quotes when editing to preserve embedded line breaks and paragraph spacing. The label and hint indicate this format. CSV quoting errors are shown and Start stays disabled until they are corrected. See UPDATE-3.1.1.md.

GPT defaults to Browser tab and uses the signed-in ChatGPT website. Existing saved connection-method preferences remain available. Claude defaults to its provider API. API mode remains available for GPT and Claude. For API mode, enter a model ID available to your account and your own API key in the extension panel. API keys stay in Chrome session storage and must be entered again after restarting Chrome. API runs use separate provider billing and independent prompts.

Browser controls let you supply unique CSS selectors for the input, Send, Busy/Stop, assistant reply and completed-reply marker. Select Enter only when your site's editor supports keyboard submission. Test with a small queue first. Completion requires a newly added assistant reply and either an observed Busy/Stop cycle or an explicit completion marker, followed by a stable output. An unsupported completion contract pauses on timeout for review.

For ChatGPT, conversation-turn sections also capture image replies without an assistant role. Loaded image previews with an idle voice composer, or final response action buttons, provide additional completion signals. Pending images and visible progress controls keep the queue waiting.

Pause prevents the next send and continues observing an already submitted response. Stop skips remaining pending prompts and lets an already submitted response finish. For a GPT browser prompt in review, Resume watches its existing response, captures the result and continues the queue. The review row offers Skip. Failed preparations and other platform review items retain Retry controls.

ChatGPT keeps waiting while the current user bubble is rebuilt and recognizes Stop streaming as an active generation. See UPDATE-3.0.5.md for response observation after an earlier continuity error.

## Flow

Use `https://flow.google.com/project/YOUR_PROJECT_ID`. Open a project from [Flow](https://flow.google.com/) to obtain its actual ID. Localized legacy Labs Flow projects are also recognized.

The Flow adapter supports image and video outputs, exact reference-asset names, Frames/Ingredients, model selection, output count, aspect ratio and duration where those controls are present. Keep project settings is the default. Existing reference assets must already be uploaded to the project.

Start queue commits the prompt, locates Flow's Generate arrow and sends browser-level mouse input through Chrome's debugger API. This replaces the ordinary scripted click that can leave a draft unsent. The worker attaches only to the connected Flow project tab, validates its document, prompt and arrow target, records the possible submission before pressing, and detaches immediately after the mouse action. The code uses only mouse-input protocol commands. It confirms a UI start signal and waits for completed outputs before sending the next prompt.

The required `debugger` permission is broad at the Chrome API level. This implementation scopes its use to Flow's Generate action and does not enable network inspection or read credentials. Chrome does not permit this permission to be optional. Close DevTools or another debugger on the connected tab if Chrome reports an attachment conflict. See UPDATE-3.1.0.md for upgrade steps and recovery of an earlier unsent draft.

Reference-map example for the first and third prompts

```json
{"1":["hero_face"],"3":["start.png","end.png"]}
```

## Persistence and exports

Queues, responses, settings and execution events are stored locally in this Chrome profile. Closing the side panel leaves the worker and page adapter running. Reloading a page after submission creates a review item when the outcome is uncertain. Reconnect to the saved conversation, resolve the item, and Resume.

History contains previous runs after a new queue begins. Responses exports readable TXT. Execution log exports full JSON including prompt text, responses, media URLs, timestamps and queue events. Treat these files as your conversation data.

Generated media is captured from the new reply or Flow tiles. Downloads work for accessible HTTPS media and page-local blobs up to 24 MB. Large blobs, protected media, expired URLs, canvas rendering and platform-specific download menus require the platform's own download control.

## Files

- `manifest.json` declares the worker, side panel, browser-input permission and optional HTTPS access.
- `worker.js` persists and coordinates the queue, permissions-scoped connections, recovery and downloads.
- `platforms.js` defines routes, selector profiles and CSV parsing.
- `chat.js` handles visible browser composers and completion observation.
- `api.js` implements GPT and Claude provider API calls.
- `flow/` contains the repaired Angular/ProseMirror and legacy Flow adapter.
- `panel.html`, `panel.css`, `panel.js` provide the interface.
- `icons/promptqueue.svg` is the vector logo; `render_icons.py` renders Chrome's PNG icon sizes using Chromium.
- `tests/` contains reproducible automated checks and their results.
- `TESTING.md` describes verified coverage and outstanding live checks.
- `PRIVACY.md` describes the new data handling.

## Reproduce checks

Install Python Playwright and Chromium, and use Node.js 22 or newer.

```powershell
python -m pip install playwright
python -m playwright install chromium
node --test --test-isolation=none universal/tests/policy.cjs
python universal/package.py
python universal/tests/imports.py
python universal/tests/reset.py
python universal/tests/browser.py
```

Run from the workspace root. See TESTING.md for API checks and test harness permissions.

## Platform agreements

Consumer terms may restrict automated access or output extraction. Browser mode requires permission under your provider agreement. GPT and Claude offer official API paths for automation. The extension pauses on observed quota, authentication, rate-limit and platform errors. It does not work around CAPTCHA or access controls. [OpenAI terms](https://openai.com/policies/terms-of-use/), [Claude API](https://platform.claude.com/docs/en/api/messages/create)

## Release status

The runtime and complete source ZIPs are installable deliverables. Public-platform, signed-in acceptance testing is pending because this session's browser and desktop connection services were unavailable. Local adapter fixtures verify the queue contracts described in TESTING.md. Current selectors require verification against each account rollout before a public production release.







