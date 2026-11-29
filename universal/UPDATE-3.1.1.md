# Visible prompt imports in 3.1.1

Older versions stored file imports in a separate list. The counter included that list and the visible text box stayed blank. Version 3.1.1 places imported prompts directly in the box. The displayed list is also the source for Start queue, so editing or deleting a prompt changes what will run and does not add a second hidden copy.

New files append to the current visible list. Clear prompts clears the complete draft. The list, edits and format are saved locally. On first opening the updated panel, any older hidden imports are moved into the box once, followed by previously typed prompts in their original queue order.

TXT and single-line CSV prompts appear one per line. Multiline CSV prompts appear as quoted CSV rows so embedded newlines, empty paragraphs and double quotes can be preserved. The label and short hint change to explain this format. Invalid CSV edits show an error and disable Start. Failed imports leave the existing visible draft intact.

## Update

1. Wait for the current queue to finish, or pause it and wait for any submitted generation to finish before replacing files.
2. Extract `prompt-desk-3.1.1.zip` over the same unpacked extension folder.
3. Open `chrome://extensions` and reload Prompt Desk.
4. Reopen the panel and confirm **v3.1.1**. Previously saved imported prompts will appear in the box automatically.
5. Before starting the next queue, refresh the provider page and reconnect its URL.

Existing active queue items are stored separately and are not rewritten by the import migration. The Flow Generate implementation from 3.1.0 is retained. This update adds no permissions.

## Checks

The installed-extension import checks cover the reported 26-prompt case, editing, repeated import, reload, clearing, TXT encoding/line endings, multiline CSV, rejected imports and older saved drafts. The existing worker/API/policy suite and installed browser suite are also run, including actual sequential submission of the displayed CSV rows and Flow media downloads. Tests use local fixtures and isolated Chrome storage.
