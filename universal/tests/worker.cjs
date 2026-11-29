const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
function harness(){
  const data={},secrets={},events={},responses=[],sent=[],inputCalls=[],deliveries=[],clearedAlarms=[],broadcasts=[];
  const native={target:{ok:true,x:200,y:150,width:800,height:600}};
  let tabURL='https://chatgpt.com/';
  let documentId='doc';
  let routeProof={ok:true,ready:true};
  const event=name=>({addListener:f=>events[name]=f});
  const local={get:async k=>typeof k==='string'?{[k]:structuredClone(data[k])}:structuredClone(data),
    set:async o=>Object.assign(data,structuredClone(o)),remove:async keys=>{for(const k of keys)delete data[k];},clear:async()=>{for(const k of Object.keys(data))delete data[k];},setAccessLevel:async()=>{}};
  const chrome={
    storage:{local,session:{get:async k=>({[k]:secrets[k]}),set:async o=>Object.assign(secrets,o),remove:async keys=>{for(const k of keys)delete secrets[k];},clear:async()=>{for(const k of Object.keys(secrets))delete secrets[k];}}},
    runtime:{id:'ext',getURL:p=>'chrome-extension://ext/'+p,onMessage:event('message'),onStartup:event('startup'),sendMessage:async m=>{broadcasts.push(m);}},
    sidePanel:{setPanelBehavior:async()=>{}},alarms:{create:async()=>{},clear:async name=>{clearedAlarms.push(name);return true;},onAlarm:event('alarm')},
    tabs:{onRemoved:event('removed'),query:async()=>[{id:7,url:tabURL,active:true,status:'complete'}],
      get:async id=>({id,url:tabURL,status:'complete'}),
      sendMessage:async(id,m,options)=>{
        sent.push(m);deliveries.push({id,options,m});
        if(m.type==='FLOW_BROWSER_TARGET')return typeof native.target==='function'?native.target(m):structuredClone(native.target);
        if(m.type==='DESK_PAGE_RESET' && native.resetError)throw Error('Test page is unavailable');
        if(m.type==='FLOW_TASK' && native.taskReply)return native.taskReply;
        return m.type==='DESK_ROUTE_CONFIRM'?routeProof:{ok:true,ready:true};}},
    debugger:{
      attach:async(target,version)=>{inputCalls.push({action:'attach',target,version});if(native.attachError)throw Error(native.attachError);},
      sendCommand:async(target,method,params)=>{
        inputCalls.push({action:'input',target,method,params,ledger:structuredClone(data.deskRun?.items[0].browserInput)});
        if(native.commandError===params.type)throw Error('Test transport disconnected');
        await native.afterInput?.(params);
      },
      detach:async target=>{inputCalls.push({action:'detach',target});}
    },
    scripting:{executeScript:async()=>[{documentId,result:tabURL}]},
    downloads:{search:async()=>[{state:'complete'}],onChanged:event('download'),onDeterminingFilename:event('filename')}
  };
  const fetch=async(url,options)=>{
    if(options?.method!=='POST')return {ok:true,json:async()=>({id:'test-model'})};
    return new Promise(resolve=>responses.push(resolve));
  };
  const ctx=vm.createContext({chrome,fetch,crypto,URL,console,AbortSignal,Date,setTimeout:()=>0,clearTimeout(){}});
  ctx.importScripts=(...files)=>files.forEach(file=>vm.runInContext(fs.readFileSync('universal/'+file,'utf8'),ctx));
  vm.runInContext(fs.readFileSync('universal/worker.js','utf8'),ctx);
  const send=(m,s={id:'ext',url:'chrome-extension://ext/panel.html'})=>new Promise(resolve=>events.message(m,s,resolve));
  const drain=()=>vm.runInContext('lock(async()=>{})',ctx);
  return {data,secrets,send,ctx,responses,drain,sent,inputCalls,deliveries,native,clearedAlarms,broadcasts,setURL:u=>tabURL=u,setProof:p=>routeProof=p,setDocument:id=>documentId=id};
}
async function begin(h){
  assert.equal((await h.send({type:'DESK_CONNECT',url:'https://chatgpt.com/',mode:'api',secret:'TEST_SECRET',model:'test-model'})).ok,true);
  assert.equal((await h.send({type:'DESK_START',prompts:['one','two'],delay:0,retries:2})).ok,true);
  return h.data.deskRun;
}
const response=()=>({ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:'Answer'}}]})});
async function resolve(h,value){h.responses.shift()(value);await new Promise(r=>setImmediate(r));await h.drain();}
test('API requests preserve pause and keep keys outside local history',async()=>{
  const h=harness(),q=await begin(h);assert.equal(h.responses.length,1);
  await h.send({type:'DESK_PAUSE',id:q.id});await resolve(h,response());
  assert.equal(h.data.deskRun.items[0].status,'completed');
  assert.equal(h.data.deskRun.items[1].status,'pending');assert.equal(h.responses.length,0);
  assert.equal(JSON.stringify(h.data).includes('TEST_SECRET'),false);
  await h.send({type:'DESK_RESUME',id:q.id});assert.equal(h.responses.length,1);
  await resolve(h,response());await vm.runInContext('lock(reconcile)',h.ctx);
  assert.equal(h.data.deskRun.status,'complete');
});
test('rate limits respect Retry-After and do not immediately resend',async()=>{
  const h=harness(),q=await begin(h),before=Date.now();
  await resolve(h,{ok:false,status:429,headers:{get:()=> '120'}});
  assert.equal(h.data.deskRun.items[0].status,'pending');
  assert.ok(h.data.deskRun.nextAt>=before+120000);
  await vm.runInContext('lock(reconcile)',h.ctx);assert.equal(h.responses.length,0);
});
test('uncertain API failure requires review and blocks a replacement queue',async()=>{
  const h=harness(),q=await begin(h);
  await resolve(h,{ok:false,status:503});
  assert.equal(h.data.deskRun.items[0].status,'review');
  const r=await h.send({type:'DESK_START',prompts:['replacement']});
  assert.equal(r.ok,false);
  await h.send({type:'DESK_SKIP',id:q.id,ordinal:1});
  assert.equal((await h.send({type:'DESK_RESUME',id:q.id})).ok,true);
});
test('stop skips pending prompts and preserves a response already in flight',async()=>{
  const h=harness(),q=await begin(h);
  await h.send({type:'DESK_STOP',id:q.id});await resolve(h,response());
  assert.equal(h.data.deskRun.status,'stopped');
  assert.equal(h.data.deskRun.items[0].status,'completed');
  assert.equal(h.data.deskRun.items[1].status,'skipped');
});
test('watchdog reconciles downloads after a worker restart',async()=>{
  const h=harness();await begin(h);
  const q=h.data.deskRun;q.status='complete';
  q.items.forEach(i=>i.status='completed');
  q.items[0].downloads=[{id:1,state:'in_progress'}];
  q.items[1].downloads=[{state:'starting'}];
  await vm.runInContext('lock(reconcile)',h.ctx);
  assert.equal(h.data.deskRun.items[0].downloads[0].state,'complete');
  assert.equal(h.data.deskRun.items[1].downloads[0].state,'interrupted');
});
test('new-chat route promotion persists before the next queued prompt',async()=>{
  const h=harness();h.data.deskConnection={url:'https://chatgpt.com/',tabId:7,doc:'doc',platform:'gpt',mode:'web',selectors:{}};
  await h.send({type:'DESK_START',prompts:['first','second']});
  let q=h.data.deskRun;
  const sender={id:'ext',tab:{id:7},documentId:'doc',frameId:0,url:'https://chatgpt.com/'};
  const checkpoint=phase=>h.send({type:'FLOW_CHECKPOINT',queueId:q.id,operationId:q.items[0].operationId,phase},sender);
  await checkpoint('submitting');
  h.setURL('https://chatgpt.com/c/new');sender.url='https://chatgpt.com/c/new';
  assert.equal((await checkpoint('waiting')).ok,true);
  assert.equal(h.data.deskRun.connection.url,sender.url);
  await h.send({type:'FLOW_TASK_RESULT',queueId:q.id,operationId:q.items[0].operationId,result:{text:'Complete',url:sender.url}},sender);
  h.data.deskRun.nextAt=0;await vm.runInContext('lock(reconcile)',h.ctx);
  assert.equal(h.sent.filter(m=>m.type==='FLOW_TASK').length,2);
  assert.equal(h.data.deskRun.items[1].status,'preparing');
});
test('Resume repairs the saved pre-submission URL failure',async()=>{
  const h=harness();h.data.deskConnection={url:'https://chatgpt.com/',tabId:7,doc:'doc',platform:'gpt',mode:'web',selectors:{}};
  await h.send({type:'DESK_START',prompts:['first','second']});
  const q=h.data.deskRun;q.status='paused';q.items[0].status='failed';q.items[0].error='Page changed. Connect the exact chat or project URL again.';
  h.setURL('https://chatgpt.com/c/new');
  assert.equal((await h.send({type:'DESK_RESUME',id:q.id})).ok,true);
  assert.equal(h.data.deskRun.connection.url,'https://chatgpt.com/c/new');
  assert.equal(h.data.deskRun.items[0].status,'preparing');
});
test('Resume observes the GPT response already submitted and advances only after its result',async()=>{
  const h=harness();
  h.data.deskConnection={url:'https://chatgpt.com/c/thread',tabId:7,doc:'doc',platform:'gpt',mode:'web',selectors:{}};
  h.setURL(h.data.deskConnection.url);
  await h.send({type:'DESK_START',prompts:['first','second'],delay:0});
  const q=h.data.deskRun,oldID=q.items[0].operationId;
  q.status='paused';q.items[0].status='review';q.items[0].error='The temporary conversation changed without the submitted user message. Inspect the chat.';
  assert.equal((await h.send({type:'DESK_RESUME',id:q.id})).ok,true);
  const observing=h.sent.filter(m=>m.type==='FLOW_TASK').at(-1);
  assert.equal(observing.observeOnly,true);
  assert.notEqual(observing.item.operationId,oldID);
  assert.equal(h.data.deskRun.items[0].attempts,1);
  assert.equal(h.data.deskRun.items[0].status,'waiting');
  assert.equal(h.data.deskRun.items[1].status,'pending');
  const sender={id:'ext',tab:{id:7},documentId:'doc',frameId:0,url:h.data.deskConnection.url};
  await h.send({type:'FLOW_TASK_RESULT',queueId:q.id,operationId:observing.item.operationId,
    result:{text:'Existing response',url:sender.url}},sender);
  h.data.deskRun.nextAt=0;await vm.runInContext('lock(reconcile)',h.ctx);
  assert.equal(h.data.deskRun.items[0].status,'completed');
  assert.equal(h.sent.filter(m=>m.type==='FLOW_TASK' && !m.observeOnly).length,2);
  assert.equal(h.data.deskRun.items[1].status,'preparing');
});
test('a restoring GPT document waits without consuming retries or sending a task',async()=>{
  const h=harness();
  h.data.deskConnection={url:'https://chatgpt.com/c/local-chatgpt%3A00000000-1111-4222-8333-444444444444',tabId:7,doc:'doc',platform:'gpt',mode:'web',selectors:{}};
  h.setURL('https://chatgpt.com/c/thread');h.setProof({ok:false,pending:true});
  await h.send({type:'DESK_START',prompts:['one'],retries:0});
  assert.equal(h.data.deskRun.status,'running');
  assert.equal(h.data.deskRun.items[0].status,'pending');
  assert.equal(h.data.deskRun.items[0].attempts,0);
  assert.equal(h.sent.filter(m=>m.type==='FLOW_TASK').length,0);
  h.setProof({ok:true});h.data.deskRun.nextAt=0;
  await vm.runInContext('lock(reconcile)',h.ctx);
  assert.equal(h.data.deskRun.items[0].status,'preparing');
  assert.equal(h.data.deskRun.items[0].attempts,1);
  assert.equal(h.sent.filter(m=>m.type==='FLOW_TASK').length,1);
});
test('connecting the refreshed Flow document resolves an orphaned waiting item without replay',async()=>{
  const h=harness(),url='https://flow.google.com/project/project';
  h.setURL(url);
  h.data.deskConnection={url,tabId:7,doc:'doc',platform:'flow',mode:'web',selectors:{}};
  await h.send({type:'DESK_START',prompts:['first','second']});
  h.data.deskRun.items[0].status='waiting';
  h.setDocument('refreshed-document');
  const result=await h.send({type:'DESK_CONNECT',url,mode:'web'});
  assert.equal(result.ok,true);
  assert.equal(h.data.deskConnection.doc,'refreshed-document');
  assert.equal(h.data.deskRun.status,'paused');
  assert.equal(h.data.deskRun.items[0].status,'review');
  assert.equal(h.data.deskRun.items[1].status,'pending');
  assert.equal(h.sent.filter(m=>m.type==='FLOW_TASK').length,1);
});

