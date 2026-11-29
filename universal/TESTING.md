# Verification and compatibility

Current runtime is 3.1.6. Branding, status-color, full reset, import/display and URL-help verification date is November 29, 2026. The Flow browser-input regression results below were recorded for 3.1.0 on November 28, 2026.

The automated checks use local provider-interface fixtures. They execute the installed MV3 extension, its service worker, content adapters and Chrome APIs. Signed-in platform acceptance remains pending. The browser-access host and native desktop pipe were unavailable when last checked during the 3.1.0 repair.

## BulkPromptQueue AI branding in 3.1.6

The panel, Chrome manifest name, action title, vector mark and all four PNG icon sizes use the new brand. The exact release ZIP loads at 320- and 400-pixel widths without horizontal overflow, the logo displays, and six representative queue statuses retain their assigned colors. Screenshots are in tests/brand-empty-400.png, tests/brand-queue-400.png and tests/brand-320.png. An installed Chromium upgrade from 3.1.5 to 3.1.6 in the same folder preserved the extension ID, saved prompts, queue, history and custom folder/delay settings. The package smoke, import, reset and browser fixture checks run against the new name. These local tests do not establish live provider acceptance.

The BulkPromptQueue AI rename also has an installed-package migration check: the old default download folder is renamed while saved multiline CSV drafts, queue records and custom folders remain intact.

## Status colors in 3.1.5

The exact runtime ZIP passes the existing package smoke check. An installed-Chromium visual check renders all eight item statuses at 400 pixels: completed is green, pending is warm amber, processing phases are blue, and failed/review/skipped are red. The label and side border match. Status text remains visible, measured label contrast ranges from 5.30 to 6.49, and the panel has no horizontal overflow. See tests/status-colors.png and tests/status-colors-results.json. Queue automation is unchanged by this presentation patch; the checks below retain their recorded versions.

## Full reset in 3.1.4

The shared Node suite has 29 checks. Reset cases verify removal of all local/session records, including orphaned history and malformed state, cancelled retry alarms, caller authorization, late-callback suppression, unavailable pages, repeated reset and adapter-cleanup waiting. Installed-extension scenarios cover an empty reset, Reset during ChatGPT and Flow generation, and Reset while waiting for a prior response. The panel must show 0 prompts, empty History, no imported file or key, cleared selectors/reference fields, unchecked consent/download options and the default platform/URL/delay/retry/timeout settings. Local and session storage must remain empty after reopening. Reconnection completes two new prompts without sending the old pending prompt or overlapping generations. Additional cases cover a file read finishing after Reset, another open panel, and a late permission response to an older Connect action. See tests/reset-results.json, tests/reset-empty-prompts.png and tests/reset-button.png.

## URL connection help in 3.1.2

The exact runtime ZIP passes the existing package smoke check. A local installed-Chromium UI check confirms that the URL information button opens the copy/paste instructions, Space closes it, Enter opens it again, its expanded state follows visibility, and the typed URL stays intact. The help fits a 400-pixel panel without horizontal overflow. See tests/url-help.png. Automation and import behavior are unchanged in this patch.

## Visible prompt imports in 3.1.1

The exact installed runtime is checked for the reported 26-prompt TXT import. All 26 prompts must appear in the editable box, the counter must agree, and the visible list must be the persisted draft. Cases also cover repeated imports, edits and deletions, panel reload, clearing, BOM/CRLF/blank-line input, multiline CSV with empty paragraphs, quotes and Unicode, a literal prompt named `prompt`, invalid edits, rejected malformed/empty/over-limit files, and one-time migration of older hidden imports with typed prompts. See tests/import-results.json and tests/imported-prompts.png.

The broad browser suite additionally submits the visible multiline CSV list through the real worker and verifies exactly one provider-fixture submission per CSV row. The shared Node suite verifies the no-header CSV editor parser alongside its existing policy and worker checks.

## Flow automatic Generate

The 3.0.6 runtime reproduces the reported filled-composer / unconfirmed-Generate symptom on a fixture that requires a trusted pointer sequence. Its ordinary DOM click is rejected, the next item stays pending, and a browser mouse click on the same draft starts generation. See tests/flow-input-reproduction.json. This is a reproduction of the missing input case, not proof of the account's exact internal implementation.

The 3.1.0 installed-runtime suite uses the real `chrome.debugger` API to generate mouse input. All nine scenarios pass. Eight complete three-prompt queues with exactly three trusted clicks, three captured outputs, no sparkle-button clicks and no generation overlap. The final scenario deliberately ignores Generate and verifies review, one click and the next prompt still pending.

The scenarios are trusted-pointer-only input, an unrelated sparkle control before the arrow, blur-committed editor state, a rebuilt editor, an SVG arrow, delayed button enablement, delayed submission acceptance, Retry/Resume of a saved matching draft, and an unconfirmed Generate action. Diagnostic exports are checked for browser-input method, acceptance state and exclusion of prompt text and project IDs. See tests/flow-send-results.json.

The 31 Flow adapter contract cases cover current and legacy composers, image/video settings, exact/ambiguous/missing reference names, Frames and Ingredients, model selection, multiple and partial outputs, visible failures, Agent mode, existing drafts and tiles, duplicate operations, pause before submission, arrow selection, remounted controls, covered targets and submission acceptance. These adapter-only cases stub the browser-input transport with a DOM click. They are supplemented by the installed-runtime tests above, which exercise actual Chrome mouse input.

