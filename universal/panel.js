'use strict';
const $=id=>document.getElementById(id), local=chrome.storage.local;
const draftFields=['platform','url','mode','model','authorized','enter','prompts','delay','retries','timeout','folder','downloads','refs','consistency','flowMode','videoType','outputs','aspect','duration','flowModel'];
const cssKeys=['input','send','busy','reply','done'];
let promptFormat='lines',connection,queue,historyList=[],page=0,resetting=false,resetEpoch=0;
function node(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;}
const version=node('span','v'+chrome.runtime.getManifest().version);
version.id='version';
document.querySelector('header').append(version);
$('urlInfo').onclick=()=>{
  $('urlHelp').hidden=!$('urlHelp').hidden;
  $('urlInfo').setAttribute('aria-expanded',String(!$('urlHelp').hidden));
};
const diagnostics=node('button','Download diagnostics');
diagnostics.id='diagnostics';
$('supportTools').append(diagnostics);
diagnostics.onclick=async()=>{
  try{
    notice('');
    const r=await message('DESK_DIAGNOSTICS');
    const url=URL.createObjectURL(new Blob([JSON.stringify(r.diagnostics,null,2)],{type:'application/json'}));
    try{await chrome.downloads.download({url,filename:'BulkPromptQueue AI/diagnostics-'+chrome.runtime.getManifest().version+'.json',saveAs:false,conflictAction:'uniquify'});}
    finally{setTimeout(()=>URL.revokeObjectURL(url),30000);}
    notice('Diagnostics downloaded. The report contains control counts and media-loading state. Prompts and response text are excluded.');
  }catch(error){notice(error.message);}
};
function notice(s){$('notice').textContent=s;$('notice').hidden=!s;}
function action(id,fn){$(id).onclick=async()=>{try{notice('');await fn();}catch(e){notice(e.message);}};}
async function message(type,fields={}){
  const r=await chrome.runtime.sendMessage({type,...fields});
  if(!r?.ok) throw Error(r?.error||'Extension background unavailable. Reopen the panel.');
  return r;
}
for(const [key,p] of Object.entries(Desk.platforms)) $('platform').add(new Option(key==='custom'?'Connect custom URL':p.name,key));
for(const [i,k] of cssKeys.entries()){
  const label=node('label',['Prompt input','Send button','Busy or Stop control','Assistant reply container','Completed reply marker'][i]);
  const input=node('input');input.id='css-'+k;input.spellcheck=false;label.append(input);$('fields').append(label);draftFields.push(input.id);
}
function getFields(){return Object.fromEntries(draftFields.map(k=>[k,$(k).type==='checkbox'?$(k).checked:$(k).value]));}
const defaultDraft={...getFields(),platform:'flow',url:Desk.platforms.flow.home,mode:'web'};
const resetNotice='Reset complete. All saved extension data is cleared and default settings are restored.';
function applyDraft(draft){
  for(const k of draftFields){const v=draft[k]??defaultDraft[k];if($(k).type==='checkbox')$(k).checked=v;else $(k).value=v;}
}
function clearPanel(){
  applyDraft(defaultDraft);promptFormat='lines';connection=null;queue=null;historyList=[];page=0;
  $('secret').value='';$('file').value='';$('file').disabled=false;$('urlHelp').hidden=true;$('urlInfo').setAttribute('aria-expanded','false');
  for(const detail of document.querySelectorAll('details'))detail.open=false;
  render();
}
let draftWrites=Promise.resolve();
function persist(){
  if(resetting)return draftWrites;
  const epoch=resetEpoch,data={...getFields(),promptFormat};
  draftWrites=draftWrites.catch(()=>{}).then(()=>epoch===resetEpoch?local.set({deskDraft:data}):undefined);
  draftWrites.catch(e=>notice(e.message));return draftWrites;
}
function selected(){try{return Desk.platform($('url').value);}catch{return $('platform').value;}}
function mode(){return Desk.platforms[selected()].api?$('mode').value:'web';}
function defaultMode(platform){return platform.defaultMode || (platform.api?'api':'web');}
function css(){return Object.fromEntries(cssKeys.filter(k=>$('css-'+k).value.trim()).map(k=>[k,$('css-'+k).value.trim()]));}
function connected(){
  if(!connection) return false;
  try{return connection.url===Desk.url($('url').value).href && connection.mode===mode() && (mode()==='api'?connection.model===$('model').value.trim():!!connection.enter===$('enter').checked && JSON.stringify(connection.selectors||{},cssKeys)===JSON.stringify(css(),cssKeys) && (selected()==='flow'||$('authorized').checked));}catch{return false;}
}
function lines(raw){return raw.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);}
function prompts(){return promptFormat==='csv'?Desk.parseCSV($('prompts').value,false):lines($('prompts').value);}
function showPrompts(values){
  promptFormat=values.some(s=>/[\r\n]/.test(s))?'csv':'lines';
  $('prompts').value=values.map(s=>promptFormat==='csv'?'"'+s.replace(/"/g,'""')+'"':s).join('\n');
}
function update(){
  const key=selected(),api=mode()==='api';
  let list=[],promptError='';
  try{list=prompts();}catch(e){promptError=e.message;}
  $('modeLabel').hidden=!Desk.platforms[key].api;$('api').hidden=!api;
  $('selectors').hidden=api||key==='flow';$('flowSettings').hidden=key!=='flow';$('webConsent').hidden=api||key==='flow';
  $('connection').textContent=connected()?'Connected · '+Desk.platforms[connection.platform].name+' · '+(api?connection.model:connection.url):'Connect to verify this URL and its controls.';
  $('promptLabel').textContent=promptFormat==='csv'?'One prompt per CSV row':'One prompt per line';
  $('promptHint').textContent=promptError || (promptFormat==='csv'?'CSV quotes keep multiline prompts together. Keep the quotes when editing.':'');
  $('promptHint').hidden=!$('promptHint').textContent;
  $('prompts').setAttribute('aria-invalid',String(!!promptError));
  $('count').textContent=promptError?'Check prompt formatting':list.length+' prompts';
  $('clearImport').hidden=!$('prompts').value.trim();
  $('start').disabled=resetting||!connected()||!!promptError||!list.length || (queue && (!['complete','stopped'].includes(queue.status)||queue.items.some(i=>['preparing','submitting','waiting','review'].includes(i.status))));
}
$('platform').onchange=()=>{const p=Desk.platforms[$('platform').value];$('url').value=p.home;$('model').value=p.model||'';$('secret').value='';$('mode').value=defaultMode(p);$('authorized').checked=false;cssKeys.forEach(k=>$('css-'+k).value='');$('enter').checked=false;update();persist();};
$('url').onchange=()=>{try{const key=Desk.platform($('url').value);if(key!==$('platform').value){$('platform').value=key;$('mode').value=defaultMode(Desk.platforms[key]);$('model').value=Desk.platforms[key].model||'';$('secret').value='';$('authorized').checked=false;cssKeys.forEach(k=>$('css-'+k).value='');$('enter').checked=false;}}catch{}update();persist();};
for(const id of draftFields){$(id).addEventListener('input',()=>{update();persist();});}
action('connect',async()=>{
  const epoch=resetEpoch;
  const url=Desk.url($('url').value), platform=Desk.platform(url.href), api=mode()==='api';
  if(!api && platform!=='flow' && !$('authorized').checked) throw Error('Check that your provider permits this browser workflow, or use the provider API where available.');
  const host=api?Desk.platforms[platform].api:url.origin;
  const granted=await chrome.permissions.request({origins:[host+'/*']});
  if(epoch!==resetEpoch || resetting)return;
  if(!granted) throw Error('Chrome needs access to the selected site to connect.');
  $('connect').disabled=true;$('connection').textContent='Checking connection…';
  try{
    const r=await message('DESK_CONNECT',{url:url.href,mode:mode(),secret:$('secret').value,model:$('model').value,selectors:css(),enter:$('enter').checked});
    if(epoch!==resetEpoch || resetting)return;
    connection=r.connection;$('secret').value='';
  }catch(e){connection=null;throw e;}finally{$('connect').disabled=false;update();}
});
$('file').onchange=async()=>{
  const epoch=resetEpoch;
  try{
    const f=$('file').files[0];if(!f)return;
    $('file').disabled=true;
    if(f.size>5*1024*1024) throw Error('Choose a TXT or CSV file under 5 MB.');
    const raw=(await f.text()).replace(/^\uFEFF/,'');
    if(epoch!==resetEpoch || resetting)return;
    const rows=/\.csv$/i.test(f.name)?Desk.parseCSV(raw):raw.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    if(!rows.length) throw Error('The file contains no prompts.');
    const values=[...prompts(),...rows];
    if(values.length>2000) throw Error('A queue can contain up to 2,000 prompts.');
    showPrompts(values);update();persist();notice('');
  }catch(e){if(epoch===resetEpoch)notice(e.message);}finally{if(epoch===resetEpoch){$('file').value='';$('file').disabled=false;}}
};
action('clearImport',()=>{showPrompts([]);update();persist();});
action('reset',async()=>{
  resetEpoch++;resetting=true;document.querySelector('main').inert=true;
  $('reset').disabled=true;$('reset').textContent='Resetting…';$('connect').disabled=true;update();
  try{
    await draftWrites.catch(()=>{});
    await message('DESK_RESET');
    clearPanel();notice(resetNotice);
  }finally{resetting=false;document.querySelector('main').inert=false;$('reset').disabled=false;$('reset').textContent='Reset';$('connect').disabled=false;$('file').disabled=false;update();}
  $('connect').focus();
});
action('start',async()=>{
  $('start').disabled=true;
  try{
    const flow=selected()==='flow',sync=flow && $('flowMode').value;
    await message('DESK_START',{prompts:prompts(),delay:$('delay').value,retries:$('retries').value,timeout:$('timeout').value,
      folder:$('folder').value,downloads:$('downloads').checked,refMap:flow && $('refs').value?JSON.parse($('refs').value):{},
      characterConsistency:flow && $('consistency').checked,settings:sync?{mode:sync,videoType:$('videoType').value,outputs:$('outputs').value,aspect:$('aspect').value,duration:$('duration').value,model:$('flowModel').value}:null});
    page=0;await refresh();
  }finally{update();}
});
function command(parent,title,type,ordinal){
  const b=node('button',title);parent.append(b);b.onclick=async()=>{
    if(type==='RETRY' && queue.items[ordinal-1].status==='review' && !confirm('The provider may already have received this prompt. Queue it again?')) return;
    try{notice('');b.disabled=true;await message('DESK_'+type,{id:queue.id,ordinal});await refresh();}catch(e){notice(e.message);}finally{b.disabled=false;}
  };
}
function render(){
  $('run').hidden=!queue;
  if(queue){
    const q=queue,done=q.items.filter(i=>i.status==='completed').length,ended=q.items.filter(i=>['completed','skipped'].includes(i.status)).length;
    $('runLabel').textContent=Desk.platforms[q.connection.platform].name+' · '+q.status+' · '+done+'/'+q.items.length+' completed';
    $('progress').max=q.items.length;$('progress').value=ended;$('message').textContent=q.message;
    $('actions').replaceChildren();if(q.status==='running') command($('actions'),'Pause','PAUSE');
    if(q.status==='paused') command($('actions'),'Resume','RESUME');
    if(['paused','running'].includes(q.status)) command($('actions'),'Stop','STOP');
    page=Math.min(page,Math.floor((q.items.length-1)/20));
    $('items').replaceChildren();for(const i of q.items.slice(page*20,page*20+20)){
      const row=node('li'),label=['preparing','waiting','submitting'].includes(i.status)?'processing · '+i.status:i.status;
      row.dataset.status=i.status;
      const status=node('strong',i.ordinal+' · '+label);status.className='prompt-status';
      row.append(status,node('div',i.text.slice(0,200)));
      if(i.error)row.append(node('small',i.error));
      if(i.response || i.outputs.length){
        const details=node('details');details.append(node('summary','View output'),node('pre',i.response||''));
        for(const o of i.outputs){const a=node('a','Open '+o.kind);a.href=o.url;a.target='_blank';a.rel='noopener noreferrer';details.append(a,node('br'));}
        row.append(details);
        if(i.outputs.length){command(row,'Download media','DOWNLOAD',i.ordinal);row.append(node('small',i.downloads.map(d=>d.state).join(', ')));}
      }
      if(q.status!=='running' && ['failed','review','pending'].includes(i.status)){
        const canWatch=i.status==='review' && q.connection.platform==='gpt' && q.connection.mode==='web';
        if(i.status!=='pending' && !canWatch) command(row,'Retry','RETRY',i.ordinal);
        command(row,'Skip','SKIP',i.ordinal);
      }
      $('items').append(row);
    }
    $('pageLabel').textContent='Page '+(page+1)+' of '+Math.ceil(q.items.length/20);$('back').disabled=!page;$('next').disabled=(page+1)*20>=q.items.length;
  }else{
    $('items').replaceChildren();$('actions').replaceChildren();$('runLabel').textContent='';$('message').textContent='';
    $('progress').max=1;$('progress').value=0;$('pageLabel').textContent='';$('back').disabled=true;$('next').disabled=true;
  }
  const selection=$('history').value;$('history').replaceChildren();
  if(queue)$('history').add(new Option('Current queue','current'));
  for(const h of historyList)$('history').add(new Option(new Date(h.created).toLocaleString()+' · '+Desk.platforms[h.platform].name+' · '+h.count,h.id));
  if([...$('history').options].some(o=>o.value===selection))$('history').value=selection;
  $('exportTxt').disabled=$('exportJson').disabled=!$('history').options.length;update();
}
action('back',()=>{page--;render();});action('next',()=>{page++;render();});
async function refresh(){
  const epoch=resetEpoch;
  const data=await local.get(['deskRun','deskHistory','deskConnection']);
  if(epoch!==resetEpoch)return;
  if(connection && data.deskConnection?.doc===connection.doc && data.deskConnection?.tabId===connection.tabId && $('url').value===connection.url) $('url').value=data.deskConnection.url;
  queue=data.deskRun;historyList=data.deskHistory||[];connection=data.deskConnection;render();
}
async function exportRun(json){
  const id=$('history').value,q=id==='current'?queue:(await local.get('run:'+id))['run:'+id];
  const content=json?JSON.stringify(q,null,2):q.items.map(i=>['# '+i.ordinal+' · '+i.status,i.text,i.response||'',...i.outputs.map(o=>o.url),i.error||''].filter(Boolean).join('\n\n')).join('\n\n────────\n\n');
  const url=URL.createObjectURL(new Blob([content],{type:json?'application/json':'text/plain;charset=utf-8'}));
  try{await chrome.downloads.download({url,filename:'BulkPromptQueue AI/'+q.id+(json?'.json':'.txt'),saveAs:false,conflictAction:'uniquify'});}finally{setTimeout(()=>URL.revokeObjectURL(url),30000);}
}
action('exportTxt',()=>exportRun(false));action('exportJson',()=>exportRun(true));
async function init(){
  const epoch=resetEpoch,saved=(await local.get('deskDraft')).deskDraft;
  if(epoch!==resetEpoch)return;
  const migrateFolder=saved?.folder==='PromptQueue AI';
  const draft=migrateFolder?{...saved,folder:defaultDraft.folder}:(saved||defaultDraft);
  applyDraft(draft);
  promptFormat=draft.promptFormat==='csv'?'csv':'lines';
  if(migrateFolder)await persist();
  if(draft.imported?.length){showPrompts([...draft.imported,...prompts()]);await persist();}
  await refresh();
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local' && ['deskRun','deskConnection','deskHistory'].some(k=>changes[k]))refresh().catch(e=>notice(e.message));});
}
chrome.runtime.onMessage.addListener((m,s,respond)=>{
  if(s.id!==chrome.runtime.id || m?.type!=='PROMPT_DESK_RESET')return;
  resetEpoch++;clearPanel();notice(resetNotice);respond({ok:true});
});
init().catch(e=>notice(e.message));

