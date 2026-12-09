import {parseOptions} from './options.mjs';
import { demoCapture, windowsCapture } from './capture.mjs';
import { remoteServer } from './server.mjs';

try {
  if (process.versions.node.split('.')[0] !== '24') throw new Error('Use Node.js 24.');
  const {help,screen,port,origin}=parseOptions(process.argv.slice(2));
  if (help) {
    console.log('node src/cli.mjs [--demo | --screen] [--https-origin https://nome.tailnet.ts.net:8443] [--port 47824]');
    process.exit(0);
  }
  const capture = screen ? windowsCapture() : demoCapture();
  const local = 'http://127.0.0.1:'+port;
  const origins = [local,'http://localhost:'+port];
  if (origin) origins.push(origin);
  const {server,code} = await remoteServer({capture,origins});
  server.on('error',() => { console.error('Não foi possível iniciar na porta solicitada.'); process.exitCode=1; });
  server.listen(port,'127.0.0.1',() => {
    console.log('COSTA TECH Remote | '+(screen?'CAPTURA DA TELA PRINCIPAL':'DEMONSTRAÇÃO SINTÉTICA'));
    console.log('Visualizador: '+(origin ?? local));
    console.log('Código de uso único (5 minutos, não compartilhe em logs): '+code);
    console.log('Feche com Ctrl+C para revogar a sessão e parar a captura.');
  });
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,() => {
    capture.close(); server.close(); server.closeAllConnections();
  });
} catch (error) { console.error(error.message); process.exitCode=1; }
