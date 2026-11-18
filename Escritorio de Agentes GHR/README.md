# Escritório de Agentes GHR

Um escritório com 12 agentes de IA trabalhando para a GHR Compra Programada: eles atendem o
WhatsApp, captam e qualificam leads do site, cuidam de e-mails, agenda, Instagram, monetização,
do site e do notebook.

O painel visual (`index.html`) foi inspirado no vídeo de referência (escritório isométrico,
"OPERANDO", contador do dia, "PARAR TUDO", painel por agente, reunião). No vídeo, os agentes operam
mercado financeiro. Aqui eles trabalham no negócio da GHR (veja "Sobre ganhar dinheiro 24h" no fim).

---

## A equipe

| Agente | Função | Como roda | Quando |
|---|---|---|---|
| **Lia** | Recepção no WhatsApp Business: tira dúvidas, coleta dados e passa para você | Servidor (Netlify) | 24h, em segundos |
| **Caio** | Captação do site: boas-vindas no WhatsApp para quem preenche o formulário | Servidor | A cada formulário |
| **Duda** | Qualificação: nota de 0 a 100, temperatura, spam e próximo passo | Servidor | Junto com o Caio |
| **Vigia** | TI do site: páginas no ar, botão de WhatsApp, formulário, lentidão | Servidor | De hora em hora |
| **Max** | Vendas e follow-up: rascunhos para retomar leads parados | Rotina do Claude | Seg–sáb 09:10 e 16:40 |
| **Rafa** | Monetização: parceiros vendedores, indicações, leads por canal | Rotina do Claude | Segunda 08:20 |
| **Téo** | Conteúdo: cria e agenda posts do Instagram (você aprova) | Rotina do Claude | Seg/qua/sex 10:20 |
| **Nina** | Engajamento: desempenho dos posts e respostas sugeridas | Rotina do Claude | 12:40 e 19:10 |
| **Bia** | E-mails: etiquetas e rascunhos de resposta no Gmail | Rotina do Claude | 08:10, 13:10, 17:10 |
| **Sol** | Agenda: conflitos, pedidos de reunião, bloco de prospecção | Rotina do Claude | 07:10 |
| **Gus** | Secretário: briefing da manhã e fechamento do dia | Rotina do Claude | 07:20 e 18:20 |
| **Zeca** | TI do notebook: antivírus, firewall, disco, atualizações, backup | Notebook (Windows) | 12:30 |

**Regra de ouro de todos os agentes:** nenhum promete aprovação de crédito, contemplação antecipada
ou valores fora da tabela do site, e nenhum envia e-mail ou publica post sem você. O que vai direto
para o cliente sem revisão é só a Lia (respostas de dúvidas) e o Caio (boas-vindas por modelo aprovado).

---

## Onde está cada coisa

```
netlify/functions/whatsapp.mjs            Lia
netlify/functions/submission-created.mjs  Caio + Duda (o Netlify chama sozinho a cada formulário)
netlify/functions/vigia-site.mjs          Vigia (agendado de hora em hora)
netlify/functions/painel.mjs              status do dia + botão PARAR TUDO
netlify/lib/ghr.mjs                       conhecimento da GHR, Claude, WhatsApp, memória
Escritorio de Agentes GHR/index.html      painel visual do escritório
Escritorio de Agentes GHR/rotinas/        textos das rotinas (Gus, Bia, Sol, Max, Rafa, Téo, Nina)
Escritorio de Agentes GHR/ti-notebook/    Zeca (PowerShell)
```

Esta pasta **não** é publicada no site (o Netlify publica só `Estruturação site GHR`).
O repositório é público: nenhuma chave ou regra comercial interna fica nos arquivos. Os agentes
só usam informações que já estão no site.

---

## Como ligar, passo a passo

### 1. Chave do Claude
1. Crie uma chave em console.anthropic.com → API Keys.
2. No Netlify: *Site configuration → Environment variables* → `ANTHROPIC_API_KEY`.

### 2. WhatsApp Business (Cloud API da Meta)
1. Em developers.facebook.com, crie um app do tipo *Business* e adicione o produto **WhatsApp**.
2. Conecte o número **(31) 9 7174-6067**. Escolha a opção de **coexistência** com o app WhatsApp
   Business: assim você continua respondendo pelo celular quando a Lia passar a conversa para você.
3. Gere um **token permanente** (Usuário do sistema no Business Manager, permissão
   `whatsapp_business_messaging`).
4. Em *WhatsApp → Configuração → Webhook*:
   - URL: `https://ghrcompraprogramada.com/api/whatsapp`
   - Token de verificação: invente uma frase longa e use a mesma em `WHATSAPP_VERIFY_TOKEN`
   - Assine o campo **messages**.
5. Crie e aprove 2 **modelos de mensagem** (português, Brasil):
   - `boas_vindas_lead` (Marketing):
     *"Olá, {{1}}! Aqui é da GHR Compra Programada. Recebemos seu contato pelo site e já vamos te atender por aqui. Me conta: o que você está buscando?"*
   - `alerta_equipe` (Utilidade):
     *"Aviso do Escritório GHR: {{1}}"*

### 3. Variáveis de ambiente no Netlify

