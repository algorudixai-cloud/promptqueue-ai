# BulkPromptQueue AI branding in 3.1.6

The extension is now called BulkPromptQueue AI. The panel and Chrome extension icons use a vector recreation of the supplied purple queue mark with its mint arrow. The panel has a dark header and a neutral light workspace with restrained violet controls. The colored queue statuses, URL information, imports and full Reset remain available.

The default download folder and new diagnostics/export files use the BulkPromptQueue AI name. The previous default folder is updated to the new name; custom folder preferences stay in effect. Reset restores the new default. Saved queues, prompts, settings and history use the existing storage keys.

## Update an unpacked installation

1. Wait for the current generation to finish.
2. Extract `promptqueue-ai-3.1.6.zip` over the **same unpacked extension folder** used by Prompt Desk.
3. Open `chrome://extensions` and reload the extension. It will appear as **BulkPromptQueue AI** with the purple icon. Confirm the panel shows **v3.1.6**.
4. Refresh the provider page and reconnect before starting a queue.

Replacing files in the same folder keeps the unpacked extension ID and its existing local data. Loading a separate folder creates a separate extension with separate storage. Installing the update does not trigger Reset. No new permissions were added.

The vector source is `icons/promptqueue.svg`. To regenerate Chrome's PNG icons from the vector, install Python Playwright and its Chromium browser and run `python universal/render_icons.py` from the workspace root. Package with `python universal/package.py`.
