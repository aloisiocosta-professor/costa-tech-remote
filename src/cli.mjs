import { parseArgs } from 'node:util';
import { demoCapture, windowsCapture } from './capture.mjs';
import { remoteServer } from './server.mjs';

try {
  if (process.versions.node.split('.')[0] !== '24') throw new Error('Use Node.js 24.');
  const {values} = parseArgs({options: {
    screen:{type:'boolean'}, demo:{type:'boolean'}, 'https-origin':{type:'string'},
    port:{type:'string',default:'47824'}, help:{type:'boolean'}
  }});
  if (values.help) {
    console.log('node src/cli.mjs [--demo | --screen] [--https-origin https://nome.tailnet.ts.net:8443] [--port 47824]');
    process.exit(0);
  }
  if (values.screen && values.demo) throw new Error('Escolha apenas um modo.');
  const port = Number(values.port);
  if (!/^\d{1,5}$/.test(values.port) || port < 1024 || port > 65535) throw new Error('Porta inválida.');
  let origin;
  if (values['https-origin']) {
    origin = new URL(values['https-origin']);
    if (origin.protocol !== 'https:' || !/^[a-z0-9][a-z0-9.-]*\.ts\.net$/.test(origin.hostname) ||
        origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
      throw new Error('Use a origem HTTPS privada .ts.net, sem caminho ou credenciais.');
    }
  }
  const capture = values.screen ? windowsCapture() : demoCapture();
  const local = 'http://127.0.0.1:'+port;
  const origins = [local,'http://localhost:'+port];
  if (origin) origins.push(origin.origin);
  const {server,code} = await remoteServer({capture,origins});
  server.on('error',() => { console.error('Não foi possível iniciar na porta solicitada.'); process.exitCode=1; });
  server.listen(port,'127.0.0.1',() => {
    console.log('COSTA TECH Remote | '+(values.screen?'CAPTURA DA TELA PRINCIPAL':'DEMONSTRAÇÃO SINTÉTICA'));
    console.log('Visualizador: '+(origin?.origin ?? local));
    console.log('Código de uso único (5 minutos, não compartilhe em logs): '+code);
    console.log('Feche com Ctrl+C para revogar a sessão e parar a captura.');
  });
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,() => {
    capture.close(); server.close(); server.closeAllConnections();
  });
} catch (error) { console.error(error.message); process.exitCode=1; }
