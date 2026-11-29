# URL connection help in 3.1.2

An information button now appears beside Chat or project URL. Click it to show or hide this instruction:

> If the link doesn't work, open the AI website in your browser and sign in. Open your chat or project, copy the full URL from the address bar, paste it here, then click Connect.

The button supports mouse and keyboard input, has an accessible name and exposes its expanded state. The tip appears below the URL field and wraps within the side panel.

Extract `prompt-desk-3.1.2.zip` over the same unpacked extension folder, reload Prompt Desk at `chrome://extensions`, and reopen the panel. The header should show **v3.1.2**. Wait for any submitted generation to finish before reloading. Before a new queue, refresh the provider page and reconnect its URL.

This patch retains the imported-prompt display fix and Flow automatic submission. It adds no permissions.
