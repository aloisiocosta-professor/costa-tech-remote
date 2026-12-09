import {spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

function run(bin,args,{cwd,env=process.env,capture=false}={}) {
  const result=spawnSync(bin,args,{cwd,env,encoding:'utf8',stdio:capture?['ignore','pipe','inherit']:'inherit'});
  if (result.error) throw result.error;
  if (result.status!==0) throw new Error(bin+' '+args[0]+' falhou ('+(result.status??result.signal)+').');
  return result.stdout?.trim();
}
const git=(args,options)=>run('git',args,options);
const capture={capture:true};
function verify(cwd,env=process.env) {
  for (const script of ['check','test']) run(process.execPath,['--run',script],{cwd,env});
}
function snapshot(tree) {
  // Test only the index/commit contents, not untracked or unstaged files.
  const work=mkdtempSync(join(tmpdir(),'ctr-quality-'));
  try {
    const files=join(work,'files');
    mkdirSync(files);
    const env={...process.env,GIT_INDEX_FILE:join(work,'index')};
    git(['read-tree',tree],{env});
    git(['checkout-index','--all','--ignore-skip-worktree-bits','--prefix='+files.replaceAll('\\','/')+'/'],{env});
    const cleanEnv={...process.env};
    for (const name of git(['rev-parse','--local-env-vars'],capture).split(/\s+/)) delete cleanEnv[name];
    verify(files,cleanEnv);
  } finally {rmSync(work,{force:true,recursive:true});}
}
function commitTree(oid) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(oid??'')) throw new Error('SHA do commit inválido.');
  return git(['rev-parse','--verify',oid+'^{tree}'],capture);
}

try {
  if (process.versions.node.split('.')[0]!=='24') throw new Error('Use Node.js 24.');
  const [mode,...files]=process.argv.slice(2);
  if (mode==='check') verify(process.cwd());
  else if (mode==='stage' && files.length) {
    verify(process.cwd());
    git(['--literal-pathspecs','add','--',...files]);
  } else if (mode==='index') snapshot(git(['write-tree'],capture));
  else if (mode==='commit' && files.length===1) snapshot(commitTree(files[0]));
  else if (mode==='push') {
    const targets=new Set();
    for (const line of readFileSync(0,'utf8').split(/\r?\n/).filter(Boolean)) {
      const ref=line.split(/\s+/);
      if (ref.length!==4) throw new Error('Entrada do pre-push inválida.');
      if (!/^0+$/.test(ref[1])) targets.add(commitTree(ref[1]));
    }
    for (const tree of targets) snapshot(tree);
  } else throw new Error('Use check, stage <arquivos>, index, commit <SHA> ou push.');
} catch (error) {
  console.error('[qualidade] '+error.message);
  process.exitCode=1;
}
