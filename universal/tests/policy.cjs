const test=require('node:test');
const assert=require('node:assert/strict');
require('../platforms.js');
test('URL validation and thread transitions',()=>{
  for(const u of ['http://chatgpt.com','https://a:b@example.com','file:///c:/x']) assert.throws(()=>Desk.url(u));
  assert.equal(Desk.platform('https://flow.google.com/project/p'),'flow');
  assert.equal(Desk.platform('https://chatgpt.com.evil.example/'),'custom');
  assert.ok(Desk.sameThread('https://chatgpt.com/','https://chatgpt.com/c/abc','gpt',true));
  assert.equal(Desk.sameThread('https://chatgpt.com/c/old','https://chatgpt.com/c/new','gpt',true),false);
  assert.ok(Desk.sameThread('https://chatgpt.com/?model=image','https://chatgpt.com/c/abc','gpt',true));
  assert.ok(Desk.sameThread('https://chatgpt.com/c/abc?model=image','https://chatgpt.com/c/abc','gpt',false));
  assert.ok(Desk.sameThread('https://chatgpt.com/g/g-123/designer','https://chatgpt.com/g/g-123/c/abc','gpt',true));
  assert.equal(Desk.sameThread('https://chatgpt.com/g/g-123/designer','https://chatgpt.com/g/g-456/c/abc','gpt',true),false);
  const project='g-p-'+'a'.repeat(32);
  assert.ok(Desk.sameThread('https://chatgpt.com/g/'+project+'/project','https://chatgpt.com/g/'+project+'-named/c/abc','gpt',true));
  assert.ok(Desk.sameThread('https://chatgpt.com/c/abc','https://chatgpt.com/g/'+project+'/c/abc','gpt',false));
  assert.equal(Desk.sameThread('https://chatgpt.com/c/abc','https://chatgpt.com/g/'+project+'/c/other','gpt',true),false);
});
test('CSV retains embedded newlines, quotes, unicode and header mapping',()=>{
  assert.deepEqual(Desk.parseCSV('id,prompt\n1,"Hello,\n世界"\n2,"say ""yes"""'),['Hello,\n世界','say "yes"']);
  assert.throws(()=>Desk.parseCSV('"unfinished'));
  assert.throws(()=>Desk.parseCSV('id,another\n1,text'));
  assert.deepEqual(Desk.parseCSV('"prompt"\n"Hello,\n世界"\n"say ""yes"""',false),['prompt','Hello,\n世界','say "yes"']);
});
test('ChatGPT temporary IDs are decoded once and promoted only during submission',()=>{
  const id='local-chatgpt:00000000-1111-4222-8333-444444444444';
  const local='https://chatgpt.com/c/'+encodeURIComponent(id);
  assert.deepEqual(Desk.gptConversation(local),{id,local:true});
  assert.ok(Desk.sameThread('https://chatgpt.com/',local,'gpt',true));
  assert.ok(Desk.sameThread(local,'https://chatgpt.com/c/'+id,'gpt',false));
  assert.ok(Desk.sameThread(local,'https://chatgpt.com/c/server-id','gpt',true));
  assert.equal(Desk.sameThread(local,'https://chatgpt.com/c/server-id','gpt',false),false);
  assert.equal(Desk.sameThread('https://chatgpt.com/c/server-id',local,'gpt',true),false);
  const other=local.replace('00000000','99999999');
  assert.equal(Desk.sameThread(local,other,'gpt',true),false);
  for(const segment of ['local-chatgpt%253A00000000-1111-4222-8333-444444444444','local-chatgpt%3Anot-a-uuid','server%2Fother','%ZZ']){
    assert.equal(Desk.gptConversation('https://chatgpt.com/c/'+segment),null);
    assert.equal(Desk.sameThread('https://chatgpt.com/','https://chatgpt.com/c/'+segment,'gpt',true),false);
  }
  assert.equal(Desk.sameThread('https://chatgpt.com/',local.replace('chatgpt.com','example.com'),'gpt',true),false);
  const project='https://chatgpt.com/g/g-p-'+'a'.repeat(32);
  assert.ok(Desk.sameThread(project+'/project',project+'/c/'+encodeURIComponent(id),'gpt',true));
});


