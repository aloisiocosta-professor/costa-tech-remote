import test from 'node:test';
import assert from 'node:assert/strict';
import {startPilot} from '../../experiments/webrtc/pilot.mjs';

const SDP='v=0\r\ns=synthetic-fixture\r\n';
const offer={type:'offer',sdp:SDP}, answer={type:'answer',sdp:SDP};

async function fixture(t) {
  const pilot=await startPilot({loopbackTest:true});
  t.after(()=>pilot.close());
  const req=(role,path,{body,cookie,origin}={})=>{
    const addr=role==='host' ? pilot.hostOrigin : pilot.viewerOrigin;
    return fetch(addr+path,body===undefined ? {headers:cookie?{cookie}:{}} : {
      method:'POST',headers:{origin:origin??addr,'content-type':'application/json',...(cookie?{cookie}:{})},
      body:JSON.stringify(body)
    });
  };
  return {pilot,req,cookie:r=>r.headers.get('set-cookie').split(';')[0]};
}
test('não oferece modo remoto sem origem HTTPS privada explícita',async ()=>{
  await assert.rejects(startPilot({viewerOrigin:'https://example.org'}),/ORIGEM/);
  await assert.rejects(startPilot({viewerOrigin:'http://node.private.ts.net'}),/ORIGEM/);
});
test('isola as portas e os papéis, pareia uma vez e revoga ambos os lados',async t=>{
  const {pilot,req,cookie}=await fixture(t);
  assert.notEqual(new URL(pilot.hostOrigin).port,new URL(pilot.viewerOrigin).port);
  assert.equal((await req('viewer','/start',{body:{}})).status,404);
  assert.equal((await req('host','/start',{body:{},origin:pilot.viewerOrigin})).status,403);
  const start=await req('host','/start',{body:{}});
  assert.equal(start.status,200);
  const hc=cookie(start),{code}=await start.json();
  assert.equal((await req('viewer','/signal',{cookie:hc})).status,401);
  assert.equal((await req('viewer','/pair',{body:{code:'incorrect'}})).status,401);
  const paired=await req('viewer','/pair',{body:{code}});
  const vc=cookie(paired);
  assert.equal((await req('viewer','/pair',{body:{code}})).status,410);
  assert.equal((await req('host','/signal',{cookie:vc})).status,401);
  assert.equal((await req('host','/signal',{cookie:hc,body:offer})).status,200);
  assert.deepEqual(await (await req('viewer','/signal',{cookie:vc})).json(),{description:offer});
  assert.equal((await req('viewer','/signal',{cookie:vc,body:answer})).status,200);
  assert.deepEqual(await (await req('host','/signal',{cookie:hc})).json(),{description:answer});
  assert.equal((await req('host','/stop',{cookie:hc,body:{}})).status,200);
  assert.equal((await req('viewer','/signal',{cookie:vc})).status,401);
});
