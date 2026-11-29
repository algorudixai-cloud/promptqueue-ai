# PromptQueue AI website

The static site is in `dist/`. It links to the current Chrome Web Store
release and explains that the 3.1.6 multi-platform interface is a preview.
The site includes the promotional video and the version 3.1.6 user manual.

The published site is
https://promptqueue-ai-316.epiccherry16.chatgpt.site/.

To preview it locally:

```powershell
python -m http.server 8000 --directory website/dist
```

Open http://localhost:8000. The prompt-file preview runs in the browser. The
example preview and download both use `dist/assets/example-prompts.txt`.
Change the Chrome Web Store link or support address in
`dist/site-config.js`. The button in `dist/index.html` also contains a
fallback link for visitors without JavaScript.

The managed hosting project configuration is not included in this repository.
The `dist/` files can be deployed to a static website host.
