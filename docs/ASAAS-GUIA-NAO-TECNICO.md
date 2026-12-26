# Guia Asaas - como obter as chaves sem ser técnico

## Para futuro Claude / futuro leitor

Este guia existe para a pessoa da diretoria que precisa liberar o gateway Asaas de pagamento do site de fantasias da A.C.S.E.G.R.E.S. Novo Império (CNPJ 27.418.102/0001-88) sem mexer no código. Foi escrito em 2026-11-29 a partir da spec técnica do CTO em `C:/Users/HP/OpenBot/Shared/novoimperio-spec-alas-hero-asaas.md`; as chaves são configuradas no painel da Vercel, nunca gravadas no repositório. O código já consome as variáveis, então nenhuma linha de código precisa mudar para esta etapa.

---

## Antes de começar

- Use o computador de quem tem acesso à conta da escola no Asaas.
- Tenha em mãos o CNPJ **27.418.102/0001-88** e um e-mail de controle da agremiação.
- As chaves são segredos: trate `ASAAS_API_KEY` e `ASAAS_WEBHOOK_TOKEN` como senha. Não cole em conversa, e-mail ou documento compartilhado.
- Se a conta ainda não existir ou ninguém da diretoria tiver login, pare aqui e peça ao responsável financeiro da escola para criar/abrir a conta. O passo a passo abaixo é o que essa pessoa deve seguir no painel.

## Passo 1 - entrar ou criar a conta

1. Abra https://www.asaas.com no navegador.
2. Clique em **Entrar** e use o e-mail e a senha da conta da escola.
3. Se ainda não houver conta, clique em **Criar conta**, escolha o tipo **Empresa / Associação** e informe o CNPJ **27.418.102/0001-88**. Conclua a verificação que o Asaas pedir.

## Passo 2 - gerar a chave de API (`ASAAS_API_KEY`)

1. No painel, abra **Minha Conta**.
2. Vá em **Integrações** e depois **API**.
3. Clique em **Gerar nova chave de API** (ou **Nova chave**).
4. Dê um nome que identifique o site, por exemplo `site-novo-imperio-2027`.
5. Copie a chave gerada. Ela começa com `$aact_...`.
6. Guarde a chave em um local seguro e temporário (por exemplo, um bloco de notas local que você apaga depois). Não compartilhe.

Essa chave é o equivalente à `ASAAS_API_KEY` usada pelo site.

## Passo 3 - criar o webhook e seu token (`ASAAS_WEBHOOK_TOKEN`)

O webhook é a forma como o Asaas avisa o site que um Pix ou cartão foi pago.

1. No painel, vá em **Integrações** e clique em **Webhooks**.
2. Clique em **Novo Webhook**.
3. No campo de URL, informe: `https://<dominio-do-site>/api/webhooks/payment` (substitua `<dominio-do-site>` pelo endereço real do site; pergunte ao time técnico se não souber).
4. Selecione os eventos:
   - `PAYMENT_RECEIVED`
   - `PAYMENT_CONFIRMED`
   - `PAYMENT_OVERDUE`
   - `PAYMENT_DELETED`
   - `PAYMENT_REFUNDED`
   - `PAYMENT_PARTIALLY_REFUNDED`
   - `PAYMENT_CHARGEBACK_REQUESTED`
   - `PAYMENT_CHARGEBACK_DISPUTE`
   - `PAYMENT_AWAITING_CHARGEBACK_REVERSAL`

   Os quatro últimos avisam o painel sobre estorno parcial e compra contestada no cartão. Se o webhook já existe, edite-o e marque os que faltam. Sem eles, o aviso nunca aparece.
5. Salve. O painel mostra um **Token de autenticação** (também chamado de `access token`). Copie esse token - ele deve ter 32 ou mais caracteres.
6. Guarde o token com o mesmo cuidado da chave de API.

Esse token é o `ASAAS_WEBHOOK_TOKEN`.

## Passo 4 - decidir sandbox ou produção (`ASAAS_ENV`)

- Use **`sandbox`** enquanto estiver testando. O Asaas oferece um ambiente de testes separado, com chaves próprias - gere uma chave de API dentro do ambiente sandbox se o painel pedir.
- Use **`production`** apenas quando a venda real for aberta.

