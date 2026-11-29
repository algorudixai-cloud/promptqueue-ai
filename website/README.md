# BulkPromptQueue AI website

This buildless website lives in `dist/`. The current public Chrome Web Store release is PromptQueue AI 3.1.6. BulkPromptQueue AI 3.1.7 is the next release and must be approved before it is public. It includes FAQs, a support-message builder, a product video, accessible motion effects, and a section about Algorudix as the developer and owner. The support builder copies text locally; it does not submit a request. No extension source is changed by this site.

## Set the Chrome Web Store and support links

The **Add to Chrome** button links directly to the public listing. Set `chromeWebStoreUrl` in `dist/site-config.js` to a different listing if needed, and update the matching no-JavaScript fallback link in `dist/index.html`. Set `supportEmail` to the address displayed in the Support section, or set `supportUrl` to an HTTPS support page. The email address takes precedence when both are set.

When version 3.1.7 is published in the Chrome Web Store, update the release notice and installation text to match the actual listing. The site no longer offers an extension ZIP download.

## Preview

From this directory, serve the static folder:

```powershell
python -m http.server 8000 --directory dist
```

Then open `http://localhost:8000`. The example download and preview use
`dist/assets/example-prompts.txt`. The preview reads a selected TXT/CSV file
locally in the browser and does not send it to a server. The video shows the
real extension with simulated AI responses.

## Site deployment

The tracked `.openai/hosting.json` identifies the Site and its static output. Deploy the complete `dist/` directory, including its assets. If using another host, upload the contents of `dist/` to its web root.
