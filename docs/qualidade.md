# Estratégia de qualidade do COSTA TECH Remote

Comece cada correção com um exemplo que falha. Escreva a menor correção, confira a suíte e refatore com os testes verdes. Use a menor camada capaz de observar a falha e mantenha poucos cenários completos para os fluxos críticos.

| Camada | Comando | O que a execução verifica |
| --- | --- | --- |
| Sintaxe | `npm run check` | Módulos Node.js, configuração de testes e JavaScript do visualizador. O Actions também valida o parse do PowerShell no Windows. |
| Unidade | `npm run test:unit` | Opções e origem HTTPS, política de acesso, PNG sintético, parser JPEG e ciclo de vida do auxiliar com processo falso. |
| Integração | `npm run test:integration` | Servidor HTTP em loopback, CLI em subprocesso, pareamento concorrente, expiração, revogação durante a captura e checks sobre índice e commits Git temporários. |
| Ponta a ponta automatizada | `npm run test:e2e` | CLI real em modo demo, link externo, rejeição de código, pelo menos dois quadros decodificados, encerramento e API sem acesso após revogação. Chromium em desktop e perfil móvel. |
| Aceite físico | issue #2 | Windows desbloqueado e Android real, pela tailnet e com janela fictícia. Não executar captura pessoal ou real no Actions. |

## Critérios de saída

- `npm test` mede apenas `src/*.mjs` e exige 85% de linhas, 80% de ramificações e 75% de funções. Web e PowerShell têm verificações próprias, não entram nesse número. O limiar detecta queda de cobertura; não prova ausência de defeitos.
- O hook de staging usa `node scripts/quality.mjs stage <arquivos>`. Os hooks de commit e push conferem a versão staged ou a ponta que será enviada. A suíte rápida inclui cobertura e não depende do Playwright. O Actions roda a suíte rápida em Linux/Windows e navegador em Linux.
- O teste do navegador usa HTTP em loopback e imagens sintéticas. O perfil móvel emula a experiência visual e de entrada, não o sistema Android nem a rede privada. O auxiliar falso testa o protocolo, não a captura física do Windows.
- No aceite físico, verificar: demo primeiro; captura real de janela de teste; quadro muda; código reutilizado é negado; encerramento bloqueia o próximo quadro. Registrar SHA, plataforma e resultado, sem armazenar imagens ou códigos.

## Referências

- [Node.js 24: executor de testes e cobertura](https://nodejs.org/docs/latest-v24.x/api/test.html).
- [Playwright: boas práticas](https://playwright.dev/docs/best-practices) e [execução em CI](https://playwright.dev/docs/ci).
- [Google Testing Blog: equilíbrio entre unidade, integração e ponta a ponta](https://testing.googleblog.com/2015/04/just-say-no-to-more-end-to-end-tests.html).
