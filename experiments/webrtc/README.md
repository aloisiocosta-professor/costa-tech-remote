# Experimento de vídeo privado entre dois dispositivos

Refs #3, #9 e #15. O código deste diretório não é servido pelo host do produto.

## Sequência do piloto

1. Iniciar em modo sintético separado do caminho JPEG de produção. O host é um Chrome do Windows sob controle do dono; o receptor é Chrome em Android físico. Sem áudio, controle remoto, estouro automático para a tela inteira ou serviços públicos.
2. O Node hospedará apenas a sinalização HTTPS na tailnet. Os papéis de operador local e visualizador pareado precisam de autenticação distinta; o backend deverá mapear essas credenciais às capacidades internas, nunca aceitar um papel declarado pelo navegador. O pacote de negociação mantém em memória uma oferta e uma resposta de tamanho limitado e apaga ambas na expiração ou revogação. O laboratório usa duas portas de loopback distintas, com a porta do operador fora do proxy. A troca de sinalização é separada e não está montada no host do produto.
3. No piloto sintético, verificar o par ICE selecionado e a rota efetiva sem registrar endereços, SDP ou credenciais. **O HTTPS da sinalização não garante que a mídia percorre a tailnet.** Se a rota privada exigida não for comprovada, bloquear a etapa seguinte; não recorrer a STUN/TURN públicos.
4. Somente depois do aceite do trajeto, oferecer botão de captura no Windows. A escolha de janela de teste é feita pelo dono no seletor do navegador (sem consentimento persistente). O produto deverá interromper de fato a trilha e as duas pontas de vídeo ao revogar; encerrar o estado de sinalização sozinho não encerra mídia P2P já estabelecida.
5. Medir em Android físico 720p, FPS apresentado e descartes, com o protocolo em [aceite-android.md](../../docs/aceite-android.md). Não promover a release apenas por CI emulado.

Referências: [WebRTC](https://www.w3.org/TR/webrtc/), [Screen Capture](https://www.w3.org/TR/screen-capture/) e [WebRTC Stats](https://www.w3.org/TR/webrtc-stats/).


## Como reproduzir o piloto sintético

- GitHub Actions: o teste `e2e/webrtc-pilot.spec.mjs` abre dois contextos de navegador isolados, confirma pareamento, reprodução de pelo menos dois quadros e encerramento do receptor após o operador revogar. Roda exclusivamente em loopback; não é um teste de Tailscale.
- Só para um teste deliberado em rede privada, execute `node experiments/webrtc/start.mjs https://NOME.ts.net:PORTA` com Node 24. A origem precisa ser exatamente a publicada pelo proxy HTTPS privado. O comando escolhe **duas novas portas de loopback** e não cria proxy. O administrador do teste deve apontar um encaminhamento privado dedicado apenas para o **alvo do visualizador**, nunca para o operador. Não usar Funnel, encaminhar no roteador ou apontar para uma porta/sessão em uso.
- No PC, abra apenas o endereço do operador indicado no terminal, clique em **Iniciar vídeo sintético** e digite o código no visualizador. O código é de uso único e a sessão expira em até dois minutos. O botão **Encerrar piloto** interrompe o emissor; o receptor verifica o estado e também encerra. Limpe apenas o proxy dedicado que tiver criado.
- Esta revisão não inspeciona a rota ICE selecionada: só transporte **sintético** é aceito. Não há opção para compartilhar a tela e não se conclui que a mídia percorreu o túnel Tailscale.