O valor desta variável é exatamente `sandbox` ou `production`, sem aspas.

## Passo 5 - entregar as chaves ao time técnico

Entregue ao time (de forma segura, nunca no chat do canal) estes quatro valores:

| O que foi obtido | Nome usado no site |
|---|---|
| Chave de API (`$aact_...`) | `ASAAS_API_KEY` |
| Token do webhook | `ASAAS_WEBHOOK_TOKEN` |
| Ambiente escolhido | `ASAAS_ENV` |
| Provedor ativo | `PAYMENT_PROVIDER` com valor `asaas` |

O time configura essas variáveis em **Vercel > projeto novoimperio > Settings > Environment Variables**, marcando `ASAAS_API_KEY` e `ASAAS_WEBHOOK_TOKEN` como sensíveis, nos ambientes Production e Preview. Depois faz o redeploy.

## Passo 6 - o que mais precisa estar configurado

Além das chaves do Asaas, o site precisa de:

- `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` - obrigatórios em produção para guardar os pedidos. Sem eles, o checkout responde 503.
- `PUBLIC_SITE_URL` - endereço público canônico do site.

Essas configurações também ficam na Vercel e não são alteradas por este guia.

## Como saber que deu certo

- O time técnico roda `npm run check:asaas`: diagnóstico **somente leitura** (`GET`) que valida as variáveis locais do `.env`, confere se `ASAAS_API_KEY` pertence ao ambiente (`sandbox` ou `production`), confirma conta `APPROVED`, CNPJ `27.418.102/0001-88`, chave Pix `ACTIVE` e a configuração do webhook sem expor segredos no terminal nem criar cobranças reais.
- O time técnico também roda `npm run check:prod`. O comando pode continuar bloqueando dados pendentes da diretoria (contato, e-mail, endereço da quadra), mas **não** deve reclamar das chaves Asaas.
- Em sandbox, faça um pedido de teste e confirme que o status muda para pago após o webhook.
- Nenhuma chave deve aparecer em `git status`, em arquivos `.env` commitados ou em mensagens no chat.

## Checklist de Go-Live na Vercel

Antes de abrir vendas reais em produção, confira estes pontos no painel da Vercel e no domínio oficial:

1. **Variáveis de ambiente em Production (e Preview, se aplicável) na Vercel:**
   - `PAYMENT_PROVIDER=asaas`
   - `ASAAS_ENV=production`
   - `ASAAS_API_KEY` (chave de produção `$aact_prod...`, marcada como sensível)
   - `ASAAS_WEBHOOK_TOKEN` (mesmo token de 32+ caracteres cadastrado no webhook do painel Asaas, marcada como sensível)
   - `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` (obrigatórias para persistir pedidos, estoque e idempotência — sem elas o checkout retorna 503)
   - `PUBLIC_SITE_URL` (URL canônica do site em produção)
   - `CRON_SECRET` e `ADMIN_API_KEY` (segredos para `/api/analytics/cron-snapshot` e `/api/analytics/summary`)
2. **Alinhamento da URL do Webhook & DNS:**
   - A URL cadastrada no painel Asaas (`https://<dominio-ativo>/api/webhooks/payment`) precisa apontar para o domínio servido pela Vercel (onde o endpoint `POST /api/webhooks/payment` responde `200` ou `401` — nunca `404` de um site antigo/estático).
   - Após configurar ou alterar qualquer variável na Vercel, execute um **Redeploy** para que as Serverless Functions carreguem os novos valores.

## Problemas comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Pagamento não é confirmado | URL do webhook errada ou token diferente | Confira a URL no painel Asaas e o `ASAAS_WEBHOOK_TOKEN` na Vercel |
| Site retorna 503 ao tentar pagar | Variáveis Asaas ou Redis ausentes na Vercel | Confira se todas as variáveis foram adicionadas e redeploy |
| Testes funcionam, venda real falha | `ASAAS_ENV` ainda em `sandbox` | Troque para `production` e gere chaves do ambiente de produção |

---

*Fonte: spec técnica do CTO, `C:/Users/HP/OpenBot/Shared/novoimperio-spec-alas-hero-asaas.md`, seção 3 (2026-11-29). Nenhuma chave real foi obtida ou registrada neste guia; os valores acima são instruções, não credenciais.*
