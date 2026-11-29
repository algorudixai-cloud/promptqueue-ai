# Queue continuation fix in 3.0.1

ChatGPT can change the URL from its homepage into a saved conversation after submission. Chrome may also report the original document URL in content-message sender metadata after a history update. Version 3.0.0 rejected those legitimate transitions and could pause before the next prompt.

Version 3.0.1 uses the current document location from the bound content adapter, persists the conversation URL at checkpoints, accepts matching-thread query changes and supported custom-GPT conversation routes, and recovers the specific pre-submission URL failure when Resume is clicked. Changes to a different existing conversation still pause.

Three installed Chromium regression scenarios pass with local fixtures. Each completed two prompts with exactly two sends and no overlap.

- New conversation URL appears after submission.
- New conversation URL appears after Connect and before Start.
- A saved 3.0.0 queue with the reported URL error resumes.

The Node policy/API/worker suite now has 10 passing tests. Live signed-in acceptance remains pending.

## Update while keeping your queue

1. Extract the 3.0.1 runtime ZIP.
2. Copy its files over the files in the same folder you previously selected with Load unpacked.
3. Open chrome://extensions and click Reload on Prompt Desk.
4. Refresh your ChatGPT conversation tab.
5. Paste its current complete URL into Prompt Desk and click Connect.
6. If prompt 1 has already generated its image, click Skip on that prompt.
7. Click Resume.

Using the same unpacked extension folder keeps the extension identity and locally saved queue. A separately installed copy can have separate storage.

