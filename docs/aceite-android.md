# Aceite físico de vídeo e controle no Android

Refs #2, #3, #5, #6, #9, #15, #16 e #17.

## O que já foi observado

O fluxo de tela real Windows → Chrome Android funcionou no mesmo Wi-Fi por Tailscale com o MVP 0.1.0. Isso não mede desempenho nem valida controle remoto, HUD ou revogação física. O CI com navegador móvel emulado não substitui esse ensaio.

## Ensaio reproduzível

1. Use Windows interativo e Android físico na mesma rede privada. Registre SHA, versões, adaptador e transporte direto/relay sem copiar endereços internos. Não use serviço público.
2. Use apenas janela fictícia com padrão animado e IDs de quadro. Execute modo sintético e, depois, captura real. Registre tempo até primeiro quadro e três rodadas de cinco minutos após aquecimento no perfil 1280×720.
3. Conte apenas quadros únicos apresentados no navegador. Informe FPS de cada rodada, intervalos p95, perdas, CPU/GPU e resolução. Para latência ponta a ponta use referência comum (por exemplo, filmagem de ambas as telas com conteúdo fictício, sem anexá-la à issue). Não subtraia números de relógios não sincronizados. No perfil de referência, alvo inicial ≥60 FPS em cada rodada e p95 de latência ≤100 ms. Separe LAN direta de relay.
4. Quando houver controle, prove que o modo leitura não aplica entrada. Conceda controle localmente por uma sessão, teste cursor, clique, arraste e texto fictício. Confirme que revogar ou desconectar bloqueia novos eventos e solta teclas/botões pressionados.
5. Quando houver HUD, teste dois toques simultâneos, inversão de orientação, cancelamento, perda de foco e interrupção. Use jogo local/offline compatível. Verifique uma falha de vídeo e se o fallback é visível e não falsifica FPS.
6. Encerre o visualizador e o host. Confirme que a sessão anterior não volta a mostrar quadros e que o código não pode ser reutilizado. Não grave tráfego com entrada do usuário.

## Registro por SHA

| Cenário | Resultado | Medidas ou motivo de pendência |
| --- | --- | --- |
| Sintético no Android | Pendente | |
| Tela real no Android | Pendente | |
| 720p/60 FPS (três rodadas) | Pendente | |
| Mouse e teclado autorizados | Pendente | |
| HUD multitouch | Pendente | |
| Sessão revogada / teclas soltas | Pendente | |
| Fallback sinalizado | Pendente | |

Usar “pendente” ou “não aplicável” quando pertinente. Não anexar imagens, credenciais, dados digitados, códigos ou URLs privadas. Não promover candidato a release em `main` com um critério obrigatório pendente.

## Diagnóstico da cadência do MVP

Depois de parear, abra **Diagnóstico da transmissão**. Aguarde pelo menos 10 amostras com a aba em primeiro plano. Registre modo, cadência, intervalo p95 e as três durações sem copiar imagem ou código. Repita para demo e tela de teste no Android.

- **Host**: tempo de produção do quadro no host. Na captura JPEG inclui IPC, captura e codificação, ainda sem separar essas etapas.
- **HTTP total**: início do pedido até o corpo completo no navegador; já inclui o host e não mede só a rede.
- **Decodificação**: início da decodificação até a imagem pronta no navegador. A cadência é de sequências únicas decodificadas; não é contagem de apresentações no compositor. Use o ensaio físico acima para aceite de vídeo.
- O MVP usa espera de 1000 ms entre consultas. Este diagnóstico é a linha de base, não uma otimização que entrega 60 FPS.