async function flowOperation(h,phase='submitting'){
  const url='https://flow.google.com/project/original';
  h.setURL(url);
  h.data.deskConnection={url,tabId:7,doc:'doc',platform:'flow',mode:'web',selectors:{}};
  assert.equal((await h.send({type:'DESK_START',prompts:['first','second']})).ok,true);
  const q=h.data.deskRun;
  const sender={id:'ext',tab:{id:7},documentId:'doc',frameId:0,url};
  const message={type:'FLOW_BROWSER_CLICK',queueId:q.id,operationId:q.items[0].operationId};
  if(phase!=='preparing')assert.equal((await h.send({...message,type:'FLOW_CHECKPOINT',phase},sender)).ok,true);
  return {q,sender,message};
}

test('Flow native input is bound to the extension, tab, document, frame and operation',async()=>{
  const h=harness(),{message,sender}=await flowOperation(h);
  for(const extra of [{tab:{id:8}},{documentId:'other'},{frameId:1}]){
    assert.equal((await h.send(message,{...sender,...extra})).ok,false);
  }
  for(const extra of [{queueId:'other'},{operationId:'other'}]){
    assert.equal((await h.send({...message,...extra},sender)).ok,false);
  }
  assert.equal((await h.send(message)).ok,false);
  assert.equal(h.inputCalls.length,0);
  // Foreign runtime IDs are ignored before handling any browser input.
  assert.equal(await h.send(message,{...sender,id:'another-extension'}),undefined);
  assert.equal(h.inputCalls.length,0);
});

