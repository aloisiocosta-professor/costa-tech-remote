import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseOptions} from '../../src/options.mjs';
import {accessPolicy} from '../../src/access-policy.mjs';
import {demoCapture, decodeCaptureLine} from '../../src/capture.mjs';

test('CLI usa demonstração e loopback por padrão',()=>{
  assert.deepEqual(parseOptions([]),{help:false,screen:false,port:47824,origin:undefined});
});
test('CLI normaliza a origem privada sem caminho',()=>{
  assert.deepEqual(parseOptions(['--screen','--port','8444','--https-origin','https://config.example.ts.net:8443/']),
    {help:false,screen:true,port:8444,origin:'https://config.example.ts.net:8443'});
  assert.equal(parseOptions(['--help']).help,true);
});
test('CLI rejeita modos exclusivos e portas inválidas',()=>{
  assert.throws(()=>parseOptions(['--screen','--demo']),/apenas um modo/);
  for (const port of ['0','1023','65536','1e4','-1']) assert.throws(()=>parseOptions(['--port='+port]),/Porta inválida/);
  assert.throws(()=>parseOptions(['--server']),/Unknown option/);
});
test('CLI rejeita origens não privadas ou com credenciais, rota e parâmetros',()=>{
  for (const origin of ['http://a.ts.net','https://a.test','https://a.ts.net.test','https://user@a.ts.net',
    'https://u:p@a.ts.net','https://a.ts.net/view','https://a.ts.net/?x=1','https://a.ts.net/#id']) {
    assert.throws(()=>parseOptions(['--https-origin',origin]),/origem HTTPS/);
  }
});
test('política exige host e porta exatos e permite somente a landing cross-site',()=>{
  const policy=accessPolicy(['http://127.0.0.1:47824','https://h.example.ts.net:8443/']);
  const headers={host:'h.example.ts.net:8443','sec-fetch-site':'cross-site','sec-fetch-mode':'navigate','sec-fetch-dest':'document'};
  assert.equal(policy.allowsRequest('GET','/',headers),true);
  for (const method of ['POST','HEAD']) assert.equal(policy.allowsRequest(method,'/',headers),false);
  for (const path of ['/api/pair','/api/frame','/?test=1','/app.js']) assert.equal(policy.allowsRequest('GET',path,headers),false);
  assert.equal(policy.allowsRequest('GET','/',{...headers,host:'h.example.ts.net'}),false);
  assert.equal(policy.allowsRequest('GET','/',{...headers,'sec-fetch-dest':'iframe'}),false);
  assert.equal(policy.allowsRequest('GET','/api/frame',{host:headers.host}),true);
  assert.equal(policy.allowsRequest('GET','/',{}),false);
  assert.equal(policy.allowsPairOrigin('https://h.example.ts.net:8443'),true);
  assert.equal(policy.allowsPairOrigin('http://h.example.ts.net:8443'),false);
  assert.equal(policy.allowsPairOrigin(undefined),false);
});
test('protocolo do auxiliar aceita somente resposta de quadro com marcadores JPEG',()=>{
  const jpeg=Buffer.from('ffd80102ffd9','hex');
  assert.deepEqual(decodeCaptureLine('JPEG:'+jpeg.toString('base64')),jpeg);
  assert.throws(()=>decodeCaptureLine('ERROR'),/CAPTURA_WINDOWS_FALHOU/);
  for (const line of ['', 'PNG:falso','JPEG:', 'JPEG:////','JPEG:/9j/2AA=','JPEG:'+'x'.repeat(4_000_006)]) {
    assert.throws(()=>decodeCaptureLine(line),/QUADRO_INVALIDO/);
  }
});
test('captura sintética é reproduzível por instância e varia entre quadros',async()=>{
  const a=demoCapture(), b=demoCapture();
  const first=await a.next();
  assert.equal(first.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(first.readUInt32BE(16),320);
  assert.equal(first.readUInt32BE(20),180);
  assert.deepEqual(first,await b.next());
  assert.notDeepEqual(first,await a.next());
});
