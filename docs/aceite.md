# Critérios e evidências

## Fluxo do MVP 0.1.0

1. O proprietário inicia Node.js 24 em loopback e escolhe a fonte: sintética (padrão) ou tela principal (opção explícita).
2. O navegador pareia com um código aleatório, de uso único e com validade de cinco minutos. O caminho remoto usa HTTPS privado, sem exposição pública.
3. O host captura sob demanda. O navegador descarta cada imagem anterior e pausa consultas na aba em segundo plano. Sem persistência de imagens.
4. O navegador distingue sem sessão, falha no host e falha ao receber/exibir o quadro. Encerrar invalida a sessão no servidor; Ctrl+C é a revogação local definitiva.

| Aceite | Onde demonstrar |
| --- | --- |
| Sem pareamento, nenhuma captura ou status privado | Teste HTTP automatizado |
| Código expira e não é reutilizado, sessão revogável | Teste HTTP automatizado |
| Recebe PNG sintético com contador crescente | Teste HTTP e navegador |
| Captura JPEG real em sessão interativa sem WGC/FFmpeg | Windows desbloqueado, tela fictícia |
| Android visualiza a tela via HTTPS privado, após parear | Ensaio manual, sem dados pessoais |
| Não há áudio, entrada remota, canal de arquivos nem deploy automático | Revisão de código e workflow |

## Próximas decisões

Só considerar DXGI e WebRTC após medir captura, envio, exibição e latência separadamente. Escolher o backend de captura no Windows com base em teste na Intel e na NVIDIA, sem assumir que codec alternativo corrige falha de captura. Controle remoto exige autorização local explícita e testes próprios de revogação antes de ser implementado.
