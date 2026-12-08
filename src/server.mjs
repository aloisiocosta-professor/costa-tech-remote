import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const publicFiles = {
  '/': ['../web/index.html','text/html; charset=utf-8'],
  '/app.js': ['../web/app.js','text/javascript; charset=utf-8'],
  '/style.css': ['../web/style.css','text/css; charset=utf-8']
};
const token = () => randomBytes(18).toString('base64url');
const validToken = s => typeof s === 'string' && /^[A-Za-z0-9_-]{24}$/.test(s);
const equal = (a,b) => validToken(a) && validToken(b) && timingSafeEqual(Buffer.from(a),Buffer.from(b));
const safeErrors = new Set(['CAPTURA_WINDOWS_FALHOU','CAPTURA_WINDOWS_INDISPONIVEL',
  'CAPTURA_WINDOWS_TIMEOUT','QUADRO_INVALIDO','CAPTURA_OCUPADA']);
export async function remoteServer({capture, origins, now=Date.now, maxAttempts=16}) {
  const sources = new Set(origins.map(origin => new URL(origin).origin));
  const hosts = new Set([...sources].map(origin => new URL(origin).host));
  const assets = new Map();
  for (const [path,[file,type]] of Object.entries(publicFiles)) {
    assets.set(path,[await readFile(new URL(file,import.meta.url)),type]);
  }
  const code = token(), codeUntil = now() + 5 * 60_000;
  let attempts = 0, consumed = false, session = null, seq = 0, cached, inFlight, captureError = null;
  const reply = (req,res,status,body,type='application/json; charset=utf-8') => {
    const bytes = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
    res.writeHead(status, {
      'Content-Type':type,'Content-Length':bytes.length,'Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'
    });
    res.end(req.method === 'HEAD' ? undefined : bytes);
  };
  const auth = req => {
    if (!session || now() >= session.until) return false;
    const name = session.secure ? '__Host-ctr' : 'ctr-local';
    return req.headers.cookie?.split(';').some(piece => {
      const [k,v] = piece.trim().split('=');
      return k === name && equal(v,session.id);
    }) ?? false;
  };
  async function frame() {
    if (cached && now() - cached.at < 900) return cached;
    if (inFlight) return inFlight;
    inFlight = Promise.resolve().then(() => capture.next()).then(data => {
      if (!Buffer.isBuffer(data) || !data.length || data.length > 3_000_000) {
        throw new Error('QUADRO_INVALIDO');
      }
      captureError = null;
      return cached = {data,id:++seq,at:now()};
    }).catch(error => {
      captureError = safeErrors.has(error.message) ? error.message : 'FALHA_DE_CAPTURA';
      throw error;
    }).finally(() => { inFlight = undefined; });
    return inFlight;
  }
  async function handle(req,res) {
    const send = (status,body,type) => reply(req,res,status,body,type);
    const path = req.url;
    // An external link can open only the public pairing page, never the API.
    const isViewerNavigation = path === '/' && req.method === 'GET' &&
      req.headers['sec-fetch-mode'] === 'navigate' && req.headers['sec-fetch-dest'] === 'document';
    if (!hosts.has(req.headers.host) ||
        (req.headers['sec-fetch-site'] === 'cross-site' && !isViewerNavigation)) {
      return send(403,{error:'ORIGEM_RECUSADA'});
    }
    if (req.method === 'POST' && (path === '/api/pair' || path === '/api/stop')) {
      const origin = req.headers.origin;
      if (!sources.has(origin)) return send(403,{error:'ORIGEM_RECUSADA'});
      if (path === '/api/stop') {
        if (!auth(req)) return send(401,{error:'SEM_SESSAO'});
        session = null; cached = undefined; capture.close();
        return send(200,{state:'encerrado'});
      }
      if (consumed || now() >= codeUntil) return send(410,{error:'CODIGO_INDISPONIVEL'});
      if (attempts >= maxAttempts) return send(429,{error:'LIMITE_DE_TENTATIVAS'});
      attempts++;
      if (req.headers['content-type']?.split(';')[0] !== 'application/json' ||
          !/^[1-9][0-9]{0,2}$/.test(req.headers['content-length'] ?? '') ||
          Number(req.headers['content-length']) > 128) {
        return send(400,{error:'PEDIDO_INVALIDO'});
      }
      let body;
      try {
        const chunks=[];
        for await(const part of req) chunks.push(part);
        body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch { return send(400,{error:'PEDIDO_INVALIDO'}); }
      if (consumed || now() >= codeUntil) return send(410,{error:'CODIGO_INDISPONIVEL'});
      if (!equal(body?.code,code)) return send(401,{error:'CODIGO_INVALIDO'});
      const secure = origin.startsWith('https:');
      session = {id:token(),until:now()+30*60_000,secure};
      // Consome o segredo mesmo que o visualizador encerre a sessão.
      consumed = true;
      const name = secure ? '__Host-ctr' : 'ctr-local';
      res.setHeader('Set-Cookie',name+'='+session.id+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=1800'+(secure?'; Secure':''));
      return send(200,{state:'pareado'});
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405,{error:'METODO_RECUSADO'});
    if (assets.has(path)) {
      const [body,type]=assets.get(path); return send(200,body,type);
    }
    if (path !== '/api/frame' && path !== '/api/status') return send(404,{error:'NAO_ENCONTRADO'});
    if (!auth(req)) return send(401,{error:'SEM_SESSAO'});
    if (path === '/api/status') return send(200,{mode:capture.mode,frames:seq,error:captureError});
    if (req.method === 'HEAD') return send(405,{error:'METODO_RECUSADO'});
    const current = session;
    try {
      const shot=await frame();
      if (session !== current || !auth(req)) return send(401,{error:'SEM_SESSAO'});
      res.setHeader('X-Frame-Sequence',String(shot.id));
      return send(200,shot.data,capture.type);
    } catch { return send(503,{error:captureError ?? 'FALHA_DE_CAPTURA'}); }
  }
  const server = createServer({requestTimeout:8000,headersTimeout:5000,maxHeaderSize:4096},
    (req,res) => { void handle(req,res).catch(() => {
      if (!res.headersSent && !res.destroyed) reply(req,res,500,{error:'ERRO_INTERNO'});
    }); });
  server.on('close',() => capture.close());
  return {server,code};
}
