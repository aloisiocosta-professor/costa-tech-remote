import test from 'node:test';
import assert from 'node:assert/strict';
import {checkMediaRoute} from '../../experiments/webrtc/ice-route.mjs';

function fixture(role='viewer', opts={}) {
 const viewer=role==='viewer';
 const local=viewer?'198.51.100.20':'192.0.2.10';
 const remote=viewer?'192.0.2.10':'198.51.100.20';
 const rows=new Map([
   ['video',{type:viewer?'inbound-rtp':'outbound-rtp',kind:'video',transportId:'dtls',
     [viewer?'framesDecoded':'framesEncoded']:opts.frames??3}],
   ['unused',{type:'transport',selectedCandidatePairId:'other'}],
   ['dtls',{type:'transport',selectedCandidatePairId:'active',dtlsState:'connected'}],
   ['active',{type:'candidate-pair',state:'succeeded',localCandidateId:'l',remoteCandidateId:'r'}],
   ['l',{type:'local-candidate',candidateType:opts.kind??'host',address:opts.local??local}],
   ['r',{type:'remote-candidate',candidateType:'host',address:opts.remote??remote}]
 ]);
 return {rows,expected:{local,remote,confirmed:true}};
}

test('segue o transporte do RTP de vídeo e exige os dois IPs explícitos',()=>{
 for(const role of ['host','viewer']){
  const {rows,expected}=fixture(role);
  assert.equal(checkMediaRoute(rows,role,expected),'MATCH');
  assert.equal(checkMediaRoute(rows,role,{...expected,confirmed:false}),'NEEDS_CONFIRMATION');
  assert.equal(checkMediaRoute(rows,role,{...expected,remote:expected.local}),'NEEDS_CONFIRMATION');
  assert.equal(checkMediaRoute(rows,role,{...expected,remote:'100.80.2.3'}),'DIFFERENT');
 }
});

test('não infere a rota pela faixa, mDNS, relay ou apenas conexão estabelecida',()=>{
 const base=fixture().expected;
 assert.equal(checkMediaRoute(fixture('viewer',{local:'100.100.10.1'}).rows,'viewer',base),'DIFFERENT');
 assert.equal(checkMediaRoute(fixture('viewer',{local:'abcd.local'}).rows,'viewer',base),'INCONCLUSIVE');
 assert.equal(checkMediaRoute(fixture('viewer',{frames:0}).rows,'viewer',base),'INCONCLUSIVE');
 assert.equal(checkMediaRoute(fixture('viewer',{kind:'relay'}).rows,'viewer',base),'OTHER_PATH');
 const {rows}=fixture();
 rows.delete('dtls');
 assert.equal(checkMediaRoute(rows,'viewer',base),'INCONCLUSIVE');
});

test('normaliza IPv6 sem confundir uma família ou expor estatísticas',()=>{
 const {rows}=fixture('viewer',{local:'2001:db8::2',remote:'2001:db8::1'});
 const expected={local:'2001:0DB8:0:0:0:0:0:2',remote:'2001:db8:0:0::1',confirmed:true};
 assert.equal(checkMediaRoute(rows,'viewer',expected),'MATCH');
 assert.equal(checkMediaRoute(rows,'viewer',{...expected,local:'[2001:db8::2]:443'}),'NEEDS_CONFIRMATION');
 assert.equal(checkMediaRoute(rows,'viewer',{...expected,remote:'2001:db8::1%eth0'}),'NEEDS_CONFIRMATION');
 assert.equal(checkMediaRoute(rows,'viewer',{...expected,remote:'192.0.2.10'}),'DIFFERENT');
});