| Variável | O que é |
|---|---|
| `ANTHROPIC_API_KEY` | Chave do Claude |
| `WHATSAPP_TOKEN` | Token permanente da Meta |
| `WHATSAPP_PHONE_NUMBER_ID` | ID do número (painel do WhatsApp na Meta) |
| `META_APP_SECRET` | Chave secreta do app (*Configurações do app → Básico*). Sem ela, a Lia recusa tudo |
| `WHATSAPP_VERIFY_TOKEN` | A frase do passo 2.4 |
| `DONO_WHATSAPP` | Seu WhatsApp pessoal para receber avisos, ex.: `5531999998888` (use outro número, não o da empresa) |
| `PAINEL_TOKEN` | Senha do painel, com 16+ caracteres |
| `CLAUDE_MODEL` | Opcional. Padrão `claude-opus-5-5`. Para gastar menos: `claude-sonnet-5-5` |
| `WHATSAPP_MODELO_BOAS_VINDAS` / `WHATSAPP_MODELO_ALERTA` | Opcional, se der outro nome aos modelos |

### 4. Publicar
Junte o branch destes arquivos no `main`. O Netlify instala as dependências (`package.json`) e
publica as funções junto com o site.

**Teste:** mande "oi" para o número da empresa de outro celular. A Lia deve responder em segundos.
Preencha o formulário de `/empresas.html` com seu número: o Caio manda boas-vindas e você recebe o aviso.

### 5. Painel
Abra `index.html` no navegador (duplo clique). Em **Conectar**, use o `PAINEL_TOKEN`. Sem conectar,
o painel mostra uma demonstração (avisada no topo).

### 6. Rotinas (Gus, Bia, Sol, Max, Rafa, Téo, Nina)
São tarefas agendadas do Claude com os conectores **Gmail**, **Google Agenda** e **Posttar** (Instagram).
Cada arquivo em `rotinas/` tem o horário, os conectores e o texto da tarefa. Você pode criá-las em
claude.ai, ou pedir ao Claude Code: *"crie as rotinas do escritório"*.

### 7. Zeca no notebook (Windows)
Copie a pasta `ti-notebook` para o notebook. Abra o PowerShell **como administrador** e rode
(troque o destino pelo seu HD externo ou pela pasta do OneDrive):

```powershell
cd "C:\caminho\ti-notebook"
powershell -ExecutionPolicy Bypass -File .\instalar-zeca.ps1 -DestinoBackup "E:\Backup-Notebook"
```

Relatórios ficam em `Documentos\Zeca-TI`. Ele só abre um alerta quando algo está errado.

---

## Controle e segurança

- **PARAR TUDO**: botão do painel, ou mande `PARAR TUDO` do seu WhatsApp (`DONO_WHATSAPP`) para o
  número da empresa. `VOLTAR` religa. Pausado, a Lia guarda as mensagens e o Caio não envia nada.
- **Conversa com humano**: quando a Lia passa um cliente para você, ela fica em silêncio naquela
  conversa por 12 horas.
- **Webhook assinado**: a Lia só aceita mensagens com a assinatura da Meta (`META_APP_SECRET`).
- **LGPD**: o Caio só contata quem marcou o consentimento no formulário. A Lia nunca pede documento,
  senha ou cartão. Conversas e leads ficam no Netlify Blobs do site (store `escritorio-ghr`) e podem
  ser apagados por lá.

## Custos aproximados (novembro/2026)

- **Claude Opus 5.5:** US$ 4 por milhão de tokens de entrada e US$ 20 por milhão de saída. Cada
  resposta da Lia gasta em torno de 2.500 de entrada e 400 de saída, cerca de **US$ 0,02 por mensagem**
  (≈ 1.000 mensagens por US$ 20). Com `CLAUDE_MODEL=claude-sonnet-5-5`, cai pela metade.
- **WhatsApp:** responder quem chamou não tem custo dentro da janela de 24h. Os modelos (boas-vindas e
  alertas) são cobrados por mensagem pela Meta. Confira a tabela do Brasil no painel da Meta.
- **Netlify:** o plano gratuito cobre funções e Blobs nesse volume.
- **Rotinas:** usam o seu plano do Claude.

## Sobre ganhar dinheiro 24h

O vídeo de referência mostra robôs operando índices, câmbio, ouro e petróleo, com "+R$ 3.536 hoje"
na tela. Esta parte **não** foi copiada:
- O próprio painel do vídeo mostra um *stop* de R$ 7.500 por dia. Ou seja, num dia ruim o robô pode
  perder isso tudo. Um vídeo de 39 segundos mostra o dia bom.
- Robô de trading é investimento de risco, não renda garantida, e exige conta em corretora e
  capital próprio.

O que trabalha 24h aqui sem colocar seu dinheiro em risco é o funil: o cliente chama às 2h da manhã e
é atendido, quem preenche o site recebe resposta em segundos, nenhum lead fica esquecido (Max), e o
programa de parceiros e indicações (Rafa) traz vendas que você não precisa fazer sozinho.

## O que ainda não foi testado

- As funções foram verificadas (sintaxe, assinatura do webhook, telefones) e o painel foi aberto no
  navegador, mas **ainda não rodaram com as chaves reais** da Meta e do Claude. Faça os testes do passo 4.
- Os scripts do Zeca não foram executados em um Windows real. Rode `Start-ScheduledTask` uma vez e
  leia o relatório.
