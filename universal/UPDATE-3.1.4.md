# Full reset to defaults in 3.1.4

Reset now clears all extension data and restores default settings. It replaces the earlier reset behavior that kept prompts and history.

Reset removes imported and typed prompts, pending and completed queues, responses, execution history, saved connections, reference maps, custom selectors, preferences and session API keys. All extension local and session storage is cleared, including older history records that are no longer listed. It does not save a history backup.

The panel returns to 0 prompts, empty History and an empty file selector. Google Flow is the default platform, the URL is https://flow.google.com/, and the default queue settings are a 5-second delay, 2 retries and a 600-second timeout. Consent, downloads and reference consistency are unchecked. Model, reference and selector fields are cleared.

The reset button's description states these effects before it is clicked. The success message confirms that saved extension data has been cleared. Other open panels update to the same defaults. An older file read, permission response or queued draft save cannot repopulate the reset panel.

The live queue and pending retry are stopped. Page adapters receive the existing cancellation signal, and late results cannot restore a deleted run or change a new one. A generation already submitted to a provider may still finish. Source files, downloaded files and provider-side conversations or media remain on their respective systems.

## Update

Extract `prompt-desk-3.1.4.zip` over the same unpacked extension folder, reload Prompt Desk at `chrome://extensions`, and reopen the panel. Confirm **v3.1.4**, then click Reset to clear the existing saved data. Installing this update alone preserves data until Reset is clicked. Wait for any submitted generation to finish before reloading the extension, then refresh the provider page and reconnect before a new queue.

## Verification

The worker suite checks complete deletion, old/orphaned records, malformed state, repeated reset, inaccessible pages, caller authorization and stale callbacks. Installed-Chromium fixtures check cleared fields and default controls, empty storage after reopening, cancellation during generation, successful reconnection, late file reads, multiple panels and late connection permission replies. See TESTING.md and tests/reset-results.json. These are isolated local tests.
