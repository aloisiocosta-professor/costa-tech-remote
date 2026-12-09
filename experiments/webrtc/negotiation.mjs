// Protótipo em memória. Não é montado no servidor, nem autentica pedidos HTTP.
export function createNegotiation({now=Date.now,ttlMs=60_000}={}) {
  if (!Number.isSafeInteger(ttlMs) || ttlMs<1 || ttlMs>120_000) {
    throw new RangeError('PRAZO_INVALIDO');
  }
  const host=Symbol('host'), viewer=Symbol('viewer');
  const expiresAt=now()+ttlMs;
  let approved=false, closed=false, offer, answer;
  const timer=setTimeout(clear,ttlMs);
  timer.unref();
  function clear() {
    clearTimeout(timer);
    closed=true; approved=false; offer=answer=undefined;
  }
  function identify(key) {
    if (key!==host && key!==viewer) throw new Error('NEGADO');
    return key===host ? 'host' : 'viewer';
  }
  function requireOpen() {
    if (now()>=expiresAt) clear();
    if (closed) throw new Error('ENCERRADA');
  }
  function requireConsent() {
    requireOpen();
    if (!approved) throw new Error('SEM_CONSENTIMENTO');
  }
  return {
    host,viewer,
    approve(key) {
      if (identify(key)!=='host') throw new Error('NEGADO');
      requireOpen(); approved=true;
    },
    post(key,description) {
      const role=identify(key);
      requireConsent();
      if (!description || typeof description!=='object' || Array.isArray(description) ||
          Object.keys(description).sort().join(',')!=='sdp,type' ||
          typeof description.sdp!=='string' || Buffer.byteLength(description.sdp)>32_768 ||
          !/^v=0\r?\n/.test(description.sdp) || description.sdp.includes('\0')) {
        throw new Error('PAYLOAD_INVALIDO');
      }
      if (description.type!==(role==='host' ? 'offer' : 'answer')) throw new Error('TIPO_INVALIDO');
      if (role==='viewer' && !offer) throw new Error('SEM_OFERTA');
      if ((role==='host' && offer) || (role==='viewer' && answer)) throw new Error('JA_REGISTRADO');
      const stored={type:description.type,sdp:description.sdp};
      if (role==='host') offer=stored;
      else answer=stored;
    },
    read(key) {
      const role=identify(key);
      requireConsent();
      const stored=role==='host' ? answer : offer;
      return stored ? {...stored} : null;
    },
    revoke(key) { identify(key); clear(); }
  };
}
