import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createNegotiation} from './negotiation.mjs';

const mint=()=>randomBytes(18).toString('base64url');
const equal=(a,b)=>typeof a==='string' && typeof b==='string' &&
  /^[A-Za-z0-9_-]{24}$/.test(a) && a.length===b.length &&
  timingSafeEqual(Buffer.from(a),Buffer.from(b));
function published(value) {
  try {
    const url=new URL(value);
    if(url.protocol==='https:' && /^[a-z0-9][a-z0-9.-]*\.ts\.net$/.test(url.hostname) &&
       url.origin===value) return url.origin;
  } catch {}
  throw Error('ORIGEM_PRIVADA_EXIGIDA');
}
function listen(server,port) {
  return new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,'127.0.0.1',()=>{
      server.removeListener('error',reject);
      resolve('http://127.0.0.1:'+server.address().port);
    });
  });
}
async function shutdown(server) {
  await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
}
function page(role) {
  const control=role==='host'
    ? '<button id="start">Iniciar vídeo sintético</button><p>Código para o visualizador: <output id="code"></output></p>'
    : '<form id="pair"><label for="input">Código do host</label><input id="input" type="password" required minlength="24" maxlength="24" autocomplete="off"><button>Parear</button></form>';
  return '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Laboratório privado</title><body data-role="'+role+'"><h1>Piloto WebRTC sintético</h1><p>Não captura tela, áudio ou entrada.</p>'+control+
    '<p role="status" id="status">Aguardando início.</p><video autoplay muted playsinline hidden width="320"></video>'+
    '<section id="route" hidden aria-label="Diagnóstico da rota"><h2>Rota da mídia</h2><p>Use os IPs conferidos no Tailscale dos dois aparelhos. Eles não são enviados.</p>'+
    '<label for="local-ip">IP Tailscale deste aparelho</label> <input id="local-ip" type="password" maxlength="45" autocomplete="off"><br>'+
    '<label for="remote-ip">IP Tailscale do outro aparelho</label> <input id="remote-ip" type="password" maxlength="45" autocomplete="off"><br>'+
    '<label><input id="confirm-ips" type="checkbox"> Conferi no Tailscale dos dois aparelhos</label><br>'+
    '<button id="route-check" type="button">Conferir rota</button> <output id="route-result">Não verificada.</output></section>'+
    '<button id="stop" hidden>Encerrar piloto</button><script type="module" src="/pilot-client.js"></script></body></html>';
}
async function json(req) {
  if(req.headers['content-type']?.split(';')[0]!=='application/json' ||
    !/^\d{1,5}$/.test(req.headers['content-length']??'') ||
    Number(req.headers['content-length'])>48_000) return null;
  try {
    const parts=[];
    for await(const part of req) parts.push(part);
    const body=JSON.parse(Buffer.concat(parts).toString('utf8'));
    return body && typeof body==='object' && !Array.isArray(body) ? body : null;
  } catch {return null;}
}
export async function startPilot({viewerOrigin,loopbackTest=false,hostPort=0,viewerPort=0}={}) {
  const external=loopbackTest ? undefined : published(viewerOrigin);
  const [js,route]=await Promise.all([readFile(new URL('./pilot-client.js',import.meta.url)),readFile(new URL('./ice-route.mjs',import.meta.url))]);
  let hostOrigin,viewerTarget,session,code,hostSecret,viewerSecret,attempts=0,paired=false,ended=false,expires;
  const end=()=>{
    ended=true; clearTimeout(expires);
    if(session) session.revoke(session.host);
    code=hostSecret=viewerSecret=undefined;
  };
  const build=role=>createServer({headersTimeout:5000,requestTimeout:8000,maxHeaderSize:4096},(req,res)=>{
    async function handle() {
      const origin=role==='host' ? hostOrigin : external??viewerTarget;
      const cookie=role==='host' ? 'ctr-lab-host' : external ? '__Host-ctr-lab-viewer' : 'ctr-lab-viewer';
      const path=req.url;
      const send=(status,body,type='application/json; charset=utf-8')=>{
        res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store',
          'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
          'Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; media-src blob:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
          'Permissions-Policy':'display-capture=(), camera=(), microphone=()'});
        res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
      };
      if(!origin || req.headers.host!==new URL(origin).host) return send(403,{error:'ORIGEM_RECUSADA'});
      if(req.method==='GET' && path==='/') return send(200,page(role),'text/html; charset=utf-8');
      if(req.method==='GET' && path==='/pilot-client.js') return send(200,js,'text/javascript; charset=utf-8');
      if(req.method==='GET' && path==='/ice-route.mjs') return send(200,route,'text/javascript; charset=utf-8');
      const post=req.method==='POST', get=req.method==='GET';
      if(post && req.headers.origin!==origin) return send(403,{error:'ORIGEM_RECUSADA'});
      if(get && req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin')
        return send(403,{error:'ORIGEM_RECUSADA'});
      const setCookie=secret=>res.setHeader('Set-Cookie',cookie+'='+secret+'; Path=/; HttpOnly; SameSite=Strict'+(role==='viewer'&&external?'; Secure':''));
      if(post && role==='host' && path==='/start') {
        if(session || ended) return send(410,{error:'PILOTO_ENCERRADO'});
        const body=await json(req);
        if(!body) return send(400,{error:'INVALIDO'});
        if(session || ended) return send(410,{error:'PILOTO_ENCERRADO'});
        session=createNegotiation({ttlMs:120_000}); session.approve(session.host);
        expires=setTimeout(end,120_000); expires.unref();
        hostSecret=mint(); code=mint(); setCookie(hostSecret);
        return send(200,{code});
      }
      if(post && role==='viewer' && path==='/pair') {
        if(ended || paired) return send(410,{error:'PILOTO_ENCERRADO'});
        if(!session) return send(409,{error:'SEM_HOST'});
        if(attempts>=12) return send(429,{error:'LIMITE'});
        attempts++;
        const body=await json(req);
        if(ended || paired) return send(410,{error:'PILOTO_ENCERRADO'});
        if(!equal(body?.code,code)) return send(401,{error:'CODIGO_INVALIDO'});
        paired=true; code=undefined; viewerSecret=mint(); setCookie(viewerSecret);
        return send(200,{ok:true});
      }
      if(!((path==='/signal' && (post||get)) || (path==='/stop'&&post))) return send(404,{error:'NAO_ENCONTRADO'});
      const secret=(req.headers.cookie??'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
      if(ended || !session || !equal(secret,role==='host'?hostSecret:viewerSecret)) return send(401,{error:'SEM_SESSAO'});
      const key=session[role];
      if(path==='/stop') {end();return send(200,{ok:true});}
      try {
        if(get) return send(200,{description:session.read(key)});
        session.post(key,await json(req));
        return send(200,{ok:true});
      } catch(error) {
        return send(error.message==='ENCERRADA'?401:400,{error:'SINAL_INDISPONIVEL'});
      }
    }
    void handle().catch(()=>{if(!res.headersSent && !res.destroyed){res.writeHead(500,{'Cache-Control':'no-store'});res.end();}});
  });
  const host=build('host'), viewer=build('viewer');
  try {
    hostOrigin=await listen(host,hostPort);
    viewerTarget=await listen(viewer,viewerPort);
    return {hostOrigin,viewerTarget,viewerOrigin:external??viewerTarget,
      close:async()=>{end();await Promise.all([shutdown(host),shutdown(viewer)]);}};
  } catch(error) {end();await Promise.all([shutdown(host),shutdown(viewer)]);throw error;}
}
