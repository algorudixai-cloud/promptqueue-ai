/* UI adapter: Angular/ProseMirror Flow and legacy Slate Flow. */
(function () {
  'use strict';
  if (globalThis.__flowRepairV2) return;
  globalThis.__flowRepairV2 = true;
  const C = FlowCore;
  const delay = async ms => {await new Promise(resolve => setTimeout(resolve,ms));checkReset();};
  let active = null;
  let lastResult = null;
  let managedReferences = false;
  let previousDraft = null;
  let submissionState = null;
  let browserTarget = null;
  function checkReset(){
    if(active?.cancelled){const error=Error('Queue stopped by Reset.');error.cancelled=true;throw error;}
  }
  document.addEventListener('beforeinput',e=>{
    if(e.isTrusted && previousDraft?.editor.contains(e.target)) previousDraft=null;
  },true);
  function availableDraft(e,expected) {
    const value=(e?.value ?? text(e)).trim();
    return !value || (previousDraft?.editor===e && previousDraft.value===value) ||
      (typeof expected==='string' && value.replace(/\s+/g,' ')===expected.replace(/\s+/g,' ').trim());
  }
  const visible = el => !!el?.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none';
  const all = (sel,root=document) => [...root.querySelectorAll(sel)].filter(visible);
  const one = (sel,root=document) => all(sel,root)[0];
  const label = el => (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g,' ').trim();
  const text = el => (el?.innerText || el?.textContent || '').replace(/[\u200b\ufeff]/g,'').replace(/\s+/g,' ').trim();
  const icons = el => [...el.querySelectorAll('mat-icon,.google-symbols,.material-symbols,.material-symbols-outlined,.material-symbols-rounded,.material-symbols-sharp,.material-icons,[data-mat-icon-name],[data-icon]')]
    .flatMap(i=>[i.textContent.trim(),i.getAttribute('data-mat-icon-name'),i.getAttribute('data-icon'),i.getAttribute('fonticon')])
    .filter(Boolean).map(name=>name.toLowerCase().replace(/-/g,'_'));
  const iconButton = (root,values) => all('button,[role="button"]',root).find(b=>icons(b).some(i=>values.includes(i)));
  const enabled = el => visible(el) && !el.disabled && el.getAttribute('aria-disabled')!=='true';
  function editor() {
    const structural = one('flow-prompt-box [contenteditable="true"]');
    if (structural) return structural;
    const candidates = all('[data-slate-editor="true"][contenteditable="true"],.ProseMirror[contenteditable="true"],[role="textbox"][contenteditable="true"],textarea');
    return candidates.filter(e=>!e.closest('[role="dialog"],flow-agent-panel,flow-creative-agent-prompt-box')).sort((a,b)=>b.getBoundingClientRect().bottom-a.getBoundingClientRect().bottom)[0];
  }
  function composer() {
    const e=editor();
    return e?.closest('flow-prompt-box,form,[data-testid="prompt-box"]') || e?.parentElement?.parentElement;
  }
  function submitButton() {
    const scope=composer(); if(!scope) return null;
    const controls=all('button,[role="button"],input[type="submit"]',scope).filter(b=>
      !b.closest('flow-agent-mode-switch,flow-agent-panel,flow-creative-agent-prompt-box') &&
      !b.matches('.agent-mode-chip,.agent-action-button,.settings-trigger-button,[role="switch"],[aria-haspopup]'));
    const unique=matches=>{
      if(matches.length>1)throw Error('Multiple Flow Generate controls found. Close extra composer panels before continuing.');
      return matches[0]||null;
    };
    const arrows=controls.filter(b=>icons(b).some(i=>['arrow_forward','arrow_forward_alt','arrow_right'].includes(i)));
    if(arrows.length)return unique(arrows);
    const sends=controls.filter(b=>icons(b).includes('send'));
    if(sends.length)return unique(sends);
    const named=controls.filter(b=>/^(generate|create|send)(?:\s+(?:image|video|prompt|message)s?)?$/i.test(label(b)));
    if(named.length)return unique(named);
    return unique(controls.filter(b=>b.matches('button[type="submit"],input[type="submit"]')));
  }
  function hitTestable(button){
    const box=button.getBoundingClientRect();
    const top=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
    return !!top && (top===button || button.contains(top));
  }
  function agentState() {
    const b=one('flow-agent-mode-switch button.switch,button.agent-mode-chip') || all('button[aria-pressed],[role="switch"]',composer()||document).find(b=>/agent/i.test(label(b)));
    return {found:!!b,isOn:!!b && (b.getAttribute('aria-pressed')==='true'||b.getAttribute('aria-checked')==='true'||b.classList.contains('active')||b.classList.contains('selected'))};
  }
  function assertProject(projectId) {
    checkReset();
    if(C.route(location.href)?.projectId!==projectId) throw new Error('Flow project changed. Reopen the original project.');
    if(agentState().isOn) throw new Error('Turn off Agent mode in Flow before running a bulk queue.');
  }
  async function until(fn,ms=8000,description='Flow control not ready') {
    const start=Date.now();
    while(Date.now()-start<ms) {checkReset();const value=fn(); if(value) return value; await delay(150); }
    throw new Error(description);
  }
  async function checkpoint(task,phase,detail) {
    assertProject(task.projectId);
    const r=await chrome.runtime.sendMessage({type:'FLOW_CHECKPOINT',queueId:task.queueId,operationId:task.item.operationId,phase,detail});
    checkReset();
    if(!r?.ok) {const error=new Error('Queue paused before submission');error.cancelled=!!r?.cancelled;throw error;}
  }
  async function fill(e,value) {
    e.focus();
    if(e instanceof HTMLTextAreaElement || e instanceof HTMLInputElement) {
      const proto=e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto,'value').set.call(e,value);
      e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}));
    } else {
      const selection=getSelection();const range=document.createRange();range.selectNodeContents(e);selection.removeAllRanges();selection.addRange(range);
      const dt=new DataTransfer();dt.setData('text/plain',value);
      e.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:dt}));
      await delay(100);
      if(!text(e)) {
        range.selectNodeContents(e);selection.removeAllRanges();selection.addRange(range);
        document.execCommand('insertText',false,value);
      }
    }
    await delay(200);
    const actual=(e.value??text(e)).replace(/\s+/g,' ').trim();
    if(actual!==value.replace(/\s+/g,' ').trim()) throw new Error('Could not set the complete prompt text. Flow editor is not ready.');
  }
  function settingsPane() {
    return one('.cdk-overlay-pane flow-prompt-box-settings') || all('.cdk-overlay-pane,[role="dialog"],[role="menu"],[data-radix-popper-content-wrapper]').find(p=>p.querySelector('[role="radiogroup"]') || (all('button',p).some(b=>/Image$/.test(text(b))) && all('button',p).some(b=>/Video$/.test(text(b)))));
  }
  function settingTrigger() {
    return one('.settings-trigger-button',composer()||document) || all('button,[role="button"]',composer()||document).find(b=>/[1-4]x\b|\bx[1-4]\b/.test(text(b)));
  }
  const selected = b => b.getAttribute('aria-checked')==='true'||b.getAttribute('aria-selected')==='true'||b.getAttribute('aria-pressed')==='true'||b.getAttribute('data-state')==='checked'||b.getAttribute('data-state')==='active';
  async function chooseSetting(name,matcher) {
    const pane=await until(settingsPane,5000,'Generation settings not found');
    const options=all('[role="radio"],[role="tab"],[role="option"],button',pane);
    const matches=options.filter(matcher);
    if(matches.length!==1) throw new Error(`Generation settings ${name} not found or ambiguous. Set it manually in Flow and disable automatic settings.`);
    let b=matches[0];
    if(!enabled(b)) throw new Error(`Generation settings ${name} is unavailable for this model.`);
    if(!selected(b)) b.click();
    await delay(250);
    // Angular radios expose authoritative state; legacy controls may not.
    if(b.matches('[role="radio"],[role="tab"]')) await until(()=>all('[role="radio"],[role="tab"]',settingsPane()||document).some(x=>matcher(x)&&selected(x)),4000,`Generation settings ${name} did not apply`);
  }
  async function applySettings(s) {
    if(!s) return;
    if(!settingsPane()) { const trigger=settingTrigger();if(!enabled(trigger)) throw new Error('Generation settings not ready; turn Agent off.');trigger.click(); }
    await until(settingsPane,5000,'Generation settings did not open');
    await chooseSetting('mode',b=>icons(b).includes(s.mode==='video'?'videocam':'image') || new RegExp(s.mode==='video'?'Video$':'Image$','i').test(text(b)));
    if(s.mode==='video'&&s.videoType) await chooseSetting('type',b=>icons(b).includes(s.videoType==='Frames'?'crop_free':'chrome_extension')||text(b).endsWith(s.videoType));
    if(s.aspect) await chooseSetting('aspect',b=>text(b).endsWith(s.aspect));
    if(s.outputs) {
      const n=String(s.outputs).replace(/x/gi,'');
      await chooseSetting('outputs',b=>new RegExp(`^(?:x${n}|${n}x)$`).test(text(b)));
    }
    if(s.mode==='video'&&s.duration) await chooseSetting('duration',b=>text(b)===s.duration);
    if(s.model) {
      const pane=settingsPane();
      const trigger=all('[aria-haspopup="menu"],[aria-haspopup="listbox"],button',pane).find(b=>/nano banana|veo|omni/i.test(label(b)));
      if(!trigger) throw new Error('Generation settings model menu not found');trigger.click();
      const option=await until(()=>all('[role="menuitem"],[role="option"]').find(b=>text(b).replace(/^🍌\s*/,'')===s.model),5000,`Generation settings model ${s.model} not found`);
      if(!enabled(option)) throw new Error('Generation settings model unavailable');option.click();await delay(250);
      if(!text(settingTrigger()).includes(s.model) && !text(settingsPane()).includes(s.model)) throw new Error('Generation settings model selection could not be verified');
    }
    const e=editor();if(e) {e.focus();e.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));}
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await delay(200);
    if(settingsPane()) {
      // Angular CDK overlays have a backdrop with an explicit dismiss behavior.
      const backdrop=one('.cdk-overlay-backdrop');if(backdrop) backdrop.click();
      await until(()=>!settingsPane(),3000,'Generation settings overlay did not close');
    }
  }
  function boundChips() { return all('button.chip-container,.mention-chip,[data-testid="reference-chip"]',composer()||document).filter(b=>b.querySelector('img')); }
  async function clearReferences() {
    for(let n=0;n<12;n++) {
      const chips=boundChips();if(!chips.length) return;
      const chip=chips[0];
      const remove=iconButton(chip,['cancel','close'])||one('button[aria-label*="Remove" i],button[aria-label*="Delete" i]',chip)|| (icons(chip).includes('cancel')?chip:null);
      if(!remove) throw new Error('Reference chips could not be cleared. Remove existing references in Flow first.');
      const before=chips.length;remove.click();await until(()=>boundChips().length<before,3000,'Reference removal did not apply');
    }
    throw new Error('Too many existing reference chips');
  }
  function picker() {return one('flow-add-menu-popover-content')||all('[role="dialog"],[data-radix-popper-content-wrapper]').find(p=>p.querySelector('input[placeholder*="Search" i],input[aria-label*="Search" i]'));}
  async function attachReference(name,index,settings) {
    const root=composer(); if(!root) throw new Error('Reference composer not found');
    let opener;
    if((settings?.mode==='video'&&settings.videoType==='Frames') || (!settings && root.querySelector('button.empty-chip'))) {
      const slots=all('button.empty-chip,button.chip-container',root);
      opener=slots[index];
      if(index>1 || !opener) throw new Error('Reference mapping for Frames requires a start frame and optional end frame.');
    } else opener=iconButton(root,['add','add_2','add_circle','add_photo_alternate'])||all('button',root).find(b=>/^(add|add image|add reference)$/i.test(label(b)));
    if(!opener) throw new Error('Reference picker button not found. Set Flow to Image or Video Ingredients/Frames first.');
    opener.click();const p=await until(picker,8000,'Reference picker not found');
    const input=one('input[type="text"],input:not([type])',p);
    if(!input) throw new Error('Reference search input not found');
    await fill(input,name);await delay(700);
    const exact=()=>all('button.asset-item[role="option"],[role="option"],[role="listitem"]',picker()||p).filter(b=>text(b)===name || b.getAttribute('aria-label')===name || [...b.querySelectorAll('img')].some(img=>img.alt===name));
    const matches=await until(()=>{const a=exact();return a.length?a:null;},10000,`Reference asset not found: ${name}`);
    if(matches.length!==1) throw new Error(`Reference asset ambiguous: ${name}. Use unique asset names.`);
    const before=boundChips().length;matches[0].click();await delay(250);
    if(boundChips().length<=before) {
      const confirm=one('button.detail-add-to-prompt-btn',picker()||p)||all('button',picker()||p).find(b=>/add to prompt/i.test(label(b)));
      if(confirm) confirm.click();
    }
    await until(()=>boundChips().length>before,7000,`Reference asset did not attach: ${name}`);
    // Some pickers stay open after selection.
    if(picker()) { input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));one('.cdk-overlay-backdrop')?.click(); }
    await until(()=>!picker(),3000,'Reference picker did not close');
  }
  const TILE='flow-image-tile,flow-video-tile,[data-testid="media-card"],[data-testid="generation-card"]';
  function cards() {
    const structural=all(TILE);
    if(structural.length || document.querySelector('flow-prompt-box')) return structural;
    // Legacy: only generated thumbnails, never avatars or attachment previews.
    return all('img[alt="Generated image"],video').filter(e=>!composer()?.contains(e));
  }
  function media(card) {
    const videos=card.matches('video')?[card]:[...card.querySelectorAll('video')];
    if(card.matches('flow-video-tile')||videos.length) {
      const v=videos[0];const url=v?.currentSrc||v?.src||v?.querySelector('source')?.src||card.querySelector('a[download]')?.href;
      return url && /^(https:|blob:)/.test(url)?[{url,kind:'video'}]:[];
    }
    const imgs=card.matches('img')?[card]:[...card.querySelectorAll('img')];
    return imgs.filter(i=>i.complete && i.naturalWidth>=100).map(i=>({url:i.currentSrc||i.src,kind:'image'})).filter(o=>/^(https:|blob:)/.test(o.url));
  }
  function busy(card) { return !!card.querySelector('[role="progressbar"],mat-progress-spinner,mat-spinner,[aria-busy="true"],.loading-spinner'); }
  function failure(card) {
    const s=text(card);
    if(/couldn.t generate|generation failed|failed to generate|something went wrong|try again|unusual activity|not allowed|violat|can.t generate|unable to generate/i.test(s)) return s.slice(0,600);
    return null;
  }
  function alerts() {return all('[role="alert"],mat-snack-bar-container,.toast').map(text).filter(Boolean);}
  function snapshot() {
    const tiles=cards();const keys=new Set(tiles.flatMap(media).map(o=>C.mediaKey(o.url)));
    for(const card of tiles){
      const elements=card.matches('img,video')?[card]:card.querySelectorAll('img,video,source');
      for(const element of elements){
        const url=element.currentSrc||element.src;
        if(url && /^(https:|blob:)/.test(url))keys.add(C.mediaKey(url));
      }
    }
    return {nodes:new Set(tiles),keys,alerts:new Set(alerts()),scrollX:scrollX,scrollY:scrollY};
  }
  function generationStarted(baseline){
    return cards().some(card=>busy(card)||media(card).some(out=>!baseline.keys.has(C.mediaKey(out.url))));
  }
  function checkAlerts(baseline){
    const alert=alerts().find(a=>!baseline.alerts.has(a));
    if(alert && /error|failed|must|not submitted|provided|credit|quota|captcha|unusual|try again|not allowed|policy|network/i.test(alert))throw Error(alert);
  }
  async function waitForStart(task,baseline,submittedEditor,send){
    const deadline=Date.now()+Math.min(task.options.timeoutMs,30000);
    let lastReport=0;
    while(Date.now()<deadline){
      assertProject(task.projectId);
      checkAlerts(baseline);
      const tiles=cards();
      const started=generationStarted(baseline);
      const currentEditor=editor();
      const cleared=currentEditor && !(currentEditor.value ?? text(currentEditor)).trim();
      const sending=send.isConnected && (send.disabled || send.getAttribute('aria-disabled')==='true' ||
        send.getAttribute('aria-busy')==='true' || !!send.querySelector('[role="progressbar"],mat-progress-spinner,mat-spinner'));
      if(started || sending || (cleared && (currentEditor===submittedEditor || !submittedEditor.isConnected))){
        baseline.startedNodes=new Set(tiles.filter(card=>busy(card)||!baseline.nodes.has(card)));
        submissionState.accepted=true;
        return;
      }
      if(Date.now()-lastReport>5000){
        lastReport=Date.now();
        await checkpoint(task,'submitting','Waiting for Flow to accept Generate');
      }
      await delay(150);
    }
    throw Error('Flow did not confirm the Generate action. Inspect the project before retrying this prompt.');
  }
  async function waitForOutputs(task,baseline) {
    const started=Date.now();let lastKey='',stableAt=0;
    const expected=Number(String(task.options.settings?.outputs||text(settingTrigger()).match(/(?:([1-4])x|x([1-4]))\b/)?.slice(1).find(Boolean)||1).replace(/x/gi,''));
    const pending=new Set(baseline.startedNodes||[]);let scrollChanged=false;
    // Layout/scroll anchoring can move the page when a new tile is inserted.
    // Only user scroll gestures invalidate the positional fallback.
    const scrollListener=e=>{
      if(e.type==='keydown' && !['PageUp','PageDown','Home','End','ArrowUp','ArrowDown',' '].includes(e.key)) return;
      if(!composer()?.contains(e.target)) scrollChanged=true;
    };
    for(const event of ['wheel','touchmove','keydown']) document.addEventListener(event,scrollListener,true);
    let lastHeartbeat=0;
    try {
      while(Date.now()-started<task.options.timeoutMs) {
        assertProject(task.projectId);
        const tiles=cards();const candidates=[];
        const firstOld=tiles.findIndex(c=>baseline.nodes.has(c)||media(c).some(o=>baseline.keys.has(C.mediaKey(o.url))));
        for(let j=0;j<tiles.length;j++) {
          const c=tiles[j];
          if(busy(c))pending.add(c);
          if(baseline.nodes.has(c) && !pending.has(c)) continue;
          const matchesPrompt=text(c).includes(task.item.text) || [...c.querySelectorAll('img')].some(i=>i.alt===task.item.text);
          const reliablyNew=pending.has(c)||matchesPrompt||(!scrollChanged && (firstOld<0 || j<firstOld));
          if(!reliablyNew) continue;
          if(busy(c)) pending.add(c);
          const err=failure(c);if(err) throw new Error(err);
          candidates.push(c);
        }
        checkAlerts(baseline);
        const unique=new Map();
        for(const c of candidates) for(const out of media(c)) if(!baseline.keys.has(C.mediaKey(out.url))) unique.set(C.mediaKey(out.url),out);
        const outputs=[...unique.values()];
        const fingerprint=[...unique.keys()].sort().join('|');
        if(fingerprint!==lastKey) {lastKey=fingerprint;stableAt=Date.now();}
        if(outputs.length>=expected && candidates.every(c=>!busy(c)) && Date.now()-stableAt>=2500) return {outputs:outputs.slice(0,8)};
        if(Date.now()-lastHeartbeat>5000) {
          lastHeartbeat=Date.now();
          await checkpoint(task,'waiting',`Prompt ${task.item.ordinal||''}: waiting ${Math.round((Date.now()-started)/1000)}s; ${outputs.length}/${expected} outputs ready`);
        }
        await delay(400);
      }
      throw new Error('Generation timed out. Inspect Flow before retrying; it may still complete.');
    } finally {for(const event of ['wheel','touchmove','keydown']) document.removeEventListener(event,scrollListener,true);}
  }
  async function run(task) {
    let submitted=false,phase='preparing';
    submissionState={clicks:0,accepted:false,phase};
    const heartbeat=setInterval(()=>checkpoint(task,phase).catch(()=>{}),10000);
    try {
      await checkpoint(task,'preparing','Checking Flow controls');
      const available=()=>!cards().some(busy);
      await until(available,task.options.timeoutMs,'Timed out waiting for the existing Flow generation.');
      if (!availableDraft(editor(),task.item.text)) throw new Error('Flow has an existing draft. Clear or send it before continuing.');
      await applySettings(task.options.settings);
      if(task.item.refs.length || managedReferences || task.options.characterConsistency) {
        await clearReferences();
        managedReferences = task.item.refs.length > 0;
        for(let i=0;i<task.item.refs.length;i++) {await checkpoint(task,'preparing',`Attaching reference ${i+1}/${task.item.refs.length}`);await attachReference(task.item.refs[i],i,task.options.settings);}
      }
      const e=await until(editor,8000,'Flow prompt editor not ready');
      if (!availableDraft(e,task.item.text) || !available()) throw new Error('Flow composer changed during preparation. Inspect the draft.');
      const sameDraft=(e.value ?? text(e)).replace(/\s+/g,' ').trim()===task.item.text.replace(/\s+/g,' ').trim();
      if(!sameDraft){
        if((e.value ?? text(e)).trim() && e.isContentEditable){
          e.focus();const range=document.createRange();range.selectNodeContents(e);
          const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
          document.execCommand('delete',false);
        }
        await fill(e,task.item.text);
      }
      e.focus();
      e.blur();
      const button=await until(()=>{const b=submitButton();return enabled(b)?b:null;},6000,'Flow generate button not ready');
      button.scrollIntoView({block:'nearest',inline:'nearest'});
      button.focus({preventScroll:true});
      await delay(100);
      const readyButton=await until(()=>{const current=submitButton();return enabled(current)?current:null;},6000,'Flow generate button not ready');
      if(!hitTestable(readyButton))throw Error('Flow Generate is covered by another panel. Close that panel before continuing.');
      const baseline=snapshot();
      // Persist uncertainty BEFORE the single click. A lost connection cannot cause an automatic replay.
      await checkpoint(task,'submitting','Submitting prompt once');
      phase='submitting';
      submissionState.phase=phase;
      assertProject(task.projectId);
      const committedEditor=editor(),send=submitButton();
      const committedText=(committedEditor?.value ?? text(committedEditor)).replace(/\s+/g,' ').trim();
      if(!committedEditor || !available() || !enabled(send) || !hitTestable(send) ||
        committedText!==task.item.text.replace(/\s+/g,' ').trim())throw Error('Flow controls changed before submission.');
      previousDraft={editor:committedEditor,value:(committedEditor.value ?? text(committedEditor)).trim()};
      browserTarget={queueId:task.queueId,operationId:task.item.operationId,projectId:task.projectId,
        editor:committedEditor,send,baseline,prompt:task.item.text};
      submitted=true;
      submissionState.method='browser-input';
      const click=await chrome.runtime.sendMessage({type:'FLOW_BROWSER_CLICK',queueId:task.queueId,operationId:task.item.operationId});
      submissionState.clicks=click?.dispatched?1:0;
      if(!click?.ok && click?.dispatched===false){
        submitted=false;
        throw Error(click.error||'Chrome did not dispatch the Flow Generate click.');
      }
      if(!click?.ok)submissionState.inputUncertain=true;
      await waitForStart(task,baseline,browserTarget.editor,browserTarget.send);
      phase='waiting';
      submissionState.phase=phase;
      await checkpoint(task,'waiting','Waiting for generated media');
      const result=await waitForOutputs(task,baseline);
      submissionState.phase='completed';
      return result;
    } catch(e) {
      submissionState.phase=submitted?'review':'failed';
      return e.cancelled && !submitted ? {cancelled:true} : {error:C.errorInfo(e.message||e,submitted)};
    }
    finally {clearInterval(heartbeat);browserTarget=null;}
  }
  chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
    if(sender.id!==chrome.runtime.id) return;
    if(msg?.type==='DESK_PAGE_RESET'){
      if(active)active.cancelled=true;
      lastResult=null;browserTarget=null;respond({ok:true});return;
    }
    if(msg?.type==='FLOW_BATCH_PING') {
      const r=C.route(location.href);const e=editor();const a=agentState();
      respond({ok:true,version:C.VERSION,href:location.href,ready:!!r?.projectId&&!!e&&!a.isOn,error:a.isOn?'Turn off Agent mode in Flow.':!e?'Flow composer not ready; sign in and open a project.':null,adapter:document.querySelector('flow-prompt-box')?'angular':'legacy'});return;
    }
    if(msg?.type==='FLOW_GET_AGENT_MODE') {respond(agentState());return;}
    if(msg?.type==='FLOW_BROWSER_TARGET'){
      try{
        const target=browserTarget;
        if(!target || target.queueId!==msg.queueId || target.operationId!==msg.operationId ||
          target.projectId!==msg.projectId)throw Error('The active Flow input operation changed.');
        assertProject(target.projectId);
        const currentEditor=editor();
        const accepted=generationStarted(target.baseline);
        if(accepted){respond({ok:true,accepted:true});return;}
        const send=submitButton();
        const currentText=(currentEditor?.value??text(currentEditor)).replace(/\s+/g,' ').trim();
        const matches=currentText===target.prompt.replace(/\s+/g,' ').trim();
        if((msg.afterPress && send!==target.send) || !enabled(send)||!hitTestable(send) ||
          (!matches && !(msg.afterPress && currentEditor && !currentText))){
          throw Error('Flow changed the Generate target or prompt before the browser click.');
        }
        if(!msg.afterPress){
          target.send=send;target.editor=currentEditor;
          if(matches)previousDraft={editor:currentEditor,value:(currentEditor.value??text(currentEditor)).trim()};
        }
        const box=send.getBoundingClientRect();
        respond({ok:true,x:box.x+box.width/2,y:box.y+box.height/2,width:innerWidth,height:innerHeight});
      }catch(error){respond({ok:false,error:error.message});}
      return;
    }
    if(msg?.type==='FLOW_DIAGNOSTICS'){
      const root=composer(),e=editor();
      let selectedButton=null,detectionError=null;
      try{selectedButton=submitButton();}catch(error){detectionError=error.message;}
      const allowedIcons=['arrow_forward','arrow_forward_alt','arrow_right','send','auto_awesome','add','close','cancel','settings','tune'];
      const controls=root?all('button,[role="button"],input[type="submit"]',root):[];
      respond({version:'3.1.7',projectConnected:!!C.route(location.href)?.projectId,composerPresent:!!root,
        editorKind:e?.tagName||null,editorTextLength:(e?.value??text(e)).length,agent:agentState(),
        detectionError,generateFound:!!selectedButton,
        controls:controls.map(button=>({tag:button.tagName,selected:button===selectedButton,enabled:enabled(button),
          hitTestable:hitTestable(button),icons:icons(button).filter(icon=>allowedIcons.includes(icon)),
          nativeSubmit:button.matches('button[type="submit"],input[type="submit"]')})),
        cardCount:cards().length,busyCards:cards().filter(busy).length,activeOperation:!!active,lastSubmission:submissionState});
      return;
    }
    if(msg?.type==='FLOW_TASK_STATUS') {
      respond(active ? {operationId:active.item.operationId} : {operationId:lastResult?.operationId||null,finished:lastResult});return;
    }
    if(msg?.type==='FLOW_RESOLVE_BLOB') {
      (async()=>{
        try {
          if(typeof msg.url!=='string'||!msg.url.startsWith('blob:'+location.origin+'/')) throw new Error('Invalid page-local media URL');
          const response=await fetch(msg.url);if(!response.ok) throw new Error('Page-local media unavailable');
          const blob=await response.blob();
          if(!/^(image|video)\//.test(blob.type)||blob.size>24*1024*1024) throw new Error('Page-local media too large or unsupported. Use Flow’s Download control.');
          const dataUrl=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob);});
          respond({dataUrl});
        } catch(e) {respond({error:String(e.message||e)});}
      })();return true;
    }
    if(msg?.type==='FLOW_TASK') {
      if(lastResult?.operationId===msg.item?.operationId) {
        respond({ok:true});chrome.runtime.sendMessage({type:'FLOW_TASK_RESULT',...lastResult}).catch(()=>{});return;
      }
      if(active) {respond(active.item.operationId===msg.item.operationId?{ok:true}:{ok:false,
        error:active.cancelled?'The previous Flow operation is stopping after Reset.':'Flow queue is busy',retryable:!!active.cancelled,resetting:!!active.cancelled});return;}
      if(C.route(location.href)?.projectId!==msg.projectId) {respond({ok:false,error:'Flow project changed'});return;}
      active=msg;lastResult=null;respond({ok:true});
      setTimeout(async()=>{
        const result=await run(msg);
        if(msg.cancelled){active=null;lastResult=null;return;}
        lastResult={queueId:msg.queueId,operationId:msg.item.operationId,result};
        // Clear busy before the worker dispatches the next task in response.
        active=null;
        for(let attempt=0;attempt<3;attempt++) {
          try {const ack=await chrome.runtime.sendMessage({type:'FLOW_TASK_RESULT',queueId:msg.queueId,operationId:msg.item.operationId,result});if(ack?.ok) return;}catch{}
          await new Promise(resolve=>setTimeout(resolve,1000*2**attempt));
        }
      },0);
    }
  });
})();
