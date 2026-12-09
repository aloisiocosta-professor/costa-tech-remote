import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { request } from 'node:http';
import { remoteServer } from '../../src/server.mjs';
import { demoCapture, windowsCapture } from '../../src/capture.mjs';

async function fixture(t,options={}) {
  const pre=createServer().listen(0,'127.0.0.1'); await once(pre,'listening');
  const port=pre.address().port; await new Promise(r=>pre.close(r));
  const origin='http://127.0.0.1:'+port, remote='https://test.example.ts.net:8443';
  const {server,code}=await remoteServer({capture:demoCapture(),origins:[origin,remote],...options});
  server.listen(port,'127.0.0.1'); await once(server,'listening');
  t.after(()=>{server.close(); server.closeAllConnections();});
  function raw(path,{method='GET',headers={},body}={}) {
    return new Promise((resolve,reject)=>{
      const req=request(origin+path,{method,headers:{...headers,...(body?{'Content-Length':Buffer.byteLength(body)}:{})}},res=>{
        const data=[];res.on('data',x=>data.push(x));res.on('end',()=>resolve({code:res.statusCode,headers:res.headers,bytes:Buffer.concat(data)}));res.on('error',reject);
      });req.on('error',reject);req.end(body);
    });
  }
  function pair(value=code,headers={}) {
    return raw('/api/pair',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify({code:value})});
  }
  const cookie=r=>r.headers['set-cookie'][0].split(';')[0];
  return {origin,remote,raw,pair,cookie,code};
}
test('sem pareamento não captura nem expõe status',async t=>{
  let n=0;
  const f=await fixture(t,{capture:{next(){n++;},close(){}}});
  const denied=await f.raw('/api/frame');
  assert.equal(denied.code,401);
  assert.equal(denied.headers['x-host-frame-ms'],undefined);
  assert.equal((await f.raw('/api/status')).code,401);
  assert.equal(n,0);
});
test('arquivos por lista fechada e CSP',async t=>{
  const f=await fixture(t);
  const r=await f.raw('/');
  assert.equal(r.code,200);
  assert.match(r.headers['content-security-policy'],/frame-ancestors 'none'/);
  assert.match(r.bytes.toString(),/<label for="code">/);
  assert.equal((await f.raw('/native/capture.ps1')).code,404);
  assert.equal((await f.raw('/api/frame?fake=true')).code,404);
});
test('host e origem inválidos não pareiam',async t=>{
  const f=await fixture(t);
  assert.equal((await f.raw('/',{headers:{Host:'example.org'}})).code,403);
  assert.equal((await f.pair(f.code,{Origin:'https://example.org'})).code,403);
  assert.equal((await f.pair(f.code,{'Sec-Fetch-Site':'cross-site'})).code,403);
});
test('links externos abrem só a página de pareamento no host autorizado',async t=>{
  const f=await fixture(t);
  const headers={Host:new URL(f.remote).host,'Sec-Fetch-Site':'cross-site',
    'Sec-Fetch-Mode':'navigate','Sec-Fetch-Dest':'document'};
  const landing=await f.raw('/',{headers});
  assert.equal(landing.code,200);
  assert.equal(landing.headers['set-cookie'],undefined);
  assert.match(landing.headers['content-security-policy'],/frame-ancestors 'none'/);
  assert.equal((await f.raw('/',{headers:{...headers,Host:'example.org'}})).code,403);
  assert.equal((await f.raw('/',{headers:{...headers,'Sec-Fetch-Dest':'iframe'}})).code,403);
  assert.equal((await f.raw('/api/status',{headers})).code,403);
  assert.equal((await f.raw('/api/frame',{headers})).code,403);
  assert.equal((await f.pair(f.code,{...headers,Origin:f.remote})).code,403);
});
test('pareamento único e cookie HTTPS protegido',async t=>{
  const f=await fixture(t);
  const paired=await f.pair(f.code,{Origin:f.remote,Host:new URL(f.remote).host});
  assert.equal(paired.code,200);
  assert.match(paired.headers['set-cookie'][0],/^__Host-ctr=.+HttpOnly; SameSite=Strict; Max-Age=1800; Secure$/);
  assert.equal((await f.pair()).code,410);
  assert.equal((await f.raw('/api/frame',{headers:{Cookie:f.cookie(paired),Host:new URL(f.remote).host}})).code,200);
});
test('sessão local recebe PNG válido, atualizado e sem cache do navegador',async t=>{
  let tm=1;
  const f=await fixture(t,{now:()=>tm}); const p=await f.pair();const headers={Cookie:f.cookie(p)};
  const a=await f.raw('/api/frame',{headers});
  assert.equal(a.code,200); assert.equal(a.headers['content-type'],'image/png');
  assert.equal(a.headers['cache-control'],'no-store');
  assert.match(a.headers['x-host-frame-ms'] ?? '',/^\d+\.\d{2}$/);
  const reused=await f.raw('/api/frame',{headers});
  assert.equal(reused.headers['x-frame-sequence'],a.headers['x-frame-sequence']);
  assert.equal(reused.headers['x-host-frame-ms'],a.headers['x-host-frame-ms']);
  assert.equal(a.bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(a.bytes.readUInt32BE(16),320); assert.equal(a.bytes.readUInt32BE(20),180);
  tm+=1000;
  const b=await f.raw('/api/frame',{headers});
  assert.equal(b.headers['x-frame-sequence'],'2'); assert.notDeepEqual(a.bytes,b.bytes);
});
test('sessão pode ser revogada e o código não volta a funcionar',async t=>{
  const f=await fixture(t);
  const p=await f.pair();const headers={Cookie:f.cookie(p),Origin:f.origin};
  assert.equal((await f.raw('/api/stop',{method:'POST',headers})).code,200);
  assert.equal((await f.raw('/api/frame',{headers})).code,401);
  assert.equal((await f.pair()).code,410);
});
test('expira código e expira sessão',async t=>{
  let tm=1;
  const f=await fixture(t,{now:()=>tm});const p=await f.pair();tm+=31*60_000;
  assert.equal((await f.raw('/api/frame',{headers:{Cookie:f.cookie(p)}})).code,401);
  const g=await fixture(t,{now:()=>tm});tm+=5*60_000;
  assert.equal((await g.pair()).code,410);
});
test('impõe limite de tentativas e rejeita payload inesperado',async t=>{
  const f=await fixture(t,{maxAttempts:3});
  assert.equal((await f.pair(undefined,{'Content-Type':'text/plain'})).code,400);
  assert.equal((await f.pair('bad')).code,401);
  assert.equal((await f.pair('bad')).code,401);
  assert.equal((await f.pair()).code,429);
});
test('falha de captura é distinguida sem vazar detalhes',async t=>{
  const f=await fixture(t,{capture:{mode:'screen',type:'image/jpeg',close(){},
    async next(){throw new Error('conteúdo privado');}}});const p=await f.pair();
  const headers={Cookie:f.cookie(p)};
  const frame=await f.raw('/api/frame',{headers});
  assert.equal(frame.code,503);
  assert.deepEqual(JSON.parse(frame.bytes),{error:'FALHA_DE_CAPTURA'});
  assert.deepEqual(JSON.parse((await f.raw('/api/status',{headers})).bytes),
    {mode:'screen',frames:0,error:'FALHA_DE_CAPTURA'});
});
test('pedidos simultâneos não disparam múltiplas capturas',async t=>{
  let count=0;
  const simulator=demoCapture();
  const f=await fixture(t,{capture:{...simulator,async next(){count++;return simulator.next();}}});
  const headers={Cookie:f.cookie(await f.pair())};
  const frames=await Promise.all([f.raw('/api/frame',{headers}),f.raw('/api/frame',{headers})]);
  assert.equal(count,1); assert.equal(frames[0].headers['x-frame-sequence'],'1');
  assert.equal(frames[1].headers['x-frame-sequence'],'1');
});
test('captura real não é iniciada em outros sistemas', {skip:process.platform==='win32'}, ()=>{
  assert.throws(()=>windowsCapture(),/CAPTURA_EXIGE_WINDOWS/);
});

test('requisições inválidas não confundem diagnóstico e não consomem o código',async t=>{
  const f=await fixture(t);
  const headers={Origin:f.origin,'Content-Type':'application/json'};
  assert.equal((await f.raw('/api/pair',{method:'POST',headers,body:'{'})).code,400);
  assert.equal((await f.raw('/api/pair',{method:'POST',headers,body:JSON.stringify({code:f.code,extra:'x'.repeat(129)})})).code,400);
  assert.equal((await f.raw('/api/status',{method:'PUT'})).code,405);
  assert.equal((await f.pair()).code,200);
});

test('dois pedidos concorrentes não conseguem parear com o mesmo código',async t=>{
  const f=await fixture(t);
  const responses=await Promise.all([f.pair(),f.pair()]);
  assert.deepEqual(responses.map(r=>r.code).sort(),[200,410]);
  assert.equal(responses.filter(r=>r.headers['set-cookie']).length,1);
});

test('revogar durante a captura impede entrega de quadro em andamento',async t=>{
  let start, resolveFrame;
  const started=new Promise(r=>{start=r;});
  const waiting=new Promise(r=>{resolveFrame=r;});
  const f=await fixture(t,{capture:{mode:'demo',type:'image/png',close(){},next(){start();return waiting;}}});
  const headers={Origin:f.origin,Cookie:f.cookie(await f.pair())};
  const pending=f.raw('/api/frame',{headers});
  try {
    await started;
    assert.equal((await f.raw('/api/stop',{method:'POST',headers})).code,200);
  } finally {
    resolveFrame(Buffer.from('synthetic'));
  }
  assert.equal((await pending).code,401);
});
