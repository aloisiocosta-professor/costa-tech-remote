export function accessPolicy(origins) {
  const sources=new Set(origins.map(origin=>new URL(origin).origin));
  const hosts=new Set([...sources].map(origin=>new URL(origin).host));
  return {
    allowsRequest(method,path,headers) {
      if (!hosts.has(headers.host)) return false;
      if (headers['sec-fetch-site']!=='cross-site') return true;
      // An external link can open only the public pairing page, never the API.
      return path==='/' && method==='GET' && headers['sec-fetch-mode']==='navigate' &&
        headers['sec-fetch-dest']==='document';
    },
    allowsPairOrigin(origin) {
      return sources.has(origin);
    }
  };
}