test('Flow native input rejects the wrong platform, phase or paused queue',async()=>{
  for(const variation of ['platform','phase','paused']){
    const h=harness(),{message,sender}=await flowOperation(h,variation==='phase'?'preparing':'submitting');
    if(variation==='platform')h.data.deskRun.connection.platform='gpt';
    if(variation==='paused')h.data.deskRun.status='paused';
    assert.equal((await h.send(message,sender)).dispatched,false);
    assert.equal(h.inputCalls.length,0);
  }
});

test('Flow native input persists its send record before one press and cannot replay it',async()=>{
  const h=harness(),{message,sender}=await flowOperation(h);
  assert.equal((await h.send(message,sender)).ok,true);
  const events=h.inputCalls.filter(c=>c.action==='input');
  assert.deepEqual(events.map(c=>c.params.type),['mouseMoved','mousePressed','mouseReleased']);
  assert.ok(events.every(c=>c.method==='Input.dispatchMouseEvent' && c.target.tabId===7));
  const press=events.find(c=>c.params.type==='mousePressed');
  assert.equal(press.ledger.state,'armed');
  assert.equal(press.ledger.operationId,message.operationId);
  assert.equal(h.inputCalls.at(-1).action,'detach');
  assert.equal(h.data.deskRun.items[0].browserInput.state,'released');
  const count=h.inputCalls.length;
  assert.equal((await h.send(message,sender)).ok,true);
  assert.equal(h.inputCalls.length,count);
  assert.ok(h.deliveries.filter(d=>d.m.type==='FLOW_BROWSER_TARGET').every(d=>d.options.documentId==='doc'));
});

