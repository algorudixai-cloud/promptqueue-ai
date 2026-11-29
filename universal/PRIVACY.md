# BulkPromptQueue AI data handling

BulkPromptQueue AI (previously Prompt Desk) saves prompt queues, replies, connected chat/project URLs, reference names, media links, settings, execution timestamps, errors and history in chrome.storage.local on the user's computer. Storage access is restricted to trusted extension contexts. The extension sends prompts to the connected provider when the user starts the queue.

Browser mode reads the configured composer and response containers in the explicitly connected tab. Site access is requested for the selected HTTPS origin. It uses DOM interaction and does not collect passwords, cookies or authentication tokens. Website authentication remains with the website.

For Google Flow's Generate action, version 3.1.0 uses Chrome's required `debugger` permission to send mouse movement, press and release events to the connected Flow tab. The worker verifies the active queue, tab, document, project URL, composer text and button target before the action. It detaches after the action. The implementation does not enable network inspection, read browser cookies or credentials, or inspect other tabs through this API. Chrome's permission grants broader debugging capability than the commands used here and may show a debugging notice while attached.

API mode sends the user's key and prompt directly to the selected official OpenAI or Anthropic API. Keys are held in Chrome session storage and are cleared by Chrome after a browser restart or extension reload. They are excluded from local queues, exported logs and history. Other extensions with developer access and anyone with access to this Chrome profile should be treated as trusted.

Downloaded and exported files are saved using Chrome Downloads. Exports contain prompts, responses and connected URLs. HTTPS media downloads contact the media host. No extension analytics or publisher server receives queue data.

The user's provider controls its own retention and use of submitted prompts. Removing the extension clears extension storage according to Chrome's behavior. Downloaded files remain in the user's Downloads folder.

Reset clears all extension local and session storage, including prompt drafts, imported prompts, queues, history, connections, settings and API keys. It restores the panel's default controls and stops further queue submissions. Files already saved on the user's computer and generations already submitted to a provider remain. Reset creates no local history backup.

Public distribution requires an updated publisher privacy-policy URL describing this build and its browser-input permission. The earlier Flow-only policy and listing describe a narrower feature set.

