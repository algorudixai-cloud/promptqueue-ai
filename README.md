# BulkPromptQueue AI

BulkPromptQueue AI is a Chrome extension for running prompts in a queue. You can
paste prompts or import them from a file, connect a supported AI site, and
follow each item as it is processed. The extension also supports saved queues,
response exports, and downloads where the connected site makes media available.

This repository contains the **3.1.7 source**. The current public Chrome Web
Store listing is **PromptQueue AI 3.1.6**. The renamed BulkPromptQueue AI 3.1.7
package must be submitted and approved before it replaces the public release.

## Links

- [Project website](https://bulkpromptqueue-ai-316.epiccherry16.chatgpt.site/)
- [Chrome Web Store listing](https://chromewebstore.google.com/detail/flow-batch-studio/ghflheicilkbiifaidnfcpiijdmgfekd)
- [Privacy policy](https://algorudixai-cloud.github.io/flow-batch-studio-privacy/)
- Support: algorudixai@gmail.com
- [Version 3.1.6 user manual](docs/BulkPromptQueue-AI-User-Manual-3.1.6.pdf)
- [Promotional video](website/dist/assets/bulkpromptqueue-promo.mp4)

The user manual and promotional video describe version 3.1.6. The video uses
simulated AI responses.

## Contents

| Path | Contents |
| --- | --- |
| [universal/](universal/) | Extension source, Manifest V3 configuration, adapters, packaging, documentation, and tests |
| [website/](website/) | Source and assets for the project website |
| [docs/](docs/) | User manual, store privacy guidance, promotional text, and historical research notes |
| [examples/](examples/) | Example prompts and reference mapping |
| [assets/brand/](assets/brand/) | Logo and promotional images |
| [privacy-policy/](privacy-policy/) | Source for the public privacy page |

## Install the source for development

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** and select **Load unpacked**.
4. Select the `universal` folder, which contains `manifest.json`.

To install the currently published release, use the Chrome Web Store link
above. It is a different version from the source in this repository.

## Use version 3.1.7

1. Open a compatible AI chat or a Flow project and sign in to the service.
2. Open the extension's side panel and connect the chat or project URL.
3. Paste prompts or import a TXT or CSV file.
4. Start the queue and review progress. A queue can pause when a submission
   or response cannot be confirmed.

Availability varies with the platform and its interface. Custom sites may
require manual selectors. Follow the provider's terms, usage restrictions, and
account requirements. See [the detailed extension guide](universal/README.md)
and [test notes](universal/TESTING.md) for setup, permissions, and limitations.

## Development

The extension has no runtime build dependency. Node.js 22 or newer and Python
with Playwright and Chromium are used for the automated checks.

To create a complete delivery ZIP containing the Chrome Web Store package,
listing images, promotional video and user guide, run:

```powershell
python scripts/build_release_bundle.py
```

Extract the complete delivery ZIP first. Upload the inner extension ZIP to the
Store's Package tab and add the images and YouTube video link separately in the
Store listing. The video and guide demonstrate version 3.1.6; version 3.1.7
keeps the same workflow.

```powershell
node --test --test-isolation=none universal/tests/policy.cjs universal/tests/worker.cjs universal/tests/api.cjs
python universal/package.py
python universal/tests/imports.py
python universal/tests/reset.py
python universal/tests/flow_contracts.py
python universal/tests/flow_send.py
python universal/tests/browser.py
```

The browser tests use local fixtures. The saved test reports do not establish
compatibility with every signed-in account or future provider interface.

## Privacy

Prompts, queue state, responses, and settings are stored in the user's Chrome
profile. Prompts are sent to the service the user connects. Optional API keys
are kept in session storage and sent to the selected provider API. See the
[privacy policy](https://algorudixai-cloud.github.io/flow-batch-studio-privacy/)
for details.

## Source and reuse

The source is available in this repository for inspection. No open-source
license has been specified for the extension. Its development included
analysis of an existing third-party extension; confirm the applicable rights
and permissions before reusing or licensing any third-party material. The
original downloaded package and local machine data are not included.