test('a persisted uncertain Flow press is never automatically replayed',async()=>{
  for(const state of ['armed','uncertain']){
    const h=harness(),{message,sender}=await flowOperation(h);
    h.data.deskRun.items[0].browserInput={operationId:message.operationId,state};
    const result=await h.send(message,sender);
    assert.equal(result.ok,false);assert.equal(result.dispatched,true);
    assert.equal(h.inputCalls.length,0);
  }
});

test('Flow refuses a changed project, missing target or invalid coordinates before pressing',async()=>{
  for(const variation of ['project','covered','coordinates']){
    const h=harness(),{message,sender}=await flowOperation(h);
    if(variation==='project')h.setURL('https://flow.google.com/project/other');
    if(variation==='covered')h.native.target={ok:false,error:'Generate is covered'};
    if(variation==='coordinates')h.native.target.x=900;
    const result=await h.send(message,sender);
    assert.equal(result.ok,false);assert.equal(result.dispatched,false);
    assert.equal(h.inputCalls.some(c=>c.params?.type==='mousePressed'),false);
    assert.equal(h.data.deskRun.items[0].browserInput,undefined);
    assert.equal(h.inputCalls.at(-1).action,'detach');
  }
});

test('Flow leaves an existing debugger alone and allows retry after a pre-press failure',async()=>{
  const h=harness(),{message,sender}=await flowOperation(h);
  h.native.attachError='Another debugger is already attached';
  const result=await h.send(message,sender);
  assert.equal(result.dispatched,false);assert.match(result.error,/Close DevTools/);
  assert.deepEqual(h.inputCalls.map(c=>c.action),['attach']);
  assert.equal(h.data.deskRun.items[0].browserInput,undefined);
  h.native.attachError=null;
  assert.equal((await h.send(message,sender)).ok,true);
});

