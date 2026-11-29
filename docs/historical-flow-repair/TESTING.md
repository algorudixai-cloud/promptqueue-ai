# Test scope

Final local verification, November 28, 2026: **15 JavaScript tests passed, 18 browser contract tests passed, and the real MV3 smoke scenario passed**. The smoke scenario exercised TXT import and Start through the panel, completed two prompts after closing the panel, restored the saved state, and verified a separate blob download's completed state, PNG bytes, numbered filename and output folder. No panel JavaScript errors were observed. JavaScript syntax checks also passed.

**Authenticated live Flow acceptance is pending.** The results above do not certify Google's current signed-in UI or backend.

Public-release follow-up: the user reported the repair working and requested public distribution. Version 2.0.1 adds a defensive null check to download filename correlation; the release uses a separate root-manifest Web Store ZIP. Publication status is recorded in `store/release-status.json`; a prepared archive is not a live listing.

There are four verification layers:

1. `tests/core.test.cjs`: exact origin and route parsing, localized legacy paths, input validation, Unicode references, path safety, retry policy and media identity.
2. `tests/worker.test.cjs`: serialized queue updates, persistent tasks, pause/continue, duplicate result handling, pre-submit retries, uncertain outcomes, tab disconnects, sender validation and download filename handling. Chrome APIs are modeled by an in-memory harness.
3. `tests/browser_tests.py`: real headless Chromium running a simulated Flow DOM with the migrated component/ARIA contracts and a legacy editable fixture. Tests prompt insertion, one-click submission, multiple outputs, references, settings, video classification, errors, partial results, duplicate delivery and pause.
4. `tests/extension_smoke.py`: loads the actual MV3 extension in a temporary Chromium profile and executes a two-prompt queue through real runtime messaging, storage and content-script isolation against simulated Flow. Closes the panel during execution and verifies persisted progress after reopening it. Saves a panel screenshot and machine-readable report under `test-results`.

The fixture reproduces the relevant contracts; it is not a captured signed-in Flow session or Google's real generation backend. Video fixture coverage validates orchestration and media-type detection, not actual video encoding or playback. Live acceptance remains necessary for production claims. See `LIVE_ACCEPTANCE.md`.

Downloads and retries are covered by worker tests. The real-extension smoke test also resolves a page-local blob, saves it through Chrome's actual downloads API, observes completion and verifies its PNG signature and MIME-based filename extension. Signed network media, highest-resolution exports and the user's Chrome download policies must still be checked live.

The extension scripts are also parsed with `node --check`, and the packager validates all manifest-referenced files and excludes research, tests, profiles and private data from the installation archive.
