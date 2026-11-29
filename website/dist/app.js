(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let previewRevision = 0;
  const menu = $('menu-toggle');
  const nav = $('main-nav');
  const setMenu = open => {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
  };
  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', event => { if (event.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') setMenu(false); });

  // Reveal below-the-fold sections only when motion is requested and supported.
  // Without JavaScript or IntersectionObserver the content stays visible.
  if (window.matchMedia('(prefers-reduced-motion: no-preference)').matches && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries, observed) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observed.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
    document.querySelectorAll('.demo-wrap, .overview-image, .step-card, .feature, .video-frame, .owner-copy, .owner-card').forEach((element, index) => {
      if (element.getBoundingClientRect().top <= window.innerHeight) return;
      element.classList.add('reveal-on-scroll');
      element.style.setProperty('--reveal-delay', `${(index % 3) * 70}ms`);
      observer.observe(element);
    });
  }

  function parseCSV(raw) {
    const rows = []; let row = [], field = '', quoted = false, closed = false;
    raw = raw.replace(/^\uFEFF/, '');
    for (let i = 0; i <= raw.length; i++) {
      const ch = raw[i];
      if (quoted) {
        if (ch === undefined) throw Error('CSV has an unclosed quoted field.');
        if (ch === '"' && raw[i + 1] === '"') { field += '"'; i++; }
        else if (ch === '"') { quoted = false; closed = true; }
        else field += ch;
      } else if (ch === ',' || ch === '\r' || ch === '\n' || ch === undefined) {
        row.push(field); field = ''; closed = false;
        if (ch !== ',') {
          if (row.some(value => value.trim())) rows.push(row);
          row = [];
          if (ch === '\r' && raw[i + 1] === '\n') i++;
        }
      } else if (ch === '"' && !field && !closed) quoted = true;
      else if (closed || ch === '"') throw Error('Invalid CSV quoting.');
      else field += ch;
    }
    if (!rows.length) return [];
    const col = rows[0].findIndex(value => value.trim().toLowerCase() === 'prompt');
    if (col < 0 && rows.some(value => value.length !== 1)) throw Error('Use a prompt header for a multi-column CSV.');
    return (col < 0 ? rows : rows.slice(1)).map(value => (value[Math.max(col, 0)] || '').trim()).filter(Boolean);
  }
  function showPrompts(prompts, message) {
    const list = $('preview-list');
    list.replaceChildren();
    let shortened = false;
    for (const prompt of prompts.slice(0, 50)) {
      const item = document.createElement('li');
      if (prompt.length > 200) {
        item.textContent = prompt.slice(0, 197) + '…';
        shortened = true;
      } else {
        item.textContent = prompt;
      }
      list.append(item);
    }
    $('preview-count').textContent = prompts.length + (prompts.length === 1 ? ' prompt' : ' prompts');
    $('preview-status').textContent = message + (prompts.length > 50 ? ' Showing the first 50.' : '') +
      (shortened ? ' Long prompts are shortened in this preview.' : '');
    $('preview-status').classList.remove('error');
  }
  async function loadExample() {
    const revision = ++previewRevision;
    try {
      const response = await fetch('assets/example-prompts.txt', {cache: 'no-store'});
      if (!response.ok) throw Error('Could not load the example file.');
      const raw = await response.text();
      const prompts = raw.replace(/^\uFEFF/, '').split(/\r?\n/).map(value => value.trim()).filter(Boolean);
      if (!prompts.length) throw Error('The example file contains no prompts.');
      if (revision === previewRevision) showPrompts(prompts, 'Example file loaded. Choose your own file to preview it.');
    } catch (error) {
      if (revision !== previewRevision) return;
      $('preview-status').textContent = error.message || 'Could not load the example file.';
      $('preview-status').classList.add('error');
    }
  }
  $('preview-example').addEventListener('click', loadExample);
  $('preview-file').addEventListener('change', async event => {
    const input = event.currentTarget, file = input.files[0];
    if (!file) return;
    const revision = ++previewRevision;
    try {
      if (!/\.(txt|csv)$/i.test(file.name)) throw Error('Choose a TXT or CSV file.');
      if (file.size > 5 * 1024 * 1024) throw Error('Choose a TXT or CSV file under 5 MB.');
      const raw = (await file.text()).replace(/^\uFEFF/, '');
      const prompts = /\.csv$/i.test(file.name) ? parseCSV(raw) : raw.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
      if (!prompts.length) throw Error('The file contains no prompts.');
      if (prompts.length > 2000) throw Error('The extension supports up to 2,000 prompts in a queue.');
      if (revision === previewRevision) showPrompts(prompts, 'Previewed ' + prompts.length + (prompts.length === 1 ? ' prompt' : ' prompts') + ' from one file.');
    } catch (error) {
      if (revision !== previewRevision) return;
      $('preview-status').textContent = error.message || 'Could not read this file.';
      $('preview-status').classList.add('error');
    } finally { input.value = ''; }
  });
  loadExample();

  const config = window.PROMPTQUEUE_CONFIG || {};
  function safeURL(value, storeOnly = false) {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password) return null;
      if (storeOnly && (url.hostname !== 'chromewebstore.google.com' || !url.pathname.startsWith('/detail/'))) return null;
      return url.href;
    } catch { return null; }
  }
  const storeURL = safeURL(config.chromeWebStoreUrl, true);
  if (storeURL) {
    $('primary-download').href = storeURL;
  }
  const installSteps = $('install-steps');
  document.querySelectorAll('a[href="#install-steps"]').forEach(link =>
    link.addEventListener('click', () => { installSteps.open = true; })
  );
  if (location.hash === '#install-steps') installSteps.open = true;
  const supportURL = safeURL(config.supportUrl);
  const supportEmail = typeof config.supportEmail === 'string' ? config.supportEmail.trim() : '';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) {
    $('support-contact').href = 'mailto:' + encodeURIComponent(supportEmail).replace(/%40/gi, '@');
    $('support-contact').textContent = 'Email support: ' + supportEmail;
    $('support-contact').hidden = false;
  } else if (supportURL) {
    $('support-contact').href = supportURL;
    $('support-contact').target = '_blank';
    $('support-contact').rel = 'noopener noreferrer';
    $('support-contact').hidden = false;
  }
  $('support-copy').addEventListener('click', async () => {
    const issue = $('support-issue').value.trim();
    if (!issue) {
      $('support-status').textContent = 'Please describe what happened first.';
      $('support-issue').focus();
      return;
    }
    const message = 'BulkPromptQueue AI\nAI platform: ' + $('support-platform').value + '\nWhat happened: ' + issue;
    try {
      await navigator.clipboard.writeText(message);
      $('support-status').textContent = 'Copied. Paste the message into your support conversation.';
    } catch {
      $('support-status').textContent = 'Copying is unavailable here. Please select and copy your description manually.';
      $('support-issue').focus();
      $('support-issue').select();
    }
  });
})();
