# Automatic Flow Generate

Version 3.0.6 fixes a Flow submit selector that could choose a sparkle control before the send arrow. The earlier selector searched for arrow_forward, send and auto_awesome together and selected the first matching button in DOM order. A layout with the sparkle control first left the prompt filled while the queue waited for outputs.

The new selector prioritizes a unique send arrow inside the composer. It also supports SVG icon attributes, Material Symbols variants and semantic Generate/Send controls. Agent, settings and switch controls are excluded.

The adapter focuses and blurs the editor to commit its value, waits for Generate to become enabled, focuses the button, and rechecks the current editor, queued text, project, button and hit target before clicking. Rebuilt editor and button elements are supported.

After one click, the item stays in submitting until Flow shows a start signal such as a generation card, a cleared composer or a busy Generate control. It then observes generation and complete media before dispatching the next prompt. An unconfirmed action enters review after the acceptance budget. Explicit Retry controls the next attempt.

The reference driver's current selector documentation identifies the classic migrated submit control by its arrow_forward icon. This update uses normal DOM focus and click handling. [Selector documentation](https://github.com/ffroliva/gflow-cli/blob/develop/src/gflow_cli/api/transports/_mc_common.py)

## Use

1. Replace files in the same unpacked extension folder with the 3.0.6 runtime ZIP contents.
2. Reload Prompt Desk at chrome://extensions and refresh the Flow project.
3. Confirm the panel header shows v3.0.6.
4. Connect the complete current project URL.
5. Add/import the prompts and click Start queue.

Start fills and submits prompt 1 automatically. After its generation finishes, the extension sends prompt 2 and continues the queue. The extension activates Generate for each queued prompt.

## Recover the earlier unsent draft

Reconnecting the refreshed project checks an old active queue immediately. An operation whose old document disappeared becomes review because its previous outcome is uncertain.

For the earlier item that remained in the composer and produced no generation, select Retry on that row, confirm the explicit retry, then Resume. The extension can reuse an exact matching draft and submit it. Different drafts remain protected.

If the earlier item has already generated its output, use Skip to continue with the remaining prompts.

## Diagnostics

Download diagnostics now supports Flow. It reports composer/editor presence, closed-vocabulary control icons, selected Generate control, enabled/hit-test state, generation-card counts and the last click/acceptance state. Prompt text, reference names, media URLs and project identifiers are excluded from the diagnostic payload.

## Verification

The previous 3.0.5 runtime reproduces the selector failure with a sparkle control before the arrow. It inserts the first prompt and clicks the sparkle control once. Generate has zero activations.

The current installed-runtime scenarios send three prompts automatically with exactly one native Generate activation per prompt and zero overlapping generations. Cases cover the sparkle-first layout, blur-committed state, rebuilt editors, SVG arrows, delayed button enablement and delayed UI acceptance. A missing acceptance scenario confirms that the next prompt remains pending after one click.

The saved-draft recovery case checks explicit Retry/Resume followed by automatic submission of all three prompts.

Thirty-one Flow adapter cases pass, including references, Frames/Ingredients, model settings, output counts, old tiles, incomplete outputs, visible validation errors, covered/ambiguous controls, matching-draft reuse, busy Generate state and replacement editor/button nodes.

The shared policy/API/worker suite has 14 passing cases, including refreshed-document recovery without replay. The full installed multi-platform browser suite covers queue controls, exports and actual Chrome media downloads.

These are isolated Chromium tests with intercepted provider pages and test-origin access pregranted. Signed-in account verification is pending because the browser access host and native desktop pipe are unavailable in this session. See tests/flow-send-results.json, tests/flow-send-reproduction.json and tests/flow-recovery-results.json.

## Reproduce

Run from the workspace root

```powershell
python universal/package.py
python universal/tests/flow_contracts.py
python universal/tests/flow_send.py
node --test --test-isolation=none universal/tests/policy.cjs universal/tests/worker.cjs universal/tests/api.cjs
```

The optional --verify-old flag requires dist/prompt-desk-3.0.5.zip. The --recovery-only flag runs the saved-draft recovery case.

