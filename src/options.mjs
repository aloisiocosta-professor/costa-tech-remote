import {parseArgs} from 'node:util';

export function parseOptions(args) {
  const {values}=parseArgs({args,options:{
    screen:{type:'boolean'},demo:{type:'boolean'},'https-origin':{type:'string'},
    port:{type:'string',default:'47824'},help:{type:'boolean'}
  }});
  if (values.help) return {help:true};
  if (values.screen && values.demo) throw new Error('Escolha apenas um modo.');
  const port=Number(values.port);
  if (!/^\d{1,5}$/.test(values.port) || port<1024 || port>65535) throw new Error('Porta inválida.');
  let origin;
  if (values['https-origin']) {
    const url=new URL(values['https-origin']);
    if (url.protocol!=='https:' || !/^[a-z0-9][a-z0-9.-]*\.ts\.net$/.test(url.hostname) ||
        url.username || url.password || url.pathname!=='/' || url.search || url.hash) {
      throw new Error('Use a origem HTTPS privada .ts.net, sem caminho ou credenciais.');
    }
    origin=url.origin;
  }
  return {help:false,screen:!!values.screen,port,origin};
}
