/* Shared, dependency-free queue policy. No Google credentials or private APIs. */
(function (root) {
  'use strict';
  const VERSION = '2.0.2';
  function route(raw) {
    try {
      const u = new URL(raw);
      if (u.protocol !== 'https:') return null;
      let rest;
      if (u.hostname === 'flow.google.com') rest = u.pathname;
      else if (u.hostname === 'labs.google') {
        const m = u.pathname.match(/^\/fx(?:\/[a-z]{2,3}(?:-[a-z0-9]+)*)?\/tools\/flow(?=\/|$)(.*)$/i);
        if (!m) return null;
        rest = m[1];
      } else return null;
      const m = rest.match(/^\/project\/([^/]+)(?:\/|$)/);
      return { origin: u.origin, projectId: m ? decodeURIComponent(m[1]) : null, url: u.href };
    } catch { return null; }
  }
  function assetNames(text) {
    return [...new Set(text.match(/\b[a-zA-Z][a-zA-Z0-9]*(?:_[a-zA-Z0-9]+)+\b/g) || [])];
  }
  function cleanPart(raw, fallback = 'output') {
    let s = String(raw).normalize('NFKC').replace(/[\x00-\x1f<>:"/\\|?*]/g, '-').replace(/[. ]+$/g, '').trim().slice(0, 80);
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s)) s = '_' + s;
    return s && s !== '.' && s !== '..' ? s : fallback;
  }
  function folder(raw) {
    return String(raw || 'Flow Batch').split(/[\\/]/).filter(s => s.trim() && s !== '.' && s !== '..').map(s => cleanPart(s)).join('/') || 'Flow Batch';
  }
  function mediaKey(raw) {
    try {
      const u = new URL(raw);
      if (u.protocol === 'blob:' || u.protocol === 'data:') return raw;
      // Signed URL rotations and thumbnail size changes don't make a new asset.
      if (/googleusercontent\.com$/.test(u.hostname)) return u.origin + u.pathname.replace(/=[a-z0-9-]+$/i, '');
      for (const key of [...u.searchParams.keys()]) if (/^(sig(nature)?|token|expires|googleaccessid|x-goog-.*|x-amz-.*)$/i.test(key)) u.searchParams.delete(key);
      u.searchParams.sort();
      return u.origin + u.pathname + (u.search ? u.search : '');
    } catch { return raw; }
  }
  function errorInfo(message, submitted = false) {
    const text = String(message || 'Unknown error');
    if (/captcha|unusual activity|sign.?in|log.?in|credit|quota|payment|policy|unsafe|blocked|permission|not allowed|access denied|unsupported|not found|ambiguous|agent|reference|settings|mode/i.test(text)) return { message: text, retryable: false, review: submitted };
    if (submitted) return { message: text, retryable: false, review: true };
    return { message: text, retryable: /network|temporar|busy|rate|429|try again|timeout|timed out|not ready/i.test(text), review: false };
  }
  function normalizeOptions(raw = {}) {
    const finite = (v, d, lo, hi) => Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : d;
    const min = finite(raw.waitMinMs, 10000, 0, 3600000);
    const max = finite(raw.waitMaxMs, 30000, 0, 3600000);
    const settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : null;
    if (settings && !['image', 'video'].includes(settings.mode)) throw new Error('Unsupported generation mode');
    return { waitMinMs: Math.min(min,max), waitMaxMs: Math.max(min,max), autoDownload: raw.autoDownload !== false,
      serial: raw.serial !== false, folder: folder(raw.folder), characterConsistency: !!raw.characterConsistency,
      timeoutMs: finite(raw.timeoutMs, 600000, 30000, 1800000), maxRetries: finite(raw.maxRetries, 2, 0, 5), settings };
  }
  function makeQueue(prompts, options, tab, refMap = {}) {
    const r = route(tab.url);
    if (!r?.projectId) throw new Error('Open a Google Flow project first.');
    if (!Array.isArray(prompts) || !prompts.length || prompts.length > 2000) throw new Error('Use between 1 and 2000 prompts.');
    const o = normalizeOptions(options);
    return { id: crypto.randomUUID(), version: VERSION, tabId: tab.id, projectId: r.projectId, url: tab.url,
      status: 'running', createdAt: Date.now(), updatedAt: Date.now(), message: 'Starting queue', options: o,
      items: prompts.map((text, index) => {
        if (typeof text !== 'string' || !text.trim() || text.length > 20000) throw new Error('Each prompt must contain 1–20000 characters.');
        const refs = refMap[String(index + 1)] ?? (o.characterConsistency ? assetNames(text) : []);
        if (!Array.isArray(refs) || refs.length > 10 || refs.some(n => typeof n !== 'string' || !n.trim())) throw new Error('Reference mapping must contain arrays of asset names (maximum 10 per prompt).');
        return { id: crypto.randomUUID(), text: text.trim(), refs, status: 'pending', attempts: 0, outputs: [], downloads: [] };
      }) };
  }
  const api = { VERSION, route, assetNames, cleanPart, folder, mediaKey, errorInfo, normalizeOptions, makeQueue };
  root.FlowCore = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
