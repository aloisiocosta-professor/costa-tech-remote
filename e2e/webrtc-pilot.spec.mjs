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
    await expect(vp.getByRole('status')).toContainText('Vídeo sintético em reprodução',{timeout:12_000});
    await expect.poll(()=>vp.locator('video').evaluate(v=>v.getVideoPlaybackQuality().totalVideoFrames),{timeout:5000}).toBeGreaterThanOrEqual(2);
    await hp.getByRole('button',{name:'Encerrar piloto'}).click();
    await expect(vp.getByRole('status')).toContainText('Piloto encerrado',{timeout:5_000});
    await expect(vp.locator('video')).toBeHidden();
  } finally {
    await Promise.all([host.close(),viewer.close()]);
    await pilot.close();
  }
});
