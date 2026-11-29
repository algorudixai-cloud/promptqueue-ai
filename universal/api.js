'use strict';
globalThis.DeskAPI=(()=>{
  function headers(platform,key) {
    return platform==='claude'?{'x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'}:{Authorization:'Bearer '+key};
  }
  async function verify(c,key) {
    if(!key || !c.model || !/^[\w.:-]{1,150}$/.test(c.model)) throw Error('Enter your API key and a model ID available to your account.');
    const base=Desk.platforms[c.platform].api;
    const r=await fetch(base+'/v1/models/'+encodeURIComponent(c.model),{headers:headers(c.platform,key),redirect:'error',credentials:'omit',signal:AbortSignal.timeout(15000)});
    if(!r.ok) throw Error('Model access check returned HTTP '+r.status+'. Check your model, API key and provider limits.');
    const model=await r.json();
    if(!model.id) throw Error('Provider did not confirm model access.');
  }
  async function generate(c,key,text,timeout) {
    const claude=c.platform==='claude';
    const body={model:c.model,messages:[{role:'user',content:text}]};
    if(claude) body.max_tokens=4096;
    const response=await fetch(Desk.platforms[c.platform].api+(claude?'/v1/messages':'/v1/chat/completions'),{
      method:'POST',headers:{...headers(c.platform,key),'Content-Type':'application/json'},body:JSON.stringify(body),
      credentials:'omit',redirect:'error',signal:AbortSignal.timeout(timeout)});
    if(response.status===429) {
      const delay=response.headers.get('retry-after');
      const ms=delay && !isNaN(Number(delay))?Number(delay)*1000:Date.parse(delay)-Date.now();
      return {error:{rate:true,retryAfter:Math.max(1000,ms||60000),message:'Provider rate limit (HTTP 429).'}};
    }
    if(!response.ok) return {error:{review:response.status>=500,message:'Provider returned HTTP '+response.status+'. Inspect model access, credits and provider status.'}};
    const data=await response.json();
    const reason=claude?data.stop_reason:data.choices?.[0]?.finish_reason;
    if(!(claude?['end_turn','stop_sequence']:['stop']).includes(reason)) return {error:{review:true,message:'Provider ended the response with '+(reason||'unknown status')+'. Inspect before retrying.'}};
    const answer=claude?data.content.filter(v=>v.type==='text').map(v=>v.text).join('\n'):data.choices[0].message.content;
    if(typeof answer!=='string'||!answer.trim()) throw Error('Provider returned no text.');
    return {text:answer,outputs:[]};
  }
  return {verify,generate};
})();

