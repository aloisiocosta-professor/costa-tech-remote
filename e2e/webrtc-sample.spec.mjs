import {test,expect} from '@playwright/test';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {runVideoSample} from './support/webrtc-sample.mjs';

test('prova transporte WebRTC de vídeo sintético 720p e encerra ambos os lados',async ({page})=>{
  const server=createServer((_,res)=>{
    res.setHeader('Content-Type','text/html; charset=utf-8');
    res.end('<!doctype html><title>Laboratório sintético de vídeo</title><main></main>');
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    await page.goto('http://127.0.0.1:'+server.address().port);
    const sample=await page.evaluate(runVideoSample,{durationMs:2000});
    console.log('WebRTC sintético, loopback do navegador: '+JSON.stringify(sample));
    expect(sample.width).toBe(1280);
    expect(sample.height).toBe(720);
    expect(sample.decoded).toBeGreaterThanOrEqual(2);
    expect(sample.presented).toBeGreaterThanOrEqual(2);
    expect(sample.belowTarget).toBe(0);
    expect(sample.closed).toBe(true);
  } finally {
    await new Promise(r=>{server.close(r);server.closeAllConnections();});
  }
});
