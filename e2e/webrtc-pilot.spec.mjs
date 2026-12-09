import {test,expect} from '@playwright/test';
import {startPilot} from '../experiments/webrtc/pilot.mjs';

test('duas sessões Chrome recebem canvas sintético e interrompem após revogar',async ({browser})=>{
  const pilot=await startPilot({loopbackTest:true});
  const host=await browser.newContext();
  const viewer=await browser.newContext({viewport:{width:393,height:749},isMobile:true,hasTouch:true});
  try {
    const hp=await host.newPage(), vp=await viewer.newPage();
    await Promise.all([hp.goto(pilot.hostOrigin),vp.goto(pilot.viewerOrigin)]);
    await hp.getByRole('button',{name:'Iniciar vídeo sintético'}).click();
    const code=hp.locator('#code');
    await expect(code).toHaveText(/^[a-zA-Z0-9_-]{24}$/);
    await vp.getByLabel('Código do host').fill(await code.textContent());
    await vp.getByRole('button',{name:'Parear'}).click();
    await expect(vp.getByRole('status').and(vp.locator('#status'))).toContainText('Vídeo sintético em reprodução',{timeout:12_000});
    await expect.poll(()=>vp.locator('video').evaluate(v=>v.getVideoPlaybackQuality().totalVideoFrames),{timeout:5000}).toBeGreaterThanOrEqual(2);
    await vp.getByRole('button',{name:'Conferir rota'}).click();
    await expect(vp.locator('#route-result')).toContainText('Confira os dois IPs');
    const local=vp.getByLabel('IP Tailscale deste aparelho'),remote=vp.getByLabel('IP Tailscale do outro aparelho');
    await local.fill('192.0.2.10');await remote.fill('198.51.100.20');
    await vp.getByLabel('Conferi no Tailscale dos dois aparelhos').check();
    await vp.getByRole('button',{name:'Conferir rota'}).click();
    await expect(vp.locator('#route-result')).toHaveText(/não coincide|Não foi possível|não usa um par direto/);
    await expect(local).toHaveValue('');await expect(remote).toHaveValue('');
    await hp.getByRole('button',{name:'Encerrar piloto'}).click();
    await expect(vp.getByRole('status').and(vp.locator('#status'))).toContainText('Piloto encerrado',{timeout:5_000});
    await expect(vp.locator('video')).toBeHidden();
  } finally {
    await Promise.all([host.close(),viewer.close()]);
    await pilot.close();
  }
});
