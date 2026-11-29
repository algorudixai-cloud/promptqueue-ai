# Reverse engineering findings

Research date: November 28, 2026 (user timezone: Asia/Calcutta).

## Original artifact

- Store: https://chromewebstore.google.com/detail/bulk-image-generator-for/cmgigbjkfiangkfiikhlangiibokojlo
- Package: version 1.0.1, Manifest V3; downloaded from Google's official CRX update service.
- Original SHA-256: `41be4bf7d4ef91b8167d9bea4c851af7c103ed7b959127b7383e595fa79a19d4`.
- Source files: `content.js`, `selectors.js`, `background/service-worker.js`, and `sidepanel/sidepanel.{html,css,js}`. These were readable JavaScript, not an obfuscated binary.
- The source contains multilingual UI, TXT import, randomized delays, downloads and serial filenames, underscore-name project asset matching, queue stop/continue and a preview generation-settings panel.
- Despite the listing's broader wording, the package's reference path searches already uploaded project assets. It does not upload selected local reference files itself.

## Verified platform facts and evidence

1. Opening https://labs.google/fx/tools/flow redirected to https://flow.google.com/ during research. Google's current public Flow shell has `<base href="https://flow.google.com/">` and identifies its product as `AiSandboxAngularFrontend`.
2. The migrated project route is `https://flow.google.com/project/<id>`. A bare `/project/` is missing an identifier. The repair links to the homepage instead of trying to invent an ID.
3. The public Flow driver project's authored source and recorded recon provide structural contracts for the migrated UI: `flow-prompt-box`, editable content, `.settings-trigger-button`, `.cdk-overlay-pane flow-prompt-box-settings`, radiogroups/radios, `mat-icon` ligatures, `flow-add-menu-popover-content`, `button.asset-item[role=option]`, `button.detail-add-to-prompt-btn`, `button.empty-chip`, `button.chip-container`, and `flow-image-tile`/`flow-video-tile`.
4. The driver's migration notes identify Angular/ProseMirror and a different backend wire protocol. This repair uses normal DOM input and one normal click. It does not replay undocumented RPCs, scrape credentials, fake trusted events, invoke React fibers or bypass reCAPTCHA.

Sources:

- Flow entry: https://flow.google.com/
- Google Labs product directory: https://labs.google/
- Google's image documentation, linked from Flow Help: https://support.google.com/flow/
- Google's standard video workflow: https://support.google.com/flow/answer/16353334?hl=en
- Authored driver source: https://github.com/ffroliva/gflow-cli/blob/develop/src/gflow_cli/api/transports/migrated_composer.py
- Authored selector definitions: https://github.com/ffroliva/gflow-cli/blob/develop/src/gflow_cli/api/transports/_mc_common.py
- Recorded image-mode recon: https://github.com/ffroliva/gflow-cli/blob/develop/docs/superpowers/spikes/2026-09-07-migrated-composer-has-an-image-mode.md
- Recorded frame/picker recon: https://github.com/ffroliva/gflow-cli/blob/develop/docs/superpowers/spikes/2026-09-05-migrated-frames-attach.md

The public driver was read as interface evidence; its implementation was not copied into the extension. Its source and recon are account-specific measurements, not a guarantee about every current rollout. No authenticated Google page was accessible in this session.

## Defects fixed

| Original defect | Repair |
|---|---|
| Host permission and content-script matches only cover Labs | Both the migrated Flow host and legacy Labs path |
| Panel rejects the migrated URL | URL parsing checks HTTPS, exact host and project ID; localized legacy routes supported |
| Six help links point to bare `/project/` | Homepage links; installation guide explains real project routes |
| Prompt discovery assumes Slate; generic textarea fallback may be hidden | Structural Angular composer + ProseMirror/Slate/textarea handling; visible controls only |
| Submit discovery prefers `<i class=google-symbols>` | Composer-scoped `mat-icon` and semantic control discovery |
| React-fiber traversal, fake `isTrusted`, repeated synthetic click paths | One native `button.click()` after verified editor text and enabled control |
| Validation errors deliberately hidden | Errors remain visible and pause the queue |
| Queue lives inside the side panel | Stored queue, operation IDs, background coordination and page heartbeat |
| Message failure can cause repeated submissions | Durable pre-click checkpoint; ambiguous outcomes require explicit user resolution |
| Failed references are ignored; picker may choose the first unrelated result | Exact unique names required; attachment verified; failures block submission |
| Download “success” means only Chrome accepted a request | Download IDs and completion/interruption events are tracked, with bounded retry |
| Install/uninstall opens a third-party promotion | Removed install/uninstall redirects and rating promotion |

The original HTML/CSS, icons, translations and preference controls are retained. Content automation, shared route/queue policy and service worker coordination are replaced. No publisher signing key or Web Store release was changed.

## Limits

The adapter intentionally stops on unsupported or ambiguous controls. English semantic fallbacks are included, while Angular structural selectors avoid translated labels where possible. Full localization and every account/model combination require live verification. Flow may require a real user gesture or additional account action in a future rollout; this build reports that failure rather than simulating trusted input or bypassing protections.

