# Reset recovery in 3.1.3

A Reset button is available at the bottom of the side panel under Troubleshooting. Use it when the queue, connection or page adapter is stuck.

Reset stops further submissions and pending retries, disconnects the extension, asks the page adapter to stop its automation, and saves the current queue in History. It preserves the visible prompt draft, settings, earlier history and downloaded files. It also clears session API keys, so API connections require entering their key again.

Submitted or possibly submitted prompts are marked for review in the archived snapshot. Pending prompts are skipped. Completed outputs remain in History. Late callbacks from the stopped operation cannot restart the queue or modify a new run. A page adapter still releasing its cancelled task is given time to finish before a new task is delivered, without consuming submission retries.

Reset does not click the provider's Stop button or reload its page. A generation already sent may finish on the website. Inspect its output before submitting the same prompt again. The archived History entry is a snapshot at reset time, so later provider results and ongoing Chrome downloads should be checked on the website or in Chrome Downloads.

To continue, reconnect the chat or project URL, review the prompt list, and click Start queue. Reset can also be used before a connection is established or when the old tab is unavailable.

## Update

Extract `prompt-desk-3.1.3.zip` over the same unpacked extension folder, reload Prompt Desk at `chrome://extensions`, and reopen the panel. The header should show **v3.1.3**. Wait for any submitted generation to finish before reloading the extension. Refresh the provider page and reconnect after installing the update.

This version retains the imported-prompt display and URL information button. It adds no permissions.

## Verification

Worker tests cover preserved drafts/history/results, archived uncertain submissions, cancelled alarms, cleared connection and session keys, stale callbacks, repeated resets, unavailable pages, caller authorization and reconnection during adapter cleanup. Installed-Chromium fixtures exercise Reset during ChatGPT and Flow generation and while waiting for a prior ChatGPT response, followed by reconnecting and completing a fresh queue without overlap or sending the old pending prompt. These are local interface tests, not signed-in platform acceptance checks. See TESTING.md and tests/reset-results.json.
