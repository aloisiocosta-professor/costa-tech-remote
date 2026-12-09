import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'ctr-quality-test-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const run = (bin,args) => {
    const result = spawnSync(bin,args,{cwd:root,encoding:'utf8'});
    if (result.error) throw result.error;
    return result;
  };
  const git = (...args) => run('git',args);
  const cli = (...args) => run(process.execPath,['scripts/quality.mjs',...args]);
  const put = (value) => writeFileSync(join(root,'behavior.mjs'),'console.log("EXECUTOU_TESTE"); process.exit('+value+');\n');
  const ok = r => assert.equal(r.status,0,r.stderr+r.stdout);
  const fails = r => {assert.notEqual(r.status,0); assert.match(r.stdout+r.stderr,/EXECUTOU_TESTE/);};
  ok(git('init','-q'));
  ok(git('config','user.name','Quality Fixture'));
  ok(git('config','user.email','fixture@example.invalid'));
  ok(git('config','commit.gpgsign','false'));
  writeFileSync(join(root,'package.json'),JSON.stringify({scripts:{check:'node --check behavior.mjs',test:'node behavior.mjs'}}));
  mkdirSync(join(root,'scripts'));
  const source=fileURLToPath(new URL('../../scripts/quality.mjs',import.meta.url));
  copyFileSync(source,join(root,'scripts/quality.mjs'));
  put(0);
  ok(git('add','.'));
  ok(git('commit','-qm','baseline'));
  return {git,cli,put,ok,fails};
}

test('staging guiado não altera o índice quando o teste falha',t=>{
  const {git,cli,put,ok,fails}=fixture(t);
  put(1);
  fails(cli('stage','behavior.mjs'));
  assert.equal(git('diff','--cached','--name-only').stdout.trim(),'');
  put(0);
  writeFileSync(join(git('rev-parse','--show-toplevel').stdout.trim(),'nota.txt'),'teste\n');
  ok(cli('stage','nota.txt'));
  assert.equal(git('diff','--cached','--name-only').stdout.trim(),'nota.txt');
});

test('gate de commit testa o índice e não a cópia de trabalho',t=>{
  const {git,cli,put,ok,fails}=fixture(t);
  put(1); ok(git('add','behavior.mjs')); put(0);
  fails(cli('index'));
  ok(git('add','behavior.mjs')); put(1);
  ok(cli('index'));
});

test('gate de push rejeita commit quebrado mesmo se a cópia local foi consertada',t=>{
  const {git,cli,put,ok,fails}=fixture(t);
  const good=git('rev-parse','HEAD').stdout.trim();
  put(1); ok(git('commit','-qam','broken'));
  const bad=git('rev-parse','HEAD').stdout.trim();
  put(0);
  fails(cli('commit',bad));
  ok(cli('commit',good));
});