test('Flow cancels outside the button if it moves on press and does not click again',async()=>{
  const h=harness(),{message,sender}=await flowOperation(h);
  h.native.afterInput=params=>{if(params.type==='mousePressed')h.native.target.x+=40;};
  const result=await h.send(message,sender);
  assert.equal(result.ok,false);assert.equal(result.dispatched,true);
  assert.equal(h.data.deskRun.items[0].browserInput.state,'uncertain');
  const release=h.inputCalls.find(c=>c.params?.type==='mouseReleased');
  assert.equal(release.params.x,-1);assert.equal(release.params.y,-1);
  assert.equal(h.inputCalls.at(-1).action,'detach');
  const count=h.inputCalls.length;
  await h.send(message,sender);assert.equal(h.inputCalls.length,count);
});

test('Flow transport failure after pressing records uncertainty, releases and detaches',async()=>{
  const h=harness(),{message,sender}=await flowOperation(h);
  h.native.commandError='mousePressed';
  const result=await h.send(message,sender);
  assert.equal(result.ok,false);assert.equal(result.dispatched,true);
  assert.equal(h.data.deskRun.items[0].browserInput.state,'uncertain');
  assert.equal(h.inputCalls.filter(c=>c.params?.type==='mousePressed').length,1);
  assert.equal(h.inputCalls.filter(c=>c.params?.type==='mouseReleased').length,1);
  assert.equal(h.inputCalls.at(-1).action,'detach');
});

test('Flow observes an already-started generation without pressing Generate',async()=>{
  const h=harness(),{message,sender}=await flowOperation(h);
  h.native.target={ok:true,accepted:true};
  const result=await h.send(message,sender);
  assert.equal(result.ok,true);assert.equal(result.dispatched,false);
  assert.equal(h.data.deskRun.items[0].browserInput.state,'observed');
  assert.deepEqual(h.inputCalls.map(c=>c.action),['attach','detach']);
});

test('an explicit Flow Retry creates a new operation and clears the prior click record',async()=>{
  const h=harness(),{q,message,sender}=await flowOperation(h);
  assert.equal((await h.send(message,sender)).ok,true);
  h.data.deskRun.status='paused';h.data.deskRun.items[0].status='review';
  assert.equal((await h.send({type:'DESK_RETRY',id:q.id,ordinal:1})).ok,true);
  assert.equal((await h.send({type:'DESK_RESUME',id:q.id})).ok,true);
  const operationId=h.data.deskRun.items[0].operationId;
  assert.notEqual(operationId,message.operationId);
  assert.equal(h.data.deskRun.items[0].browserInput,undefined);
  await h.send({...message,type:'FLOW_CHECKPOINT',operationId,phase:'submitting'},sender);
  assert.equal((await h.send({...message,operationId},sender)).ok,true);
  assert.equal(h.inputCalls.filter(c=>c.params?.type==='mousePressed').length,2);
});

