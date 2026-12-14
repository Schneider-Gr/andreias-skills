---
name: jarvis-voz-mac
description: Monta no Mac um assistente de voz "Jarvis" com a Gemini Live API que lê as abas do Terminal, resume o que o Claude Code respondeu e só digita quando você diz "confirma". Use quando pedirem "Jarvis no meu Mac", "controlar o Claude Code por voz", "assistente de voz com Gemini Live" ou ao rodar /jarvis-voz-mac.
---

# Jarvis de voz no Mac

A pasta `app/` tem o código pronto (Electron + TypeScript). Seu trabalho é instalar, configurar e testar, sem pular as travas.

## Antes de começar
- macOS com o Terminal.app (outros terminais não são lidos).
- Node 22 ou mais novo.
- Chave do Gemini (https://aistudio.google.com/apikey). O uso da API pode ser cobrado: defina um limite de gasto.
- Leia `app/src/main/terminal.ts` e mostre à pessoa o que o app lê e o que envia ao Google antes de instalar.

## Passos
1. Copie `app/` para uma pasta nova (ex.: `~/jarvis`). Peça confirmação antes de instalar dependências e rode `npm ci`.
2. `cp .env.example .env && chmod 600 .env`. A própria pessoa cola a chave no arquivo. Nunca peça a chave no chat nem a imprima.
3. `npm run typecheck` e `node --test tests/mascara.test.ts`. Se falhar, pare e mostre o erro.
4. `npm run jarvis`. Ctrl+Option+J liga e desliga a conversa; Ctrl+Option+H esconde a esfera.
5. Na primeira vez o macOS pede Microfone e Automação (Terminal). Ler notificações pede Acessibilidade.

## Teste por voz (todos, nesta ordem)
- "Quais abas estão abertas?"
- "O que o Claude respondeu?"
- "Digita echo oi nesta aba." Sem dizer "confirma", nada pode ser digitado.
- Repita e diga "confirma". Agora o texto é enviado com Enter.

## Segurança
- Digitar em uma aba é executar comando com as suas permissões. A trava do "confirma" é conferida no app, mas uma voz de vídeo ou de alguém ao lado pode dizer a palavra.
- Com a conversa ligada, o app lê as abas a cada poucos segundos e os banners de notificação. O que é avisado vai ao Google com chaves, e-mails, códigos e valores mascarados. O mascaramento é por padrão de texto e pode deixar passar dados.
- Não use com abas que mostrem dados de clientes.

## O que NÃO está pronto
Abrir pela Siri, controlar outros apps, enxergar a tela e usar pelo celular. Se a pessoa pedir, diga que é trabalho novo e apresente um plano antes de codar.

## Créditos
Ideia e roteiro de pedidos inspirados no Jarvis publicado por Matheus Battisti. Versão para Mac: [@andreias.ai](https://www.instagram.com/andreias.ai/).
