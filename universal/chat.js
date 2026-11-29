(() => {
  'use strict';
  if (globalThis.promptDeskChat) return;
  globalThis.promptDeskChat=true;
  const wait=async ms=>{await new Promise(r=>setTimeout(r,ms));checkReset();};
  const visible=e=>e.isConnected && e.getClientRects().length && getComputedStyle(e).visibility==='visible' && !e.closest('[inert],[aria-hidden="true"]');
  const matches=(s,root=document)=>s?[...root.querySelectorAll(s)].filter(visible):[];
  const norm=s=>s.replace(/\r\n/g,'\n').replace(/[\u200b\ufeff]/g,'').trim();
  const value=e=>norm(e.value ?? e.innerText ?? '');
  const usable=e=>!!e && !e.disabled && !e.readOnly && e.getAttribute('aria-disabled')!=='true';
  const defaults={input:'textarea,[contenteditable="true"][role="textbox"],[contenteditable="true"].ProseMirror',
    send:'button[type="submit"],button[aria-label="Send" i],button[aria-label="Send message" i],button[aria-label="Generate" i]',
    busy:'button[aria-label^="Stop generating" i],button[aria-label="Stop" i],[data-generating="true"],[role="log"][aria-busy="true"]',
    reply:'[data-role="assistant"],[data-message-author-role="assistant"],[data-testid="assistant-message"]',
    done:'[data-complete="true"],[data-status="complete"]'};
  let active,finished,threadAnchor,resetRequested=false;
  function checkReset(){
    if(resetRequested){const error=Error('Queue stopped by Reset.');error.cancelled=true;throw error;}
  }
  function selectors(c,key) {
    if(c.selectors?.[key]) return [c.selectors[key]];
    return [Desk.platforms[c.platform]?.[key],defaults[key]].filter(Boolean);
  }
  function controls(c,key,root=document) {
    for(const s of selectors(c,key)) {const list=matches(s,root);if(list.length) return list;}
    return [];
  }
  function single(c,key) {
    const list=controls(c,key);
    if(list.length>1) throw Error('Multiple '+key+' controls. Set a unique CSS selector and reconnect.');
    return list[0];
  }
  const busy=c=>selectors(c,'busy').some(s=>matches(s).length) ||
    (c.platform==='gpt' && matches('button[aria-label^="Stop" i],button[title^="Stop" i],[data-testid="composer-stop-button"],main [data-is-streaming="true"],main .result-streaming,main [data-testid="image-generation-progress"]').length>0);
  const TURN='[data-testid^="conversation-turn-"]';
  function generatedImages(){
    return matches('main img').filter(image=>{
      if(image.closest('[data-message-author-role="user"],[data-turn="user"],form,[contenteditable],nav,aside,header'))return false;
      const box=image.getBoundingClientRect();
      const large=image.naturalWidth>=256 && image.naturalHeight>=128 && box.width>=128 && box.height>=128;
      return /generated image|image generated/i.test(image.alt) || /\/backend-api\/(?:estuary\/content|files\/)/.test(image.currentSrc||image.src) || large;
    });
  }
  function mediaKey(image){
    const u=new URL(image.currentSrc||image.src,location.href);
    return u.origin+u.pathname+(u.searchParams.has('id')?'?id='+u.searchParams.get('id'):'');
  }
  function replies(c){
    if(c.platform!=='gpt' || c.selectors?.reply)return controls(c,'reply');
    const turns=matches('main '+TURN).filter(e=>!e.parentElement.closest(TURN));
    const assistant=turns.filter(e=>e.getAttribute('data-turn')!=='user' && !e.querySelector('[data-message-author-role="user"]'));
    return [...assistant,...controls(c,'reply').filter(e=>!e.closest(TURN))];
  }
  function replyKey(e){
    return e.getAttribute('data-message-id')||e.getAttribute('data-turn-id')||(e.matches(TURN)?e.getAttribute('data-testid'):null)||e.id||e;
  }
  function userMessages(){
    const selector='[data-message-author-role="user"],[data-turn="user"],[data-testid="user-message"]';
    return matches('main [data-message-author-role="user"],main [data-turn="user"],main [data-testid="user-message"]')
      .filter(e=>!e.parentElement.closest(selector));
  }
  function follows(first,second){
    const position=first.compareDocumentPosition(second);
    return !(position&Node.DOCUMENT_POSITION_DISCONNECTED) && !!(position&Node.DOCUMENT_POSITION_FOLLOWING);
  }
  function matchesPrompt(element,prompt){
    const expected=norm(prompt).replace(/\s+/g,' ');
    if(!expected)return false;
    const raw=norm(element.textContent).replace(/\s+/g,' ');
    if(!raw.includes(expected) && (expected.length<=180 || !raw.includes(expected.slice(0,180))))return false;
    const clone=element.cloneNode(true);
    clone.querySelectorAll('button,[role="button"],svg,script,style,[aria-hidden="true"]').forEach(e=>e.remove());
    const actual=norm(clone.textContent).replace(/\s+/g,' ');
    if(actual.includes(expected))return true;
    // Collapsed user bubbles can contain only the beginning of a long prompt.
    const truncated=actual.replace(/(?:\.{3}|…)\s*$/,'').trim();
    return expected.length>180 && truncated.length>=180 && truncated.length<expected.length &&
      truncated!==actual && expected.startsWith(truncated);
  }
  function currentReceipt(element,last=userMessages().at(-1)){
    return !last || last===element || element.contains(last) || !follows(element,last);
  }
  function findPromptReceipt(prompt){
    const last=userMessages().at(-1);
    if(last && matchesPrompt(last,prompt))return last;
    const candidates=matches('main div,main p,main article,main section')
      .filter(e=>!e.closest('[data-message-author-role="assistant"],[data-turn="assistant"],form,[contenteditable]') &&
        currentReceipt(e,last) && matchesPrompt(e,prompt));
    return candidates.filter(e=>!candidates.some(child=>child!==e && e.contains(child))).at(-1);
  }
  function makeAnchor(element,prompt){
    return {element,prompt,messageId:element?.getAttribute('data-message-id')||
      element?.querySelector('[data-message-id]')?.getAttribute('data-message-id')};
  }
  function anchorPresent(anchor){
    if(!anchor)return false;
    if(anchor.element && visible(anchor.element) && currentReceipt(anchor.element) &&
      anchor.element.closest('main') && matchesPrompt(anchor.element,anchor.prompt))return true;
    const restored=findPromptReceipt(anchor.prompt);
    if(!restored)return false;
    Object.assign(anchor,makeAnchor(restored,anchor.prompt));
    return true;
  }
  function promotingLocal(from,to){
    const before=Desk.gptConversation(from),after=Desk.gptConversation(to);
    return before?.local && after && !after.local && before.id!==after.id;
  }
  function check(c) {
    if(!Desk.sameThread(c.url,location.href,c.platform,false)) throw Error('The connected page changed. Reconnect to this conversation.');
    for(const key of Object.keys(defaults)) for(const s of selectors(c,key)) document.querySelector(s);
    const e=single(c,'input');
    if(!e || !(e.matches('textarea,input[type=text]') || e.isContentEditable)) throw Error('No visible chat editor. Sign in or set the input selector.');
    if(!c.enter && !single(c,'send') && !Desk.platforms[c.platform].send && !c.selectors.send) throw Error('Send control unavailable. Set its selector or select Enter.');
    return e;
  }
  function blocked() {
    checkReset();
    if(!navigator.onLine) throw Error('Network offline.');
    const msg=matches('[role="alert"],[data-testid="error-message"]').map(e=>e.innerText).find(s=>/rate limit|try again later|quota|too many requests|429|sign in|log in|failed|went wrong|network error|verify you are human|usage limit|out of credits/i.test(s));
    if(msg) throw Error(msg.slice(0,300));
  }
  function insert(e,txt) {
    if(value(e)) throw Error('The composer contains a draft. Send or clear it yourself, then retry.');
    e.focus();
    if(value(e)) throw Error('The composer changed while focusing.');
    if(e.isContentEditable) {
      if(!document.execCommand('insertText',false,txt)) throw Error('Editor rejected text insertion.');
    } else {
      const proto=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto,'value').set.call(e,txt);
      e.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:txt}));
    }
  }
  function output(el,c) {
    const assets=[];
    let pendingMedia=false;
    for(const media of el.matches('img,video')?[el]:el.querySelectorAll('img,video')) {
      const src=media.currentSrc || media.src || media.querySelector('source')?.src;
      if(c.platform==='gpt' && media.closest('[data-message-author-role="user"],[data-testid="user-message"]')) continue;
      if(media.tagName==='IMG' && (!media.complete || (!media.naturalWidth && /generated image/i.test(media.alt)))){pendingMedia=true;continue;}
      if(src && /^(https:|blob:)/.test(src) && (c.platform==='gpt' || !media.closest('button,[role="button"]')) && (media.tagName==='VIDEO' || media.naturalWidth>=128)) assets.push({url:src,kind:media.tagName==='VIDEO'?'video':'image'});
    }
    const clone=el.cloneNode(true);
    clone.querySelectorAll('button,[role="button"],svg').forEach(e=>e.remove());
    return {text:clone.textContent.trim(),outputs:assets,pendingMedia};
  }
  function completed(c,reply,result,sawBusy){
    if(matches('[aria-busy="true"],[role="progressbar"],[data-is-streaming="true"],.result-streaming,.animate-spin',reply).length)return false;
    if(/^(creating|generating|working on) (an? |your )?image(?:\.|…|$)/i.test(reply.innerText.trim()))return false;
    if(result.pendingMedia)return false;
    const done=selectors(c,'done').some(s=>reply.matches(s)||matches(s,reply).length);
    if(done || sawBusy)return true;
    if(c.platform!=='gpt')return false;
    const actions=matches('button[data-testid="copy-turn-action-button"],button[data-testid="good-response-turn-action-button"],button[data-testid="bad-response-turn-action-button"],button[aria-label="Good response"],button[aria-label="Bad response"]',reply);
    const idle=matches('[data-testid="composer-speech-button"],button[aria-label*="Start voice" i],button[aria-label*="voice mode" i],button[aria-label*="Use voice" i]').length>0;
    return actions.length>0 || (result.outputs.length>0 && idle);
  }
  async function checkpoint(t,phase,followExisting=false) {
    checkReset();
    const r=await chrome.runtime.sendMessage({type:'FLOW_CHECKPOINT',queueId:t.queueId,operationId:t.item.operationId,phase,href:location.href,followExisting});
    checkReset();
    if(!r?.ok) {const err=Error('Queue paused or page changed.');err.cancelled=!!r?.cancelled;throw err;}
  }
  async function run(t) {
    const c=t.connection;
    let submitted=!!t.observeOnly, observer;
    try {
      const deadline=Date.now()+t.options.timeoutMs;
      let e,send;
      if(!t.observeOnly){
        e=check(c);
        const previousUser=userMessages().at(-1);
        const prior=previousUser?makeAnchor(previousUser,norm(previousUser.textContent).replace(/(?:Show more|Read more)\s*$/i,'').replace(/(?:\.{3}|…)\s*$/,'').trim()):null;
        while(busy(c) || !Desk.sameThread(c.url,location.href,c.platform,false)) {
          if(Date.now()>=deadline) throw Error('Timed out waiting for the existing response.');
          if(!Desk.sameThread(c.url,location.href,c.platform,true))throw Error('The connected conversation changed while waiting.');
          const unchanged=Desk.sameThread(c.url,location.href,c.platform,false);
          if(unchanged || (c.platform==='gpt' && anchorPresent(prior))){
            await checkpoint(t,'preparing',!unchanged);
            c.url=location.href;
          }
          await wait(500);
        }
        blocked();await checkpoint(t,'preparing');
        if(check(c)!==e || !usable(e) || busy(c)) throw Error('Composer is busy or changed.');
        insert(e,t.item.text);
        for(let i=0;i<30;i++) {
          if(value(e)!==norm(t.item.text)) throw Error('The composer changed. Inspect the draft before retrying.');
          send=c.enter?e:single(c,'send');
          if(usable(send)) break;
          await wait(100);
        }
        if(!usable(send)) throw Error('Send control unavailable. Inspect the draft and configure the selector.');
      }else if(c.platform!=='gpt' || !Desk.sameThread(c.url,location.href,c.platform,false)){
        throw Error('Connect to the original ChatGPT conversation before observing its response.');
      }
      const before=new Set(t.observeOnly?[]:replies(c).map(replyKey));
      const beforeImages=new Set(!t.observeOnly && c.platform==='gpt'?generatedImages().map(mediaKey):[]);
      const previousUsers=!t.observeOnly && c.platform==='gpt'?userMessages():[];
      const beforeUsers=new Set(previousUsers.map(replyKey));
      let sawBusy=!!busy(c),pinned=c.url;
      let submittedUser=t.observeOnly?makeAnchor(findPromptReceipt(t.item.text),t.item.text):null;
      if(submittedUser)threadAnchor=submittedUser;
      function routeOK() {
        if(c.platform==='gpt' && submitted && !submittedUser){
          const added=userMessages().filter(e=>!beforeUsers.has(replyKey(e)));
          const element=added.filter(candidate=>matchesPrompt(candidate,t.item.text)).at(-1)||findPromptReceipt(t.item.text);
          if(element && !previousUsers.some(old=>old===element||old.contains(element)) && matchesPrompt(element,t.item.text)){
            submittedUser=makeAnchor(element,t.item.text);
            threadAnchor=submittedUser;
          }
        }
        if(!Desk.sameThread(pinned,location.href,c.platform,submitted)) throw Error('Conversation changed while processing ('+new URL(pinned).pathname+' → '+location.pathname+'). Inspect the original chat.');
        if(c.platform==='gpt'){
          const confirmed=anchorPresent(submittedUser);
          if((submittedUser || t.observeOnly || promotingLocal(pinned,location.href)) && !confirmed)return false;
        }
        pinned=location.href;
        return true;
      }
      observer=new MutationObserver(()=>{if(submitted && busy(c)) sawBusy=true;});
      observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['class','aria-label','aria-busy','data-generating','data-is-streaming']});
      if(!t.observeOnly){
        await checkpoint(t,'submitting');
        blocked();routeOK();
        if(check(c)!==e || value(e)!==norm(t.item.text) || busy(c) || !usable(send) || (!c.enter && single(c,'send')!==send)) throw Error('Composer changed before submission.');
        submitted=true;
        if(c.enter) e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true,cancelable:true}));
        else send.click();
      }
      sawBusy=!!busy(c);
      routeOK();
      await checkpoint(t,'waiting');
      let previous='',stableAt=0;
      let lastReport=0;
      while(Date.now()<deadline) {
        const routeReady=routeOK();blocked();
        const streaming=busy(c);
        if(streaming) sawBusy=true;
        let fresh=routeReady?replies(c).filter(e=>!before.has(replyKey(e))):[];
        if(routeReady && c.platform==='gpt' && !c.selectors?.reply){
          for(const image of generatedImages()){
            if(!beforeImages.has(mediaKey(image)) && !fresh.some(root=>root.contains(image)))fresh.push(image);
          }
        }
        if(submittedUser && routeReady)fresh=fresh.filter(element=>follows(submittedUser.element,element));
        if(c.platform!=='gpt' && fresh.length>1) throw Error('Multiple new replies. Inspect the conversation.');
        if(fresh.length && !streaming) {
          const parts=fresh.map(e=>output(e,c));
          if(parts.every((result,n)=>completed(c,fresh[n],result,true)) && completed(c,fresh.at(-1),parts.at(-1),sawBusy)) {
            const result={text:parts.map(p=>p.text).filter(Boolean).join('\n\n'),outputs:parts.flatMap(p=>p.outputs)};
            const signature=JSON.stringify(result);
            if(signature!==previous) {previous=signature;stableAt=Date.now();}
            if((result.text || result.outputs.length) && Date.now()-stableAt>=2500) return {...result,url:pinned};
          } else {previous='';stableAt=0;}
        } else {previous='';stableAt=0;}
        if(Date.now()-lastReport>5000){
          lastReport=Date.now();
          await chrome.runtime.sendMessage({type:'FLOW_CHECKPOINT',queueId:t.queueId,operationId:t.item.operationId,phase:'waiting',href:location.href,
            detail:'Prompt '+t.item.ordinal+': '+(!routeReady?'waiting for ChatGPT to restore the current message':streaming?'generation in progress':fresh.length?'checking response completion':'waiting for response container')});
        }
        await wait(180);
      }
      throw Error('Timed out waiting for a new completed reply. Inspect the chat and its completion selectors.');
    } catch(error) {
      if(!submitted && error.cancelled) return {cancelled:true};
      return {error:{message:error.message,review:submitted,retryable:!submitted && /network offline|composer is busy/i.test(error.message)}};
    } finally {observer?.disconnect();}
  }
  chrome.runtime.onMessage.addListener((m,s,respond)=>{
    if(s.id!==chrome.runtime.id) return;
    if(m.type==='DESK_PAGE_RESET'){
      resetRequested=!!active;finished=null;threadAnchor=null;
      respond({ok:true});return;
    }
    if(m.type==='DESK_PROBE') {
      try {check(m.connection);respond({ready:true,href:location.href});}
      catch(e){respond({ready:false,error:e.message});}
    }
    if(m.type==='DESK_ROUTE_CONFIRM'){
      const c=m.connection;
      const expected=c?.platform==='gpt' && promotingLocal(c.url,location.href);
      respond({ok:expected && anchorPresent(threadAnchor),pending:!!expected});
      return;
    }
    if(m.type==='DESK_DIAGNOSTICS'){
      try{
        const c=m.connection;
        const describe=element=>({tag:element.tagName,role:element.getAttribute('role'),turn:element.getAttribute('data-turn'),
          conversationTurn:element.matches(TURN),assistantRole:element.matches('[data-message-author-role="assistant"]'),
          busyDescendants:matches('[aria-busy="true"],[role="progressbar"],.result-streaming,.animate-spin',element).length,
          textLength:element.textContent.length,
          images:[...(element.matches('img')?[element]:element.querySelectorAll('img'))].map(i=>({loaded:i.complete,width:i.naturalWidth,height:i.naturalHeight,
            generatedHint:/generated image/i.test(i.alt),insideButton:!!i.closest('button,[role="button"]')}))});
        respond({version:'3.1.7',path:location.pathname.split('/').map(part=>['','g','c','project','app','new','search'].includes(part)?part:'ID').join('/'),hasQuery:!!location.search,
          activeOperation:!!active,hasFinishedResult:!!finished,busy:!!busy(c),
          inputs:controls(c,'input').map(e=>({tag:e.tagName,editable:e.isContentEditable,enabled:usable(e),draftLength:value(e).length})),
          sendControls:controls(c,'send').map(e=>({tag:e.tagName,enabled:usable(e)})),
          stopCount:selectors(c,'busy').reduce((n,selector)=>n+matches(selector).length,0),
          replyCount:replies(c).length,recentReplies:replies(c).slice(-4).map(describe),
          generatedImages:generatedImages().slice(-4).map(describe),
          finalControlCount:matches('main button[data-testid$="turn-action-button"],[data-testid="composer-speech-button"]').length});
      }catch(error){respond({error:error.message});}
    }
    if(m.type==='FLOW_TASK_STATUS') respond({operationId:active || finished?.operationId,finished});
    if(m.type==='FLOW_TASK') {
      if(active || finished?.operationId===m.item.operationId) {respond({ok:active===m.item.operationId || finished?.operationId===m.item.operationId,
        error:resetRequested?'The previous chat operation is stopping after Reset.':'The chat queue is busy.',retryable:resetRequested,resetting:resetRequested});return;}
      active=m.item.operationId;resetRequested=false;finished=null;respond({ok:true});
      run(m).then(result=>{
        if(resetRequested){active=null;finished=null;resetRequested=false;return;}
        finished={queueId:m.queueId,operationId:m.item.operationId,result};
        active=null;
        chrome.runtime.sendMessage({type:'FLOW_TASK_RESULT',...finished}).catch(()=>{});
      });
    }
  });
})();
