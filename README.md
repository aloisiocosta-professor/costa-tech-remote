# COSTA TECH Remote

Protótipo privado em **Node.js 24** para visualizar a tela principal de um Windows no navegador Android. Somente leitura, com pareamento de uso único. Não é uma implementação do protocolo do TailRemote nem um produto pronto para distribuição.

## Primeira verificação sem capturar a tela

```sh
node --version
npm run check
npm test
npm start -- --demo
```

Abra o endereço de loopback mostrado no terminal e use o código exibido ali. Espere ver barras coloridas em movimento e o contador de quadros subir. Clique em **Encerrar visualização**: o código anterior não deve voltar a funcionar. Não há dependências npm de execução nem coleta de dados.

## Piloto privado no Windows

**No Windows desbloqueado e com sua área de trabalho interativa**, rode a versão sintética primeiro. Para testar a tela física, pare o servidor e execute `npm start -- --screen`. O navegador no próprio PC deve mostrar a tela principal após parear. Use uma tela de teste com conteúdo não sensível; o modo real inclui janelas visíveis, inclusive notificações.

Para o Android, use uma rede privada Tailscale já configurada, com HTTPS habilitado nos termos da [documentação do Tailscale Serve](https://tailscale.com/docs/reference/tailscale-cli/serve). Verifique `tailscale serve status`, escolha uma porta HTTPS ainda não utilizada (por exemplo, **8443**) e mantenha a configuração do TailRemote intacta:

```powershell
tailscale serve --bg --https=8443 http://127.0.0.1:47824
tailscale serve status
```

Copie **a origem HTTPS exibida no novo bloco**, sem acrescentar caminho ou código. Informe-a ao iniciar o host; substitua o exemplo abaixo pelo seu:

```powershell
npm start -- --screen --https-origin 'https://SEU-PC.SUA-REDE.ts.net:8443'
```

No Chrome do Android conectado à mesma tailnet, abra a origem HTTPS e digite o código mostrado pelo host. Espere quadros mudarem quando você mover uma janela no Windows. No máximo uma sessão de 30 minutos por execução. Pare o compartilhamento com Ctrl+C. Se você criou **este** encaminhamento, remova-o ao terminar com `tailscale serve --https=8443 off`; não use `serve reset` nos outros serviços.

## Diagnóstico e limites

- **Sem página:** confira se a origem HTTPS é a publicada pelo Serve e se os aparelhos estão na mesma tailnet.
- **Sem sessão:** gere outro código reiniciando o host. Não copie códigos, cookies ou URLs internas para issues.
- **Sessão ativa, sem quadro:** o visualizador mostra o código da falha retornada pelo host. Compare primeiro com o modo sintético, depois com captura local no Windows. A captura depende da sessão interativa do Windows e da política local do PowerShell.
- **Quadros em movimento:** o contador no navegador é distinto do contador de quadros produzidos pelo host.

O host escuta somente em `127.0.0.1`; não use Funnel, encaminhamento no roteador ou serviço público. A imagem da tela não é escrita em disco. O Helper inicial usa GDI para testar um caminho diferente de Windows Graphics Capture e não exige FFmpeg. Captura até 960×540, cerca de um quadro por segundo, apropriada para provar o fluxo, não para streaming de jogos. Não inclui controle remoto, áudio, seleção de monitor, área de transferência, transferência de arquivos, WebRTC nem vídeo de tela bloqueada. DXGI, WebRTC e latência ficam para avaliação posterior.

## Desenvolvimento

`feature/* → develop → main`. Cada PR referencia issue e registra teste, SHA e limites. Conventional Commits e SemVer. GitHub Actions valida Node.js 24 em Windows e Linux; não simula a área de trabalho interativa. [Arquitetura e aceite](docs/aceite.md). GitHub Pages é reservado a documentação e demonstração sintética, não ao host.

### TDD e verificações do Git

1. Escreva um teste que descreva o comportamento desejado. Rode `npm test` e observe a falha esperada (vermelho).
2. Faça a menor mudança que deixa o teste verde. Refatore com os testes verdes.
3. Só depois use `node scripts/quality.mjs stage <arquivo1> <arquivo2>` para executar a suíte e adicionar os arquivos indicados ao índice. O Git não tem um hook padrão antes de `git add`, portanto o comando guiado é o gate de pré-staging.
4. Em cada clone, ative os hooks versionados uma vez com `git config --local core.hooksPath .githooks`. Antes de confirmar, confira o caminho anterior se já houver hooks locais. O pre-commit testa a versão staged; o pre-push testa a ponta de cada ref enviada, independentemente das alterações soltas na cópia local.
5. No PR vinculado à issue, registre a falha inicial, o resultado final e os cenários manuais pendentes. O GitHub Actions roda o mesmo gate no Linux e no Windows. Isso não substitui o ensaio em dispositivos reais.

### Suíte de qualidade

- `npm run test:unit`: opções do CLI, regras de acesso, captura sintética e protocolo do auxiliar.
- `npm run test:integration`: HTTP, CLI em subprocesso e validações Git em repositórios temporários.
- `npm test`: as duas camadas acima, com limiares de cobertura do servidor e dos módulos Node.js.
- `npm ci`, `npx playwright install chromium`, `npm run test:e2e`: abre o app real em Chromium desktop e móvel com tela fictícia. Playwright é apenas uma dependência de desenvolvimento.

Veja a [matriz de qualidade e roteiro de aceite](docs/qualidade.md). Executar o app não exige navegador de testes instalado por npm.