test('Reset clears every saved record and key and rejects stale submissions',async()=>{
  const h=harness(),{q,message,sender}=await flowOperation(h);
  h.data.deskDraft={prompts:'keep\nthese',promptFormat:'lines',url:q.connection.url};
  h.data.deskHistory=[{id:'older',created:1,platform:'gpt',count:1}];
  h.data['run:older']={text:'Saved output'};
  h.secrets['api:gpt']='KEY';h.secrets['api:claude']='KEY2';
  assert.equal((await h.send({type:'DESK_RESET'})).ok,true);
  assert.equal(h.data.deskRun,undefined);assert.equal(h.data.deskConnection,undefined);
  assert.deepEqual(h.data,{});
  assert.equal(Object.keys(h.secrets).length,0);
  assert.ok(h.clearedAlarms.includes('desk-next'));
  assert.equal(h.broadcasts.at(-1).type,'PROMPT_DESK_RESET');
  const cancel=h.deliveries.find(d=>d.m.type==='DESK_PAGE_RESET');
  assert.equal(cancel.id,7);assert.equal(cancel.options.documentId,'doc');
  assert.equal((await h.send({...message,type:'FLOW_CHECKPOINT',phase:'waiting'},sender)).ok,false);
  assert.equal((await h.send({...message,type:'FLOW_TASK_RESULT',result:{text:'late'}},sender)).ok,false);
  assert.equal((await h.send(message,sender)).ok,false);
  assert.equal(h.inputCalls.length,0);
  assert.equal((await h.send({type:'DESK_START',prompts:['next']})).ok,false);
});

test('Reset removes completed and orphaned records and works with an unavailable page',async()=>{
  const h=harness(),{q}=await flowOperation(h,'preparing');
  h.data.deskRun.items[1]={...h.data.deskRun.items[1],status:'completed',response:'Keep result',outputs:[{kind:'image',url:'https://example.com/image.png'}]};
  h.native.resetError=true;
  h.data['run:orphaned']={response:'Unlisted older result'};h.data.otherSetting='custom';
  assert.equal((await h.send({type:'DESK_RESET'})).ok,true);
  assert.deepEqual(h.data,{});
  assert.equal((await h.send({type:'DESK_RESET'})).ok,true);
  assert.deepEqual(h.data,{});
  await vm.runInContext('lock(reconcile)',h.ctx);
  assert.equal(h.data.deskRun,undefined);
});

test('Reset is limited to the panel and does not let late API replies affect a new run',async()=>{
  const h=harness(),q=await begin(h);
  const page={id:'ext',tab:{id:7},documentId:'doc',frameId:0,url:'https://chatgpt.com/'};
  assert.equal((await h.send({type:'DESK_RESET'},page)).ok,false);
  assert.equal(h.data.deskRun.id,q.id);
  assert.equal((await h.send({type:'DESK_RESET'})).ok,true);
  await begin(h);const fresh=h.data.deskRun.id;
  assert.notEqual(fresh,q.id);
  await resolve(h,response());
  assert.equal(h.data.deskRun.id,fresh);
  assert.equal(h.data.deskRun.items[0].status,'waiting');
  assert.equal(h.data['run:'+q.id],undefined);
  await resolve(h,response());
  assert.equal(h.data.deskRun.items[0].status,'completed');
});

test('a page releasing its reset operation waits without consuming a submission retry',async()=>{
  const h=harness();
  h.data.deskConnection={url:'https://flow.google.com/project/original',tabId:7,doc:'doc',platform:'flow',mode:'web',selectors:{}};
  h.setURL(h.data.deskConnection.url);
  h.native.taskReply={ok:false,resetting:true,retryable:true,error:'Previous task is stopping after Reset.'};
  assert.equal((await h.send({type:'DESK_START',prompts:['next'],retries:0})).ok,true);
  assert.equal(h.data.deskRun.status,'running');
  assert.equal(h.data.deskRun.items[0].status,'pending');
  assert.equal(h.data.deskRun.items[0].attempts,0);
  h.native.taskReply=null;h.data.deskRun.nextAt=0;
  await vm.runInContext('lock(reconcile)',h.ctx);
  assert.equal(h.data.deskRun.items[0].status,'preparing');
  assert.equal(h.data.deskRun.items[0].pageWaitStarted,undefined);
});

test('Reset recovers malformed queue/history data without needing to parse it',async()=>{
  const h=harness();
  h.data.deskRun={items:null,connection:{mode:'web',tabId:7,doc:'doc'}};
  h.data.deskHistory='broken';h.data.deskDraft={prompts:'Old imports'};h.secrets.extra='old key';
  assert.equal((await h.send({type:'DESK_RESET'})).ok,true);
  assert.deepEqual(h.data,{});assert.deepEqual(h.secrets,{});
});

