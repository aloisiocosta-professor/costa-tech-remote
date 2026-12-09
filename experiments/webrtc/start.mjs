import {startPilot} from './pilot.mjs';
const args=process.argv.slice(2);
if(args.length!==1) {
  console.error('Uso: node experiments/webrtc/start.mjs https://NOME.ts.net:PORTA');
  process.exitCode=1;
} else {
  try {
    const pilot=await startPilot({viewerOrigin:args[0]});
    console.log('Operador, somente no computador local: '+pilot.hostOrigin);
    console.log('Alvo local do proxy privado do visualizador: '+pilot.viewerTarget);
    console.log('Abra o operador e inicie o canvas. O código aparece só na página local.');
    for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{void pilot.close();});
  } catch {console.error('Não foi possível iniciar o laboratório privado.');process.exitCode=1;}
}
