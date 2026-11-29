# Queue status colors in 3.1.5

Each prompt row now has a colored status label and matching side border:

- Completed: green.
- Pending: warm amber/yellow.
- Processing (preparing, submitting or waiting): blue.
- Failed, review required or skipped: red.

Prompt text stays readable in the normal text color. Status names remain visible, so the queue can be understood without relying on color alone. Error details use the row's red color.

Extract `prompt-desk-3.1.5.zip` over the same unpacked extension folder, reload Prompt Desk at `chrome://extensions`, and reopen the panel. Confirm **v3.1.5**. Wait for any submitted generation to finish before updating, then refresh the provider page and reconnect before starting a new queue.

This patch changes queue presentation. The full reset, visible imports, URL help and automation behavior from 3.1.4 are retained. It adds no permissions.
