import {test as base,expect} from '@playwright/test';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
const cli=fileURLToPath(new URL('../src/cli.mjs',import.meta.url));

async function start(instance) {
  instance.listen(0,'127.0.0.1');
  await once(instance,'listening');
  return instance.address().port;
}

const test=base.extend({
  demo:async ({},use)=>{
    const temp=createServer();
    const port=await start(temp);
    await new Promise(r=>temp.close(r));
    const origin='http://127.0.0.1:'+port;
    const child=spawn(process.execPath,[cli,'--demo','--port',String(port)],{stdio:['ignore','pipe','ignore']});
    const lines=createInterface({input:child.stdout});
    const exited=once(child,'close');
    const links=createServer((_,res)=>{
      res.setHeader('Content-Type','text/html; charset=utf-8');
      res.end('<a href="'+origin+'/">Abrir o visualizador</a>');
    });
    let timer;
    try {
      const code=await Promise.race([
        new Promise((resolve,reject)=>{
          timer=setTimeout(()=>reject(new Error('Demo não iniciou')),5000);
          lines.on('line',line=>{
            const code=line.match(/:\s+([A-Za-z0-9_-]{24})$/)?.[1];
            if (code) resolve(code);
          });
        }),
        exited.then(()=>{throw new Error('Host encerrou antes do pareamento');})
      ]);
      await use({origin,code,link:'http://localhost:'+await start(links)});
    } finally {
      clearTimeout(timer);
      lines.close();
      if (links.listening) await new Promise((resolve,reject)=>{
        links.close(error=>error ? reject(error) : resolve());
        // A aba ainda existe no teardown e pode ter conexões de preconnect abertas.
        links.closeAllConnections();
      });
      child.kill();
      await exited.catch(()=>{});
    }
  }
});

test('abre por link externo, para o código inválido, recebe imagem e revoga',async ({page,demo})=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(demo.link);
  const opened=page.waitForResponse(r=>r.url()===demo.origin+'/');
  await page.getByRole('link',{name:'Abrir o visualizador'}).click();
  const navigation=await opened;
  expect(navigation.status()).toBe(200);
  expect(await navigation.request().headerValue('sec-fetch-site')).toBe('cross-site');
  const input=page.getByLabel('Código de uso único');
  await input.fill(demo.code==='A'.repeat(24)?'B'.repeat(24):'A'.repeat(24));
  await page.getByRole('button',{name:'Parear',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Código incorreto');
  await input.fill(demo.code);
  await page.getByRole('button',{name:'Parear',exact:true}).click();
  await expect(page.getByRole('img',{name:'Quadro recebido da tela do host'})).toHaveJSProperty('naturalWidth',320);
  await expect(page.getByText(/Quadros exibidos: [2-9]/)).toBeVisible();
  await page.getByText('Diagnóstico da transmissão', {exact:true}).click();
  await expect(page.locator('#diagnostics')).toContainText(/Cadência: .+ FPS/);
  await expect(page.locator('#diagnostics')).toContainText(/Host: .+ ms/);
  const stopped=page.waitForResponse(r=>r.url().endsWith('/api/stop'));
  await page.getByRole('button',{name:'Encerrar visualização'}).click();
  expect((await stopped).status()).toBe(200);
  await expect(page.getByRole('heading',{name:'Tela do host'})).toBeHidden();
  await expect(page.locator('#diagnostics')).toBeHidden();
  expect((await page.request.get(demo.origin+'/api/frame')).status()).toBe(401);
  expect(errors).toEqual([]);
});