## Worker, provider and browser checks

The Node suite has 29 passing checks. They cover URL/thread validation, quoted multiline CSV, provider request/response formats, session-only API keys, Retry-After, pause/resume/stop/reset, uncertain results, recovered documents and downloads, GPT response observation, and Flow browser-input security and recovery. Flow tests validate tab/document/frame/operation binding, phase restrictions, persistence before pressing, duplicate suppression, changed targets, attachment conflicts, transport failures, detach/release cleanup, already-started generations and a fresh operation after explicit Retry.

The broad installed-extension suite runs two sequential replies on each of seven chat profiles and two Flow generations. It also checks draft preservation, Skip, Pause, panel closure, Resume, reload without replay, quoted CSV import, history, TXT/JSON exports and real Chrome Downloads of Flow media. See tests/browser-results.json.

The exact release ZIP passes a separate smoke test with optional site access ungranted. The required debugger permission is present, the worker and panel load without page errors, GPT defaults to Browser tab, Start is disabled before connection, and the 400-pixel panel has no horizontal overflow. See tests/package-results.json and tests/panel-400.png.

Earlier GPT-specific regression reports retain their original tested version. They cover temporary conversation IDs, image-only outputs, collapsed and rebuilt user bubbles, holding while Stop streaming is visible and resuming observation without resending. See tests/temporary-route-results.json, tests/image-results.json and tests/hold-results.json. GPT automation logic is unchanged by 3.1.0.

## Test environment

Playwright intercepts provider traffic and serves the fixtures under provider origins in isolated Chromium profiles. The real extension worker, panel, Chrome storage, debugger mouse-input API and Downloads API execute. No real prompt is sent to a provider.

Headless Chrome cannot answer optional-host permission dialogs. The temporary test copy pregrants the test origin and replaces the panel's permission request with a permission-contains check. The shipped manifest keeps HTTPS site access optional and requests only the connected origin at runtime. `debugger` is a required extension permission. The exact-package smoke test makes no manifest changes. Interactive install/upgrade prompts and Chrome's visible debugging notice remain manual acceptance items.

## Reproduce

Run from the workspace root with Node.js 22 or newer and Python Playwright with Chromium installed.

```powershell
node --test --test-isolation=none universal/tests/policy.cjs universal/tests/worker.cjs universal/tests/api.cjs
python universal/package.py
python universal/tests/imports.py
python universal/tests/reset.py
python universal/tests/flow_contracts.py
python universal/tests/flow_send.py
python universal/tests/browser.py
python universal/tests/package_smoke.py
```

To reproduce the earlier click failure, keep dist/prompt-desk-3.0.6.zip and run `python universal/tests/flow_send.py --verify-untrusted`. From the extracted source ZIP, omit the leading universal/ from script paths. The package builder writes artifacts into the parent dist folder.

## Platform coverage

| Platform | Implemented connection | Local verification | Signed-in acceptance |
|---|---|---|---|
| Google Flow | Current and legacy composers, images/videos, references, settings, browser-input Generate | 31 contracts, 9 installed input scenarios, queue/media checks | Pending |
| GPT / ChatGPT | Browser profile and official API | Provider/queue tests, browser replies, prior image and response-hold regressions | Pending |
| Claude | Official Messages API and browser profile | Provider-format tests and browser replies | Pending |
| Gemini, Grok, DeepSeek, Perplexity | Browser profiles | Two sequential replies per profile | Pending |
| Custom HTTPS site | Manual selectors, semantic fallback, Enter option | Two sequential replies and queue recovery/export checks | Site-specific |

## Acceptance before public production release

For each signed-in account, connect a permitted test conversation or Flow project, run two harmless prompts and verify that each output fully completes before the next send. For Flow, approve the added debugger permission, observe the debugging notice and confirm automatic Generate on the actual interface. Test real images/videos, existing drafts and generations, references, settings, downloads, Pause/Resume, page refresh and unexpected navigation. Check that uncertain sends are never silently replayed.

For API mode, use a real key and account-enabled model locally, confirm completion and rate-limit behavior, and inspect exported data. Long API requests can become uncertain if Chrome terminates the worker. The queue requires review in that case.

## Conditional features

- Account, model, language, region and UI rollout differences require live checks. Manual selectors are available for compatible chat DOM layouts.
- Shadow DOM or cross-origin iframe composers, canvas-only outputs and missing completion signals need a dedicated adapter. Quietness alone does not prove completion.
- Flow's browser input requires the debugger permission and an available debugger attachment. Close a conflicting DevTools/debugger session on the connected tab.
- Switching to another conversation or project pauses processing. Reloading an in-flight page can require review.
- Media downloads depend on accessible HTTPS URLs or page-local blobs up to 24 MB. Protected media, expired links, large blobs and provider-only download menus require the site's download control.
- API prompts are independent text requests. API image/video endpoints, tools, attachments and multi-turn API context are outside this build.
- Login, CAPTCHA, quota and usage restrictions require the normal provider workflow. Browser automation requires permission under the applicable provider agreement.

The build is an installable release candidate with local verification. It has not been verified against a signed-in live Google Flow account in this session.
