# Live acceptance before production use

These checks are **pending**, not claimed as completed. They require the user's signed-in Chrome session and may spend Flow credits. Neither browser connector was available in the build session; no live image/video requests were made.

1. Install the unpacked build, disable the old extension and reload Flow. Confirm the connection bar recognizes a real `flow.google.com/project/<id>` page.
2. With Agent off, manually create one image to confirm account access, then queue two distinct image prompts with one output each. Verify one generation request per prompt, correct image attribution and both downloaded files opening correctly.
3. Repeat with 2–4 outputs. Confirm all outputs download before the next prompt starts, including a partially completed generation.
4. Test TXT import and Unicode prompts; numbering and custom download folders; auto-download on/off; closing and reopening the panel; pause during preparation and during generation; resume in the original project.
5. Upload uniquely named reference assets directly in Flow. Test automatic underscore matching and explicit JSON mappings; verify the references visible in Flow match each prompt. Missing/duplicate names should stop without generating. Confirm references do not leak into the next prompt with an empty mapping.
6. In Video/Ingredients, test one prompt with references. In Video/Frames, test a start image and optional end image. Check the actual model, aspect, duration and output count before running. Ensure the resulting video plays and downloads as a valid video, not just a poster image.
7. Enable automatic settings. Test each available model/ratio/count combination needed for your workflow. An unsupported selection must stop and explain the failure before submitting.
8. Reload or close Flow after a submission. Reopen the same project and panel. The affected item must require review, not silently resubmit. Compare the gallery before choosing skip or retry.
9. Interrupt a download and test its retry. Confirm the progress counter distinguishes generated media from downloaded media. Verify larger video/blob downloads and highest-resolution exports using Flow's own controls where required.
10. Test any legacy Labs account or non-English UI you intend to support. Export the report if a control cannot be found. Do not infer that local fixture coverage proves live compatibility.

Release only after the required scenarios pass on the intended Google account(s). Record browser version, Flow route/cohort, language, model, settings, prompt count, expected and actual output counts, download formats and any review-required states. Do not include cookies or authentication tokens in issue reports.
