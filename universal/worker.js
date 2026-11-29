'use strict';
importScripts('flow/core.js','platforms.js','api.js');
const local=chrome.storage.local, session=chrome.storage.session;
const key='deskRun', current=async()=>(await local.get(key))[key];
const panel=chrome.runtime.getURL('panel.html');
const apiOperations=new Set();
let downloadName=null;
let chain=Promise.resolve(), timer;
const lock=fn=>{const p=chain.then(fn);chain=p.catch(()=>{});return p;};
const save=q=>local.set({[key]:q});
const active=q=>q?.items.find(i=>['preparing','submitting','waiting'].includes(i.status));
function log(q,message){q.message=message;q.events.push({time:Date.now(),message});}
async function setup(){
  await local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
  await chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true});
  await chrome.alarms.create('desk-watch',{periodInMinutes:0.5});
}
setup().catch(console.error);
async function schedule(at) {
  clearTimeout(timer);
  timer=setTimeout(()=>lock(reconcile).catch(console.error),Math.min(2147483647,Math.max(10,at-Date.now())));
  await chrome.alarms.create('desk-next',{when:Math.max(at,Date.now()+50)});
}
const tell=(c,m)=>chrome.tabs.sendMessage(c.tabId,m,{documentId:c.doc});
async function rememberConnection(c,expectedDocument=c.doc){
  const saved=(await local.get('deskConnection')).deskConnection;
  if(saved?.tabId===c.tabId && saved.doc===expectedDocument) await local.set({deskConnection:{...c}});
}
async function probe(c){
  if(c.mode==='api') return;
  const [{documentId,result}]=await chrome.scripting.executeScript({target:{tabId:c.tabId},func:()=>location.href});
  if(!Desk.sameThread(c.url,result,c.platform,c.doc===documentId)) throw Error('Page changed. Connect the exact chat or project URL again.');
  const from=Desk.gptConversation(c.url),to=Desk.gptConversation(result);
  if(c.platform==='gpt' && from?.local && to && !to.local && from.id!==to.id){
    const proof=await tell(c,{type:'DESK_ROUTE_CONFIRM',connection:c});
    if(!proof?.ok){
      const error=Error('Waiting for ChatGPT to restore the current conversation.');
      error.waitForPage=!!proof?.pending;
      throw error;
    }
  }
  if(c.url!==result){c.url=result;await rememberConnection(c);}
  const isFlow=c.platform==='flow';
  if(isFlow && !FlowCore.route(c.url)?.projectId) throw Error('Open a Flow project and paste its complete project URL.');
  await chrome.scripting.executeScript({target:{tabId:c.tabId,documentIds:[documentId]},files:isFlow?['flow/core.js','flow/content.js']:['platforms.js','chat.js']});
  const previousDocument=c.doc;
  c.doc=documentId;
  const ack=await tell(c,{type:isFlow?'FLOW_BATCH_PING':'DESK_PROBE',connection:c});
  if(!ack?.ready) throw Error(ack?.error||'Composer unavailable. Open the project and sign in.');
  await rememberConnection(c,previousDocument);
}
async function connect(m){
  const url=Desk.url(m.url).href, platform=Desk.platform(url);
  const c={url,platform,mode:m.mode==='api'?'api':'web'};
  if(c.mode==='api'){
    if(!Desk.platforms[platform].api) throw Error('This provider uses a browser connection.');
    c.model=String(m.model||'').trim();
    const secret=m.secret || (await session.get('api:'+platform))['api:'+platform];
    await DeskAPI.verify(c,secret);
    await session.set({['api:'+platform]:secret});
  }else{
    c.selectors={};
    for(const name of ['input','send','reply','busy','done']){
      const s=String(m.selectors?.[name]||'').trim();
      if(s.length>500) throw Error('CSS selector is too long.');
      if(s)c.selectors[name]=s;
    }
    c.enter=!!m.enter;
    const tabs=await chrome.tabs.query({url:Desk.url(url).origin+'/*',currentWindow:true});
    const matches=tabs.filter(t=>t.url===url);
    if(matches.length>1 && !matches.some(t=>t.active)) throw Error('Open the desired tab in front. Two tabs have the same URL.');
    const tab=matches.find(t=>t.active)||matches[0]||await chrome.tabs.create({url,active:true});
    c.tabId=tab.id;
    if(!matches.length){
      for(let i=0;i<80;i++){
        await new Promise(r=>setTimeout(r,200));
        const loaded=await chrome.tabs.get(tab.id);
        if(loaded.status==='complete') break;
      }
    }
    await probe(c);
  }
  await local.set({deskConnection:c});
  return c;
}
async function pump(q){
  if(!q || q.status!=='running'||active(q)) return;
  const i=q.items.find(v=>v.status==='pending');
  if(!i){q.status='complete';log(q,'Queue finished');await save(q);return;}
  if(q.nextAt>Date.now()){await schedule(q.nextAt);return;}
  const c=q.connection;
  i.operationId=crypto.randomUUID();delete i.browserInput;
  i.attempts++;i.started=Date.now();i.status='preparing';
  log(q,'Preparing prompt '+i.ordinal);await save(q);
  try{
    if(c.mode==='api'){
      const secret=(await session.get('api:'+c.platform))['api:'+c.platform];
      if(!secret) throw Error('Reconnect with your API key after restarting Chrome.');
      i.status='waiting';await save(q);
      apiOperations.add(i.operationId);
      DeskAPI.generate(c,secret,i.text,q.options.timeoutMs)
        .catch(e=>({error:{review:true,message:'Provider connection ended: '+e.message}}))
        .then(result=>lock(async()=>{
          apiOperations.delete(i.operationId);
          const latest=await current();
          if(latest?.id===q.id && active(latest)?.operationId===i.operationId) await finish(latest,active(latest),result);
        })).catch(console.error);
      return;
    }
    await probe(c);
    await save(q);
    const ack=await tell(c,{type:'FLOW_TASK',queueId:q.id,projectId:FlowCore.route(c.url)?.projectId,
      item:{...i,refs:i.refs||[]},options:q.options,connection:c});
    if(!ack?.ok){const error=Error(ack?.error||'Page rejected task delivery.');error.retryable=ack?.retryable===true;error.waitForPage=ack?.resetting===true;throw error;}
    if(i.pageWaitStarted){delete i.pageWaitStarted;await save(q);}
  }catch(e){
    if(e.waitForPage){
      i.pageWaitStarted ||= Date.now();
      if(Date.now()-i.pageWaitStarted<q.options.timeoutMs){
        i.status='pending';i.attempts=Math.max(0,i.attempts-1);q.nextAt=Date.now()+1000;
        q.message=e.message;await save(q);await schedule(q.nextAt);return;
      }
    }
    // A page cannot click until the worker commits its submission checkpoint.
    await finish(q,i,{error:{message:e.message,retryable:e.retryable||/network|temporar|receiving end does not exist/i.test(e.message)}});
  }
}
async function observeSubmitted(q,item,connection){
  if(!connection || connection.mode!=='web' || connection.platform!=='gpt' ||
    !Desk.sameThread(q.connection.url,connection.url,'gpt',true)){
    throw Error('Connect to the original ChatGPT conversation to continue observing its response.');
  }
  await probe(connection);
  q.connection={...connection};q.status='running';
  item.operationId=crypto.randomUUID();item.status='waiting';item.started=Date.now();item.error=null;
  log(q,'Observing prompt '+item.ordinal+' until ChatGPT finishes');
  await local.set({deskConnection:q.connection});await save(q);
  try{
    const ack=await tell(q.connection,{type:'FLOW_TASK',observeOnly:true,queueId:q.id,
      item:{...item},options:q.options,connection:q.connection});
    if(!ack?.ok)throw Error(ack?.error||'ChatGPT did not accept response observation.');
  }catch(error){
    q.status='paused';item.status='review';item.error=error.message;log(q,error.message);await save(q);
  }
}
async function clickFlowGenerate(q,item){
  if(q.connection.platform!=='flow' || q.status!=='running' || item.status!=='submitting'){
    return {ok:false,dispatched:false,error:'Flow Generate is not awaiting a browser click.'};
  }
  if(item.browserInput){
    return {ok:item.browserInput.state==='released'||item.browserInput.state==='observed',
      dispatched:item.browserInput.state!=='observed',error:'This operation already has a browser-input record.'};
  }
  const connection=q.connection,project=FlowCore.route(connection.url)?.projectId;
  if(!project)return {ok:false,dispatched:false,error:'Connect a Google Flow project before sending.'};
  const target={tabId:connection.tabId};
  let attached=false,pressed=false,dispatched=false;
  const readTarget=async(afterPress=false)=>{
    const tab=await chrome.tabs.get(connection.tabId);
    if(FlowCore.route(tab.url)?.projectId!==project)throw Error('The Flow project changed before the browser click.');
    const state=await tell(connection,{type:'FLOW_BROWSER_TARGET',queueId:q.id,operationId:item.operationId,projectId:project,afterPress});
    if(state?.ok && state.accepted)return state;
    if(!state?.ok)throw Error(state?.error||'The Flow Generate target changed.');
    if(!Number.isFinite(state.x)||!Number.isFinite(state.y)||!Number.isFinite(state.width)||!Number.isFinite(state.height)||state.x<0||state.y<0||
      state.x>=state.width||state.y>=state.height)throw Error('Flow Generate is outside the visible viewport.');
    return state;
  };
  const releaseOutside=()=>chrome.debugger.sendCommand(target,'Input.dispatchMouseEvent',{
    type:'mouseReleased',x:-1,y:-1,button:'left',buttons:0,clickCount:1});
  try{
    if(!chrome.debugger?.attach)throw Error('Enable the browser-input permission for BulkPromptQueue AI in Chrome.');
    await chrome.debugger.attach(target,'1.3');
    attached=true;
    // Measure after attach because Chrome's debugging notice can resize the viewport.
    let point=await readTarget();
    if(point.accepted){
      item.browserInput={operationId:item.operationId,state:'observed',time:Date.now()};await save(q);
      return {ok:true,dispatched:false,accepted:true};
    }
    await chrome.debugger.sendCommand(target,'Input.dispatchMouseEvent',{
      type:'mouseMoved',x:point.x,y:point.y,button:'none',buttons:0});
    point=await readTarget();
    if(point.accepted){
      item.browserInput={operationId:item.operationId,state:'observed',time:Date.now()};await save(q);
      return {ok:true,dispatched:false,accepted:true};
    }
    // Persist the possibility of a send before issuing the first button press.
    item.browserInput={operationId:item.operationId,state:'armed',time:Date.now()};
    await save(q);
    dispatched=true;pressed=true;
    await chrome.debugger.sendCommand(target,'Input.dispatchMouseEvent',{
      type:'mousePressed',x:point.x,y:point.y,button:'left',buttons:1,clickCount:1});
    const afterPress=await readTarget(true);
    if(afterPress.accepted){
      await releaseOutside();pressed=false;
      item.browserInput.state='released';await save(q);
      return {ok:true,dispatched:true,accepted:true};
    }
    if(Math.abs(afterPress.x-point.x)>1 || Math.abs(afterPress.y-point.y)>1){
      throw Error('Flow Generate moved during the browser click. Inspect the project.');
    }
    await chrome.debugger.sendCommand(target,'Input.dispatchMouseEvent',{
      type:'mouseReleased',x:point.x,y:point.y,button:'left',buttons:0,clickCount:1});
    pressed=false;
    item.browserInput.state='released';await save(q);
    return {ok:true,dispatched:true};
  }catch(error){
    if(dispatched){
      item.browserInput={operationId:item.operationId,state:'uncertain',time:Date.now()};await save(q);
    }
    const message=/another debugger|already attached/i.test(error.message)?
      'Close DevTools or another debugger attached to this Flow tab, then retry.':
      'Chrome browser input could not complete the click. '+error.message;
    return {ok:false,dispatched,error:message};
  }finally{
    if(pressed && attached)await releaseOutside().catch(()=>{});
    if(attached)await chrome.debugger.detach(target).catch(()=>{});
  }
}
async function download(q,i,out,j){
  const c=q.connection;
  let url=out.url;
  if(url.startsWith('blob:')){
    if(!url.startsWith('blob:'+new URL(c.url).origin+'/')) throw Error('Media belongs to another origin.');
    const [{result}]=await chrome.scripting.executeScript({target:{tabId:c.tabId,documentIds:[c.doc]},args:[url],func:async src=>{
      const b=await (await fetch(src)).blob();
      if(!/^(image|video)\//.test(b.type)||b.size>24*1024*1024) throw Error('Use the platform download for this file.');
      return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(b);});
    }});
    url=result;
  }else if(!/^https:\/\//.test(url)) throw Error('Unsupported media URL.');
  const name=String(i.ordinal).padStart(4,'0')+'_'+FlowCore.cleanPart(i.text).slice(0,50)+'_'+(j+1);
  downloadName={url,filename:q.options.folder+'/'+name};
  try{return await chrome.downloads.download({url,filename:downloadName.filename,saveAs:false,conflictAction:'uniquify'});}
  finally{downloadName=null;}
}
async function collectDownloads(q,i){
  for(const [j,out] of i.outputs.entries()){
    const d=i.downloads[j]||{};
    if(d.id || d.state==='starting') continue;
    const attempts=(d.attempts||0)+1;
    i.downloads[j]={state:'starting',attempts};await save(q);
    try{i.downloads[j]={id:await download(q,i,out,j),state:'in_progress',attempts};}
    catch(e){i.downloads[j]={state:'interrupted',attempts,error:e.message};log(q,'Download failed for prompt '+i.ordinal+': '+e.message);}
    await save(q);
  }
}
async function finish(q,i,r){
  if(r?.error || r?.cancelled){
    const e=r.error||{message:'Paused before submission'};
    i.error=String(e.message).slice(0,1000);
    const safe=(e.rate || (e.retryable && i.status==='preparing')) && !e.review;
    if(e.rate) q.nextAt=Math.max(q.nextAt||0,Date.now()+e.retryAfter);
    if(r.cancelled && q.status!=='running') i.status=q.status==='stopped'?'skipped':'pending';
    else if(safe && i.attempts<=q.options.maxRetries && q.status==='running'){
      i.status='pending';q.nextAt=Math.max(q.nextAt||0,Date.now()+3000*2**(i.attempts-1));
    }else{
      i.status=e.review?'review':'failed';
      if(q.status!=='stopped') q.status='paused';
    }
    log(q,'Prompt '+i.ordinal+': '+i.error);
  }else{
    i.response=typeof r?.text==='string'?r.text:'';
    i.outputs=(r?.outputs||[]).filter(o=>typeof o.url==='string' && /^(https:|blob:)/.test(o.url)).slice(0,20);
    if(!i.response && !i.outputs.length) return finish(q,i,{error:{message:'No usable response was returned.',review:true}});
    if(r.url && Desk.sameThread(q.connection.url,r.url,q.connection.platform,true)){
      q.connection.url=r.url;
      await rememberConnection(q.connection);
    }
    i.status='completed';i.ended=Date.now();i.error=null;
    log(q,'Completed prompt '+i.ordinal);q.nextAt=Date.now()+q.options.delay;
    await save(q);
    if(q.options.autoDownload) await collectDownloads(q,i);
  }
  await save(q);if(q.status==='running') await schedule(Math.max(Date.now(),q.nextAt||0));
}
async function reconcile(){
  const q=await current();if(!q) return;
  let changed=false;
  for(const item of q.items) for(const d of item.downloads){
    if(d.state==='starting'){
      d.state='interrupted';d.error='Chrome restarted before the download ID was saved. Check Downloads before retrying.';changed=true;
    }else if(d.state==='in_progress' && d.id){
      const [saved]=await chrome.downloads.search({id:d.id});
      if(!saved || saved.state!==d.state){d.state=saved?.state||'interrupted';d.error=saved?.error||null;changed=true;}
    }
  }
  if(changed) await save(q);
  const i=active(q);
  if(!i){await pump(q);return;}
  let message='Page or browser closed during the prompt.';
  if(q.connection.mode==='api'){
    if(apiOperations.has(i.operationId)) return;
    message='Chrome restarted during the API request. Check the provider before retrying.';
  }else{
    try{
      const state=await tell(q.connection,{type:'FLOW_TASK_STATUS'});
      if(state.operationId===i.operationId){
        if(state.finished?.operationId===i.operationId) return finish(q,i,state.finished.result);
        if(Date.now()-i.started<q.options.timeoutMs+90000) return;
        message='Page timed out. Inspect the conversation.';
      }
    }catch{}
  }
  await finish(q,i,{error:{message,review:i.status!=='preparing'}});
}
async function start(m,c){
  const previous=await current();
  if(previous?.items.some(i=>i.downloads.some(d=>['starting','in_progress'].includes(d?.state)))) throw Error('Wait for media downloads to finish before starting another queue.');
  if(previous && (active(previous) || !['complete','stopped'].includes(previous.status))) throw Error('Finish or stop the current queue first.');
  if(previous?.items.some(i=>i.status==='review')) throw Error('Resolve the uncertain submission before starting another queue.');
  if(!c) throw Error('Connect a platform first.');
  if(!Array.isArray(m.prompts)||!m.prompts.length||m.prompts.length>2000) throw Error('Enter 1 to 2,000 prompts.');
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,Number(value)||0));
  const options={delay:clamp(m.delay,0,3600)*1000,maxRetries:clamp(m.retries,0,5),timeoutMs:clamp(m.timeout||600,10,1800)*1000,
    autoDownload:!!m.downloads,folder:FlowCore.folder(m.folder||'BulkPromptQueue AI'),settings:m.settings||null,characterConsistency:!!m.characterConsistency};
  const refs=m.refMap||{};
  const items=m.prompts.map((text,n)=>{
    if(typeof text!=='string'||!text.trim()||text.length>20000) throw Error('Each prompt must contain 1 to 20,000 characters.');
    const names=refs[n+1]??(options.characterConsistency?FlowCore.assetNames(text):[]);
    if(!Array.isArray(names)||names.length>10||names.some(s=>typeof s!=='string'||!s.trim())) throw Error('Check the reference names for prompt '+(n+1));
    return {ordinal:n+1,text:text.trim(),refs:names,status:'pending',attempts:0,downloads:[],outputs:[]};
  });
  const q={id:crypto.randomUUID(),created:Date.now(),status:'running',connection:{...c},options,items,events:[],nextAt:0};
  log(q,'Queue started');
  const updates={[key]:q};
  if(previous){
    const history=(await local.get('deskHistory')).deskHistory||[];
    updates['run:'+previous.id]=previous;
    updates.deskHistory=[{id:previous.id,created:previous.created,platform:previous.connection.platform,count:previous.items.length},...history];
  }
  await local.set(updates);await pump(q);
}
async function resetDesk(){
  clearTimeout(timer);timer=null;
  await chrome.alarms.clear('desk-next').catch(()=>{});
  const q=await current(),saved=(await local.get('deskConnection')).deskConnection;
  // Clear the live run and every saved record before accepting further page messages.
  await local.clear();
  await session.clear();
  apiOperations.clear();downloadName=null;
  const targets=[q?.connection,saved].filter((c,n,list)=>c?.mode==='web' &&
    !list.slice(0,n).some(previous=>previous?.tabId===c.tabId && previous?.doc===c.doc));
  for(const c of targets)tell(c,{type:'DESK_PAGE_RESET'}).catch(()=>{});
  chrome.runtime.sendMessage({type:'PROMPT_DESK_RESET'}).catch(()=>{});
  return {ok:true};
}
async function handle(m,s){
  if(s.id!==chrome.runtime.id) return;
  if(m.type==='FLOW_CHECKPOINT'||m.type==='FLOW_TASK_RESULT'||m.type==='FLOW_BROWSER_CLICK'){
    const q=await current(),i=active(q),c=q?.connection;
    if(!i || c.mode!=='web'||s.tab?.id!==c.tabId||s.documentId!==c.doc||s.frameId!==0||q.id!==m.queueId||i.operationId!==m.operationId) return {ok:false,cancelled:true};
    if(m.type==='FLOW_BROWSER_CLICK')return clickFlowGenerate(q,i);
    if(m.type==='FLOW_TASK_RESULT'){await finish(q,i,m.result);return {ok:true};}
    // Chrome may retain the document's original sender URL after an SPA history change.
    const href=m.href||s.url;
    const follow=['submitting','waiting'].includes(i.status) ||
      (c.platform==='gpt' && i.status==='preparing' && m.followExisting===true);
    if(!Desk.sameThread(c.url,href,c.platform,follow)) return {ok:false,cancelled:true};
    if(c.url!==href){c.url=href;await rememberConnection(c);await save(q);}
    if(q.status!=='running' && i.status==='preparing') return {ok:false,cancelled:true};
    const phases=['preparing','submitting','waiting'];
    if(phases.indexOf(m.phase)>=phases.indexOf(i.status) && m.phase!==i.status){i.status=m.phase;await save(q);}
    if(m.detail){q.message=String(m.detail).slice(0,400);await save(q);}
    return {ok:true};
  }
  if(s.url!==panel) return {ok:false};
  if(m.type==='DESK_RESET')return resetDesk();
  if(m.type==='DESK_CONNECT'){
    const connection=await connect(m);
    const saved=await current();
    if(active(saved) && saved.connection.mode==='web' &&
      saved.connection.tabId===connection.tabId && saved.connection.doc!==connection.doc)await reconcile();
    return {ok:true,connection};
  }
  const c=(await local.get('deskConnection')).deskConnection;
  if(m.type==='DESK_DIAGNOSTICS'){
    if(!c || c.mode!=='web')throw Error('Connect a browser tab before downloading diagnostics.');
    const isFlow=c.platform==='flow';
    const files=isFlow?['flow/core.js','flow/content.js']:['platforms.js','chat.js'];
    const [{documentId}]=await chrome.scripting.executeScript({target:{tabId:c.tabId},files});
    const q=await current();
    const page=await tell({...c,doc:documentId},{type:isFlow?'FLOW_DIAGNOSTICS':'DESK_DIAGNOSTICS',connection:c});
    return {ok:true,diagnostics:{version:chrome.runtime.getManifest().version,platform:c.platform,
      queueStatus:q?.status,itemStatuses:q?.items.map(i=>({ordinal:i.ordinal,status:i.status,attempts:i.attempts})),
      documentMatches:documentId===c.doc,page}};
  }
  if(m.type==='DESK_START'){await start(m,c);return {ok:true};}
  const q=await current();if(!q || q.id!==m.id) throw Error('Queue changed. Reopen the panel.');
  if(m.type==='DESK_PAUSE' || m.type==='DESK_STOP'){
    if(!['running','paused'].includes(q.status)) throw Error('Queue is already closed.');
    const stop=m.type==='DESK_STOP';
    q.status=stop?'stopped':'paused';
    if(stop) for(const i of q.items) if(i.status==='pending') i.status='skipped';
    log(q,stop?'Stopped. Any submitted prompt may finish.':'Paused. Any submitted prompt may finish.');
  }else if(m.type==='DESK_RESUME'){
    if(q.status!=='paused'||active(q)) throw Error('Wait for the submitted response to finish before resuming.');
    const review=q.items.filter(i=>i.status==='review');
    if(review.length===1 && q.connection.platform==='gpt' && q.connection.mode==='web'){
      await observeSubmitted(q,review[0],c);return {ok:true};
    }
    if(review.length)throw Error('Resolve failed or uncertain prompts first.');
    const routeFailures=q.items.filter(i=>i.status==='failed' && /^(Page changed\. Connect the exact chat or project URL again\.|Page is navigating\. Reconnect when it finishes\.)$/.test(i.error||''));
    if(q.items.some(i=>i.status==='failed' && !routeFailures.includes(i))) throw Error('Resolve failed or uncertain prompts first.');
    if(q.connection.mode==='web'){
      if(c?.tabId===q.connection.tabId && c.mode==='web' && Desk.sameThread(q.connection.url,c.url,q.connection.platform,true)){
        q.connection={...c};
      }
      await probe(q.connection);
      for(const i of routeFailures){i.status='pending';i.error=null;i.attempts=0;}
    }
    const latest=(await local.get('deskConnection')).deskConnection;
    if(latest?.mode!==q.connection.mode || !Desk.sameThread(latest.url,q.connection.url,q.connection.platform,false) || latest.model!==q.connection.model) throw Error('Reconnect to the original conversation or model.');
    q.connection={...latest,url:q.connection.url};q.status='running';log(q,'Resumed');
  }else if(['DESK_SKIP','DESK_RETRY'].includes(m.type)){
    const i=q.items.find(v=>v.ordinal===m.ordinal);
    if(!i || !['review','failed','pending'].includes(i.status)||q.status==='running') throw Error('Pause before changing this prompt.');
    if(m.type==='DESK_RETRY' && q.status==='stopped') q.status='paused';
    i.status=m.type==='DESK_SKIP'?'skipped':'pending';i.attempts=0;i.error=null;
    log(q,'Prompt '+i.ordinal+' marked '+i.status);
  }else if(m.type==='DESK_DOWNLOAD'){
    const i=q.items.find(v=>v.ordinal===m.ordinal && v.status==='completed');
    if(!i) throw Error('No completed media.');
    for(const d of i.downloads) if(d?.state==='interrupted'){delete d.id;}
    await collectDownloads(q,i);
  }else throw Error('Unknown queue action.');
  await save(q);await pump(q);return {ok:true};
}
chrome.runtime.onMessage.addListener((m,s,respond)=>{
  if(!/^(DESK_|FLOW_CHECKPOINT$|FLOW_TASK_RESULT$|FLOW_BROWSER_CLICK$)/.test(m?.type||'')) return;
  lock(()=>handle(m,s)).then(respond,e=>respond({ok:false,error:e.message}));return true;
});
chrome.alarms.onAlarm.addListener(a=>{if(a.name.startsWith('desk-')) lock(reconcile).catch(console.error);});
chrome.runtime.onStartup.addListener(()=>lock(reconcile).catch(console.error));
chrome.tabs.onRemoved.addListener(id=>lock(async()=>{const q=await current();if(q?.connection.tabId===id && q.status==='running'){
  if(active(q)) await reconcile();else{q.status='paused';log(q,'Connected tab closed. Reconnect and resume.');await save(q);}
}}).catch(console.error));
chrome.downloads.onChanged.addListener(change=>lock(async()=>{
  if(!change.state)return;
  const q=await current();if(!q)return;
  for(const i of q.items){
    const d=i.downloads.find(v=>v?.id===change.id);
    if(d){
      d.state=change.state.current;d.error=change.error?.current||null;await save(q);
      if(d.state==='interrupted' && (d.attempts||1)<3){delete d.id;await collectDownloads(q,i);}
      return;
    }
  }
}).catch(console.error));
chrome.downloads.onDeterminingFilename.addListener((item,suggest)=>{
  if(!downloadName || downloadName.url!==item.url){suggest();return;}
  const suffix={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/avif':'avif','video/mp4':'mp4','video/webm':'webm'}[item.mime];
  suggest({filename:downloadName.filename+(suffix?'.'+suffix:''),conflictAction:'uniquify'});
});

