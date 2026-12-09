// Executada em uma página de teste. Não acessa a tela nem usa STUN/TURN.
export async function runVideoSample({durationMs}) {
  const started=performance.now();
  const sender=new RTCPeerConnection({iceServers:[]});
  const receiver=new RTCPeerConnection({iceServers:[]});
  const canvas=document.createElement('canvas');
  canvas.width=1280; canvas.height=720;
  const context=canvas.getContext('2d');
  const video=Object.assign(document.createElement('video'),{muted:true,playsInline:true});
  document.body.append(video);
  const source=canvas.captureStream(60);
  let raf, frameCallback, serial=0, presented=0;
  const render=()=>{
    context.fillStyle=serial%2 ? '#123a44' : '#5b3818';
    context.fillRect(0,0,1280,720);
    context.fillStyle='#fff';
    context.font='64px monospace';
    context.fillText(String(++serial),120,160);
    context.fillRect((serial*17)%1160,310,120,180);
    raf=requestAnimationFrame(render);
  };
  const count=()=>{
    presented++;
    frameCallback=video.requestVideoFrameCallback(count);
  };
  const limit=async (promise,label)=>{
    let timer;
    try { return await Promise.race([promise,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new Error(label)),4500);
    })]); } finally { clearTimeout(timer); }
  };
  const gather=async (peer,description)=>{
    await peer.setLocalDescription(description);
    if(peer.iceGatheringState==='complete') return;
    let listener;
    try {
      await limit(new Promise(resolve=>{
        listener=()=>{ if(peer.iceGatheringState==='complete') resolve(); };
        peer.addEventListener('icegatheringstatechange',listener);
        listener();
      }),'Candidatos locais indisponíveis');
    } finally { peer.removeEventListener('icegatheringstatechange',listener); }
  };
  const inbound=async ()=>[...(await receiver.getStats()).values()]
    .find(item=>item.type==='inbound-rtp'&&item.kind==='video');
  let result;
  try {
    const track=new Promise(resolve=>receiver.addEventListener('track',resolve,{once:true}));
    sender.addTrack(source.getVideoTracks()[0],source);
    render();
    await gather(sender,await sender.createOffer());
    await receiver.setRemoteDescription(sender.localDescription);
    await gather(receiver,await receiver.createAnswer());
    await sender.setRemoteDescription(receiver.localDescription);
    const received=await limit(track,'Trilha de vídeo não chegou');
    video.srcObject=new MediaStream([received.track]);
    await limit(new Promise((resolve,reject)=>{
      frameCallback=video.requestVideoFrameCallback(()=>{count();resolve();});
      video.play().catch(reject);
    }),'Nenhum quadro sintético foi apresentado');
    const firstFrameMs=Math.round(performance.now()-started);
    const before=await inbound(), firstPresented=presented, measurementStart=performance.now();
    await new Promise(resolve=>setTimeout(resolve,durationMs));
    const seconds=(performance.now()-measurementStart)/1000, after=await inbound();
    if(!after) throw new Error('Estatística do receptor indisponível');
    const decoded=after.framesDecoded-(before?.framesDecoded??0);
    const shown=presented-firstPresented;
    result={width:video.videoWidth,height:video.videoHeight,firstFrameMs,decoded,
      presented:shown,presentedFps:Number((shown/seconds).toFixed(2)),
      dropped:after.framesDropped-(before?.framesDropped??0)};
  } finally {
    cancelAnimationFrame(raf);
    if(frameCallback!==undefined) video.cancelVideoFrameCallback(frameCallback);
    source.getTracks().forEach(track=>track.stop());
    video.srcObject=null;
    video.remove();
    sender.close(); receiver.close();
  }
  return {...result,closed:sender.signalingState==='closed'&&receiver.signalingState==='closed'};
}
