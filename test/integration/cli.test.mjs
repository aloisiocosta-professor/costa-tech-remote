import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const cli=fileURLToPath(new URL('../../src/cli.mjs',import.meta.url));
const invoke=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:5000});

test('CLI exibe ajuda e encerra sem iniciar host',()=>{
  const r=invoke('--help');
  assert.equal(r.status,0,r.stderr);
  assert.match(r.stdout,/--https-origin/);
  assert.doesNotMatch(r.stdout,/Código de uso único/);
});
test('CLI encerra com erro para configuração rejeitada',()=>{
  const r=invoke('--port','1');
  assert.equal(r.status,1);
  assert.match(r.stderr,/Porta inválida/);
  assert.doesNotMatch(r.stdout,/Código de uso único/);
});
