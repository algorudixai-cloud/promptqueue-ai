const test=require('node:test'),assert=require('node:assert/strict');
require('../platforms.js');require('../api.js');
test('OpenAI and Claude response formats and request headers',async()=>{
  const original=global.fetch;const requests=[];
  try{
    global.fetch=async(u,o)=>{
      requests.push({u,o});
      return {ok:true,json:async()=>u.endsWith('/messages')?
        {stop_reason:'end_turn',content:[{type:'text',text:'Claude response'}]}:
        {choices:[{finish_reason:'stop',message:{content:'GPT response'}}]}};
    };
    for(const [platform,expected] of [['gpt','GPT response'],['claude','Claude response']]){
      const r=await DeskAPI.generate({platform,model:'test'},'private','prompt',10000);
      assert.equal(r.text,expected);assert.deepEqual(r.outputs,[]);
    }
    assert.equal(requests[0].o.headers.Authorization,'Bearer private');
    assert.equal(requests[1].o.headers['x-api-key'],'private');
    assert.equal(JSON.parse(requests[1].o.body).max_tokens,4096);
    global.fetch=async()=>({ok:true,json:async()=>({choices:[{finish_reason:'length',message:{content:'partial'}}]})});
    assert.equal((await DeskAPI.generate({platform:'gpt',model:'test'},'private','prompt',10000)).error.review,true);
  }finally{global.fetch=original;}
});

