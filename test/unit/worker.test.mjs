import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {captureWorker} from '../../src/capture.mjs';

const jpeg=Buffer.from('ffd80102ffd9','hex');
function childFixture() {
  const child=new EventEmitter();
  child.stdin=new PassThrough();
  child.stdout=new PassThrough();
  child.stdin.setEncoding('utf8');
  child.killed=false;
  child.kill=()=>{child.killed=true;child.emit('close');child.stdout.end();};
  return child;
}

test('adaptador envia pedido, rejeita sobreposição e recebe JPEG',async()=>{
  const child=childFixture();
  const host=captureWorker(()=>child);
  let command;
  child.stdin.once('data',s=>{command=s;});
  const pending=host.next();
  await assert.rejects(host.next(),/CAPTURA_OCUPADA/);
  assert.equal(command,'FRAME\n');
  child.stdout.write('JPEG:'+jpeg.toString('base64')+'\n');
  assert.deepEqual(await pending,jpeg);
  host.close();
  assert.equal(child.killed,true);
});

test('adaptador reporta erro de captura e revoga pedido pendente',async()=>{
  const child=childFixture();
  const host=captureWorker(()=>child);
  const failed=host.next();
  child.stdout.write('ERROR\n');
  await assert.rejects(failed,/CAPTURA_WINDOWS_FALHOU/);
  const closing=host.next();
  host.close();
  await assert.rejects(closing,/CAPTURA_ENCERRADA/);
});

test('adaptador recicla processo após timeout ou encerramento inesperado',async()=>{
  const children=[];
  const host=captureWorker(()=>{
    const child=childFixture(); children.push(child); return child;
  },10);
  await assert.rejects(host.next(),/CAPTURA_WINDOWS_TIMEOUT/);
  assert.equal(children[0].killed,true);
  const lost=host.next();
  children[1].kill();
  await assert.rejects(lost,/CAPTURA_WINDOWS_INDISPONIVEL/);
  const next=host.next();
  children[2].stdout.write('JPEG:'+jpeg.toString('base64')+'\n');
  assert.deepEqual(await next,jpeg);
  host.close();
});
