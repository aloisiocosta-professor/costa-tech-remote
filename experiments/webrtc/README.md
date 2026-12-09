# Experimento de vídeo privado entre dois dispositivos

Refs #3, #9 e #15. O código deste diretório não é servido pelo host do produto.

## Sequência do piloto

1. Iniciar em modo sintético separado do caminho JPEG de produção. O host é um Chrome do Windows sob controle do dono; o receptor é Chrome em Android físico. Sem áudio, controle remoto, estouro automático para a tela inteira ou serviços públicos.
2. O Node hospedará apenas a sinalização HTTPS na tailnet. Os papéis de operador local e visualizador pareado precisam de autenticação distinta; o backend deverá mapear essas credenciais às capacidades internas, nunca aceitar um papel declarado pelo navegador. O pacote de negociação mantém em memória uma oferta e uma resposta de tamanho limitado e apaga ambas na expiração ou revogação. Não há API de rede neste PR.
3. No piloto sintético, verificar o par ICE selecionado e a rota efetiva sem registrar endereços, SDP ou credenciais. **O HTTPS da sinalização não garante que a mídia percorre a tailnet.** Se a rota privada exigida não for comprovada, bloquear a etapa seguinte; não recorrer a STUN/TURN públicos.
4. Somente depois do aceite do trajeto, oferecer botão de captura no Windows. A escolha de janela de teste é feita pelo dono no seletor do navegador (sem consentimento persistente). O produto deverá interromper de fato a trilha e as duas pontas de vídeo ao revogar; encerrar o estado de sinalização sozinho não encerra mídia P2P já estabelecida.
5. Medir em Android físico 720p, FPS apresentado e descartes, com o protocolo em [aceite-android.md](../../docs/aceite-android.md). Não promover a release apenas por CI emulado.

Referências: [WebRTC](https://www.w3.org/TR/webrtc/), [Screen Capture](https://www.w3.org/TR/screen-capture/) e [WebRTC Stats](https://www.w3.org/TR/webrtc-stats/).
