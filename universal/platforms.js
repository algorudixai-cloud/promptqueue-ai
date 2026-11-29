'use strict';
globalThis.Desk = (() => {
  const platforms = {
    flow: {name:'Google Flow', home:'https://flow.google.com/'},
    gpt: {name:'ChatGPT / GPT', home:'https://chatgpt.com/', defaultMode:'web', api:'https://api.openai.com', model:'gpt-4.1-mini',
      input:'#prompt-textarea', send:'[data-testid="send-button"]', busy:'[data-testid="stop-button"]', reply:'[data-message-author-role="assistant"]'},
    claude: {name:'Claude', home:'https://claude.ai/new', api:'https://api.anthropic.com', model:'',
      input:'.ProseMirror[contenteditable="true"]', send:'button[aria-label="Send message" i]', reply:'[data-is-streaming], [data-testid="assistant-message"]', busy:'[data-is-streaming="true"],button[aria-label*="stop response" i]'},
    gemini: {name:'Google Gemini', home:'https://gemini.google.com/app',
      input:'rich-textarea [contenteditable="true"]', send:'button.send-button', busy:'button[aria-label*="stop response" i],button.stop-button', reply:'model-response'},
    grok: {name:'Grok', home:'https://grok.com/',
      input:'textarea[aria-label],div.tiptap[contenteditable="true"]', send:'button[aria-label="Submit" i]', busy:'button[aria-label*="stop generating" i]',reply:'[data-testid="assistant-message"],.response-content-markdown'},
    deepseek: {name:'DeepSeek', home:'https://chat.deepseek.com/',
      input:'textarea#chat-input,textarea[placeholder*="DeepSeek" i]', send:'[role="button"][aria-label="Send" i]',busy:'[role="button"][aria-label*="Stop" i]',reply:'[class~="ds-markdown"]'},
    perplexity: {name:'Perplexity', home:'https://www.perplexity.ai/',
      input:'#ask-input', send:'button[aria-label="Submit" i]', busy:'button[aria-label*="stop" i]',reply:'[data-testid="answer"],[data-testid="answer-content"]'},
    custom: {name:'Custom URL',home:''}
  };
  function url(value) {
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.username || u.password) throw Error('Enter an HTTPS project or chat URL without embedded credentials.');
    return u;
  }
  function platform(value) {
    const u=url(value);
    if (u.hostname==='labs.google' && /^\/fx\/(?:[^/]+\/)?tools\/flow(?:\/|$)/.test(u.pathname)) return 'flow';
    if (u.hostname==='perplexity.ai') return 'perplexity';
    return Object.keys(platforms).find(k=>platforms[k].home && new URL(platforms[k].home).hostname===u.hostname) || 'custom';
  }
  function gptConversation(raw) {
    try {
      const u=url(raw);
      if(u.hostname!=='chatgpt.com')return null;
      const segment=u.pathname.match(/^(?:\/g\/[^/]+)?\/c\/([^/]+)\/?$/)?.[1];
      if(!segment)return null;
      const id=decodeURIComponent(segment);
      const local=/^local-chatgpt:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
      if(!local && !/^[\w-]+$/.test(id))return null;
      return {id,local};
    } catch {return null;}
  }
  function sameThread(oldUrl, nextUrl, key, allowNew) {
    if(oldUrl===nextUrl) return true;
    const old=new URL(oldUrl), next=new URL(nextUrl);
    if(old.origin!==next.origin) return false;
    if(key!=='custom' && old.pathname.replace(/\/$/,'')===next.pathname.replace(/\/$/,'')) return true;
    if(key==='gpt'){
      const fromConversation=gptConversation(oldUrl),toConversation=gptConversation(nextUrl);
      if(fromConversation && toConversation){
        if(fromConversation.id===toConversation.id)return true;
        // The content adapter checks the submitted user message before accepting
        // a temporary conversation's promotion to its server-assigned ID.
        return !!allowNew && fromConversation.local && !toConversation.local;
      }
      if(!allowNew) return false;
      if(old.pathname==='/' && toConversation) return true;
      const context=path=>{
        const part=path.match(/^\/g\/([^/]+)(?:\/(?:project|[^/]+))?\/?$/)?.[1];
        if(!part)return null;
        return part.match(/^g-p-[a-f0-9]{32}(?=-|$)/i)?.[0]||part;
      };
      const from=context(old.pathname);
      const toPart=toConversation && next.pathname.match(/^\/g\/([^/]+)\/c\/[^/]+\/?$/)?.[1];
      const to=toPart && (toPart.match(/^g-p-[a-f0-9]{32}(?=-|$)/i)?.[0]||toPart);
      if(from && to && from===to) return true;
    }
    if(!allowNew) return false;
    // Only canonical new-chat -> conversation transitions on a known provider.
    const routes={
      claude:[/^\/new\/?$/, /^\/chat\/[\w-]+\/?$/],
      gemini:[/^\/app\/?$/, /^\/app\/[\w-]+\/?$/], grok:[/^\/$/, /^\/c\/[\w-]+\/?$/],
      deepseek:[/^\/$/, /^\/a\/chat\/s\/[\w-]+\/?$/], perplexity:[/^\/$/, /^\/search\/[\w.-]+\/?$/]
    };
    const r=routes[key];
    return !!r && !old.hash && !next.hash && r[0].test(old.pathname) && r[1].test(next.pathname);
  }
  function parseCSV(raw,detectHeader=true) {
    const rows=[]; let row=[], field='', quoted=false, closed=false;
    raw=raw.replace(/^\uFEFF/,'');
    for(let i=0;i<=raw.length;i++) {
      const ch=raw[i];
      if(quoted) {
        if(ch===undefined) throw Error('CSV has an unclosed quoted field.');
        if(ch==='"' && raw[i+1]==='"') {field+='"'; i++;}
        else if(ch==='"') {quoted=false;closed=true;} else field+=ch;
      } else if(ch===',' || ch==='\r' || ch==='\n' || ch===undefined) {
        row.push(field);field='';closed=false;
        if(ch!==',') {if(row.some(v=>v.trim())) rows.push(row);row=[];if(ch==='\r' && raw[i+1]==='\n') i++;}
      } else if(ch==='"' && !field && !closed) quoted=true;
      else if(closed || ch==='"') throw Error('Invalid CSV quoting.');
      else field+=ch;
    }
    if(!rows.length) return [];
    const col=detectHeader?rows[0].findIndex(v=>v.trim().toLowerCase()==='prompt'):-1;
    if(col<0 && rows.some(r=>r.length!==1)) throw Error('Use a prompt header for a multi-column CSV.');
    return (col<0?rows:rows.slice(1)).map(r=>(r[Math.max(col,0)]||'').trim()).filter(Boolean);
  }
  return {platforms,url,platform,gptConversation,sameThread,parseCSV};
})();

