import { createFrameMeter } from './frame-meter.js';
const id = name => document.getElementById(name);
const form=id('pair'), code=id('code'), message=id('message'), frame=id('frame');
let active=false, timer, controller, url, shown=0, lastSeq;
const meter=createFrameMeter(), diagnostics=id('diagnostics');
const notify = text => { if (message.textContent !== text) message.textContent=text; };
function stopPolling() {
  active=false; clearTimeout(timer); controller?.abort();
  if(url) URL.revokeObjectURL(url);
  url=undefined; frame.removeAttribute('src'); frame.hidden=true;
  meter.reset(); diagnostics.textContent='Aguardando amostras.';
}
function closeView(text) {
  stopPolling(); id('viewer').hidden=true; id('pair-panel').hidden=false;
  code.value=''; code.focus(); notify(text);
}
function schedule(ms) { timer=setTimeout(poll,ms); }
async function poll() {
  if(!active) return;
  if(document.hidden) { schedule(1200); return; }
  controller=new AbortController();
  try {
    const requestedAt=performance.now();
    const res=await fetch('/api/frame',{signal:controller.signal,cache:'no-store'});
    if(!active) return;
    if(res.status===401) return closeView('Sessão inválida ou expirada. Gere um novo código no host.');
    if(!res.ok) {
      const data=await res.json();
      frame.hidden=true; id('caption').textContent='Nenhum quadro disponível agora.';
      notify('O host não forneceu imagem ('+(data.error??'ERRO')+').');
    } else {
      const seq=res.headers.get('X-Frame-Sequence');
      const blob=await res.blob(), receivedAt=performance.now();
      const fresh=URL.createObjectURL(blob);
      if(!active) { URL.revokeObjectURL(fresh); return; }
      const old=url; url=fresh; frame.src=fresh;
      if(old) URL.revokeObjectURL(old);
      const decodeAt=performance.now();
      await frame.decode();
      const decodedAt=performance.now();
      if(!active) return;
      frame.hidden=false;
      if(seq!==lastSeq) { shown++; lastSeq=seq; }
      if(!document.hidden) {
        const stats=meter.observe(seq,decodedAt);
        if(stats) {
          const host=res.headers.get('X-Host-Frame-Ms');
          const hostText=host===null ? 'não medido' : Number(host).toFixed(1)+' ms';
          diagnostics.textContent='Cadência: '+stats.fps+' FPS · Intervalo p95: '+stats.p95+
            ' ms ('+stats.samples+' amostras) · Host: '+hostText+
            ' · HTTP total: '+(receivedAt-requestedAt).toFixed(1)+' ms'+
            ' · Decodificação: '+(decodedAt-decodeAt).toFixed(1)+' ms';
        }
      }
      id('caption').textContent='Quadro '+seq+' · somente leitura';
      id('metrics').textContent='Quadros exibidos: '+shown;
      notify('');
    }
  } catch(error) {
    if(!active || error.name==='AbortError') return;
    frame.hidden=true; notify('Não foi possível receber ou exibir o quadro.');
  }
  if(active) schedule(1000);
}
form.addEventListener('submit',async event=>{
  event.preventDefault();
  const button=form.querySelector('button'); button.disabled=true; notify('');
  try {
    const result=await fetch('/api/pair',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({code:code.value})});
    if(!result.ok) {
      if(result.status===401) {
        code.setAttribute('aria-invalid','true');
        code.setAttribute('aria-describedby','hint message');
        notify('Código incorreto. Confira o terminal do host.'); code.focus();
      } else notify('Pareamento indisponível. Gere um novo código no host.');
      return;
    }
    code.value='';
    const res=await fetch('/api/status',{cache:'no-store'});
    if(!res.ok) {notify('Sessão não estabelecida.'); return;}
    const status=await res.json();
    id('mode').textContent=status.mode==='demo'?'DEMONSTRAÇÃO':'TELA PRINCIPAL';
    id('pair-panel').hidden=true; id('viewer').hidden=false; id('view-title').focus();
    shown=0; lastSeq=undefined; meter.reset(); active=true; void poll();
  } catch {notify('Não foi possível falar com o host.');}
  finally {button.disabled=false;}
});
code.addEventListener('input',()=>{
  if(code.hasAttribute('aria-invalid')){
    code.removeAttribute('aria-invalid'); code.setAttribute('aria-describedby','hint'); notify('');
  }
});
id('stop').addEventListener('click',()=>{
  closeView('Visualização encerrada neste navegador.');
  void fetch('/api/stop',{method:'POST'}).then(res=>{
    if(!res.ok && res.status!==401) notify('Feche o servidor no Windows para revogar a sessão.');
  }).catch(()=>notify('Feche o servidor no Windows para revogar a sessão.'));
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) { meter.reset(); diagnostics.textContent='Aguardando amostras.'; }
});
window.addEventListener('pagehide',stopPolling);
window.addEventListener('pageshow',event=>{if(event.persisted) closeView('Visualização parada. Gere um novo código no host.');});
