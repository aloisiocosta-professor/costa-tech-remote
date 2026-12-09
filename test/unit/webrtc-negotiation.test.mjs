import test from 'node:test';
import assert from 'node:assert/strict';
import {createNegotiation} from '../../experiments/webrtc/negotiation.mjs';

const SDP='v=0\r\ns=synthetic-fixture\r\n';
const offer={type:'offer',sdp:SDP};
const answer={type:'answer',sdp:SDP};

test('exige consentimento explícito e nunca confunde as funções',()=>{
  const {host,viewer,approve,post,read,revoke}=createNegotiation();
  assert.throws(()=>approve(viewer),/NEGADO/);
  assert.throws(()=>approve(Symbol('host')),/NEGADO/);
  assert.throws(()=>post(host,offer),/SEM_CONSENTIMENTO/);
  approve(host);
  assert.equal(read(viewer),null);
  assert.throws(()=>post(viewer,offer),/TIPO/);
  post(host,offer);
  assert.equal(read(host),null);
  assert.deepEqual(read(viewer),offer);
  post(viewer,answer);
  assert.deepEqual(read(host),answer);
  revoke(viewer);
  assert.throws(()=>read(host),/ENCERRADA/);
});

test('não guarda resposta prematura, payload impróprio, extra ou reenvio',()=>{
  const {host,viewer,approve,post,read,revoke}=createNegotiation();
  approve(host);
  assert.throws(()=>post(viewer,answer),/SEM_OFERTA/);
  assert.throws(()=>post(host,{...offer,sdp:'v=0\n'+'a'.repeat(40_000)}),/INVALIDO/);
  assert.throws(()=>post(host,{...offer,sdp:'v=0\n\0'}),/INVALIDO/);
  assert.throws(()=>post(host,{...offer,command:'example'}),/INVALIDO/);
  assert.equal(read(viewer),null);
  post(host,offer);
  assert.throws(()=>post(host,offer),/JA_REGISTRADO/);
  const copy=read(viewer);
  copy.sdp='modificação externa';
  assert.deepEqual(read(viewer),offer);
  revoke(host);
});

test('expiração e fim explícito impedem novas leituras e gravações',()=>{
  let ms=0;
  const {host,viewer,approve,post,read,revoke}=createNegotiation({now:()=>ms,ttlMs:50});
  approve(host); post(host,offer);
  ms=50;
  assert.throws(()=>read(viewer),/ENCERRADA/);
  assert.throws(()=>post(viewer,answer),/ENCERRADA/);
  assert.throws(()=>approve(host),/ENCERRADA/);
  assert.doesNotThrow(()=>revoke(host));
  assert.throws(()=>revoke(Symbol()),/NEGADO/);
});
