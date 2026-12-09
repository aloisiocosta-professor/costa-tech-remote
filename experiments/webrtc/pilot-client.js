import {checkMediaRoute} from './ice-route.mjs';
const role=document.body.dataset.role;
const status=document.querySelector('#status'), stopButton=document.querySelector('#stop');
const video=document.querySelector('video'), code=document.querySelector('#code');
const route=document.querySelector('#route'), routeResult=document.querySelector('#route-result');
const localInput=document.querySelector('#local-ip'),remoteInput=document.querySelector('#remote-ip');
const confirmed=document.querySelector('#confirm-ips');
let peer, stream, tick, raf, stopped=false;
const messages={
  NEEDS_CONFIRMATION:'Confira os dois IPs e marque a confirmação.',
  MATCH:'O par de mídia coincide com os dois IPs informados nesta medição.',
  DIFFERENT:'O par de mídia não coincide com os IPs informados.',
  OTHER_PATH:'A mídia não usa um par direto dos aparelhos.',
  INCONCLUSIVE:'Não foi possível verificar a rota da mídia.'
};
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function send(path,body) {
  const response=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(2500),...(body===undefined?{}:{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  })});
  if(!response.ok) throw Error(response.status===401&&path==='/pair'?'Código inválido.':'Piloto indisponível.');
  return response.json();
}
function stop(message='Piloto encerrado.') {
  if(stopped) return;
  stopped=true; clearTimeout(tick); cancelAnimationFrame(raf);
  stream?.getTracks().forEach(t=>t.stop());
  if(video.srcObject) video.srcObject.getTracks().forEach(t=>t.stop());
  video.srcObject=null; video.hidden=true; stopButton.hidden=true;
  route.hidden=true; routeResult.textContent='Não verificada.';
  localInput.value=remoteInput.value='';confirmed.checked=false;
  peer?.close();
  if(code) code.textContent='';
  status.textContent=message;
}
function watch() {
  tick=setTimeout(async ()=>{
    if(stopped) return;
    try {await send('/signal');if(!stopped)watch();}
    catch {stop();}
  },500);
}
async function waitSignal() {
  const limit=performance.now()+15_000;
  while(!stopped&&performance.now()<limit) {
    const state=await send('/signal');
    if(state.description) return state.description;
    await pause(300);
  }
  throw Error('Negociação não concluída.');
}
async function local(description) {
  await peer.setLocalDescription(description);
  if(peer.iceGatheringState==='complete')return peer.localDescription.toJSON();
  let listener,timer;
  try {
    await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('ICE não concluído.')),7000);
      listener=()=>{if(peer.iceGatheringState==='complete')resolve();};
      peer.addEventListener('icegatheringstatechange',listener);listener();
    });
  } finally {clearTimeout(timer);peer.removeEventListener('icegatheringstatechange',listener);}
  return peer.localDescription.toJSON();
}
function common() {
  peer=new RTCPeerConnection({iceServers:[]});
  stopButton.hidden=false;
  peer.addEventListener('connectionstatechange',()=>{
    if(peer.connectionState==='connected'&&!stopped)route.hidden=false;
    else {route.hidden=true;routeResult.textContent='Não verificada.';}
    if(peer.connectionState==='failed')stop('Não foi possível conectar a mídia privada.');
  });
}
async function host() {
  const button=document.querySelector('#start');
  button.disabled=true;
  try {
    common();
    status.textContent='Preparando a oferta sintética.';
    const canvas=document.createElement('canvas');
    canvas.width=1280;canvas.height=720;
    const ctx=canvas.getContext('2d');
    let n=0;
    const draw=()=>{
      ctx.fillStyle=n%2?'#123a44':'#5b3818';ctx.fillRect(0,0,1280,720);
      ctx.fillStyle='white';ctx.font='64px monospace';ctx.fillText('Sintético '+(++n),80,180);
      raf=requestAnimationFrame(draw);
    };
    draw();
    stream=canvas.captureStream(60);
    const track=stream.getVideoTracks()[0];track.contentHint='detail';
    peer.addTrack(track,stream);
    const offer=await local(await peer.createOffer());
    const activation=await send('/start',{});
    await send('/signal',offer);
    if(stopped)return;
    code.textContent=activation.code;status.textContent='Aguardando visualizador.';
    watch();
    await peer.setRemoteDescription(await waitSignal());
    if(!stopped){code.textContent='';status.textContent='Visualizador pareado.';}
  } catch(error) {stop(error.message);}
}
async function viewer(event) {
  event.preventDefault();
  const form=event.currentTarget, button=form.querySelector('button');
  button.disabled=true;
  try {await send('/pair',{code:document.querySelector('#input').value});}
  catch(error){status.textContent=error.message;button.disabled=false;return;}
  document.querySelector('#input').value='';form.hidden=true;
  try {
    common();watch();status.textContent='Aguardando vídeo sintético.';
    peer.addEventListener('track',event=>{
      if(stopped)return;
      video.srcObject=new MediaStream([event.track]);video.hidden=false;
      video.requestVideoFrameCallback(()=>{if(!stopped)status.textContent='Vídeo sintético em reprodução.';});
      video.play().catch(()=>stop('Não foi possível reproduzir o vídeo.'));
    },{once:true});
    await peer.setRemoteDescription(await waitSignal());
    await send('/signal',await local(await peer.createAnswer()));
  } catch(error) {stop(error.message);}
}
document.querySelector('#route-check').addEventListener('click',async event=>{
  const input={local:localInput.value,remote:remoteInput.value,confirmed:confirmed.checked};
  localInput.value=remoteInput.value='';confirmed.checked=false;
  const button=event.currentTarget;button.disabled=true;
  let result='INCONCLUSIVE';
  try {
    if(!input.confirmed)result='NEEDS_CONFIRMATION';
    else if(peer?.connectionState==='connected')result=checkMediaRoute(await peer.getStats(),role,input);
  } catch {} finally {
    input.local=input.remote='';
    button.disabled=false;
    if(!stopped&&!route.hidden)routeResult.textContent=messages[result];
  }
});
stopButton.addEventListener('click',()=>{
  stop();void send('/stop',{}).catch(()=>{});
});
window.addEventListener('pagehide',()=>{
  if(stopped||!peer)return;
  stop();void fetch('/stop',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',keepalive:true}).catch(()=>{});
});
if(role==='host')document.querySelector('#start').addEventListener('click',host);
else document.querySelector('#pair').addEventListener('submit',viewer);
