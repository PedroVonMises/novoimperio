# A.C.S.E.G.R.E.S. Novo Império — Site Oficial & Loja de Fantasias

Site oficial da **A.C.S.E.G.R.E.S. Novo Império** (Caratoíra, Vitória–ES — fundada em 20 de dezembro de 1956, 7× campeã do Grupo Especial, *Orquestra Capixaba de Percussão*), celebrando os **70 anos da Família Imperiana** e o enredo do Carnaval de Vitória 2027: **"O Império da Arte Desce o Morro"** (carnavalesco **Cahê Rodrigues**, desfile marcado para sábado, 30/01/2027 às 22h00 no Sambão do Povo).

Documentação: [como o sistema funciona](docs/ARCHITECTURE.md), [o que cada arquivo faz](docs/CODIGO-FONTE.md) e [regras do domínio](docs/ai/README.md). Para obter as chaves do gateway de pagamento sem ser técnico, veja [docs/ASAAS-GUIA-NAO-TECNICO.md](docs/ASAAS-GUIA-NAO-TECNICO.md).

---

## Destaques da Arquitetura

- **Identidade Editorial & Sistema Semântico:** Base 85–90% monocromática (`#121212` e `#F3F2F7`) com contrato semântico rígido (**Azul `#1769B2`/`#3196CE`** para confirmar/avançar; **Rosa `#FF69B4`** estritamente para cancelar/voltar/fechar) validado para contraste WCAG AA/AAA.
- **Vitrine de Alas com Filtro, Ordem e Sold-Out:** 11 alas numeradas a R$ 200,00, com filtro "Apenas fantasias disponíveis" e ordenação por número da ala (crescente/decrescente); cards esgotados exibem badge **ESGOTADO** e botão de compra desabilitado. A Ala 16 - **Funk e Rap** está esgotada (estoque zero em todos os tamanhos). A ala especial **Amigos do Império — 70 Anos** (R$ 180,00) não aparece na vitrine, e a venda por link está pausada desde 23/12/2026.
- **FAQ no lugar da antiga seção de Orquestra:** seção de perguntas frequentes com accordion acessível (`src/data/faq.ts`, 10 perguntas sobre compra, pagamento, retirada, tamanhos, ensaios e contato), baseada em dúvidas recorrentes e no Instagram oficial `@novoimperio`.
- **Carousel de Destaques com 6 matérias:** as 3 notícias originais mais 3 reportagens de imprensa (título 2022, quadra Polha e Arrastão oficial), paginadas em blocos de 3 com setas "anterior"/"próxima".
- **Acessibilidade 60+ (Senior-Inclusive UX):**
  - Controle persistente **`A+ Texto Maior`** no cabeçalho (escala `120%`, alvos de toque `>= 56px`, animações e transições zeradas) + opção **`Fundo Claro de Alto Contraste`**.
  - Botão flutuante amplo do **WhatsApp Oficial (`#0E7A40`)** no canto inferior direito com painel anti-golpe de 3 intenções rápidas (sem precisar digitar).
- **Checkout Modular em 4 Etapas & Voucher de Retirada:**
  - Fluxo orquestrado pelo hook `useCostumeCheckout` e dividido em 4 etapas desacopladas:
    1. `CheckoutStepCart`: Seleção de fantasia, tamanhos (M a EXG), guia de medidas e limite de até 10 itens por pedido.
    2. `CheckoutStepBuyer`: Coleta de Nome, CPF validado com algoritmo oficial, WhatsApp e E-mail.
    3. `CheckoutStepPayment`: Escolha de Pix ou Cartão de Crédito/Débito (até 3x).
    4. `CheckoutStepCharge`: Apresentação de QR Code Pix, código copia e cola, link de cartão, comprovante após a confirmação e polling automático de status.
  - Conclusão com emissão do comprovante `WithdrawalVoucher` contendo protocolo criptográfico `NI2027-...` e instruções para retirada no barracão/quadra.
- **Camada Serverless & Fonte Única da Verdade:**
  - Fonte única e autoritativa de preços e cotas em `shared/costumeCatalog.ts`, compartilhada puramente entre o frontend e a API.
  - 12 rotas serverless em `api/` (Vercel Functions), o limite do plano gratuito. A lista está em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#rotas-da-api).
  - Painel da diretoria em `/admin/`: pedidos, atenção, produção, retirada, estoque, visitas à Quadra, funil e histórico.
  - Adaptador primário **Asaas v3**, com CNPJ da agremiação `27.418.102/0001-88` (compatível com o enquadramento `399-9` de associações culturais), e adaptador alternativo **InfinitePay**. O passo a passo para a diretoria obter as chaves está em [docs/ASAAS-GUIA-NAO-TECNICO.md](docs/ASAAS-GUIA-NAO-TECNICO.md). Catálogo vigente: 12 alas (03, 04, 06, 07, 10, 12, 13, 14, 15, 16 e 18 a R$ 200,00, mais `Amigos do Império` a R$ 180,00), todas com preço confirmado (`isPlaceholderPrice: false`). A abertura (`HeroSection`) usa `hero-v2.webp` (gerada de `ala13.jpeg`) com os efeitos visuais preservados.
  - Persistência durável de pedidos (180 dias), controle de concorrência com locks e idempotência (24h), rate limiting e métricas diárias de conversão suportadas por **Upstash Redis** (com fallback local `/tmp` em desenvolvimento).

---

## Como Rodar Localmente

```bash
# 1. Instalação das dependências
npm install

# 2. Servidor de desenvolvimento local (Vite)
npm run dev

# 3. Verificação estática de tipos (Frontend + Serverless API)
npm run typecheck

# 4. Execução da suíte de testes automatizados (Vitest)
npm test

# 5. Validação rigorosa de placeholders e dados provisórios
npm run check:prod

# 6. Diagnóstico somente leitura da integração Asaas v3 (lê .env sem expor segredos)
npm run check:asaas

# 7. Pipeline completo de build de produção
npm run build

# 8. Visualização local do build gerado em dist/
npm run preview
```

---

## Variáveis de Ambiente e Configuração

As funções serverless em `api/` requerem as configurações especificadas em `.env.example`. Configure-as no seu ambiente local (arquivo `.env`) ou no painel de hospedagem (Vercel / Cloudflare) sem prefixo `VITE_`:

### Provedor de Pagamentos & Gateways
- `PAYMENT_PROVIDER`: Provedor ativo de pagamento. Valor recomendado: `asaas` (a escolha usa o CNPJ `27.418.102/0001-88`; `infinitepay` é alternativo).
- `ASAAS_ENV`: Ambiente da API Asaas v3 (`sandbox` para testes ou `production` para operação real).
- `ASAAS_API_KEY`: Chave de API gerada no painel administrativo do Asaas.
- `ASAAS_WEBHOOK_TOKEN`: Token secreto configurado para autenticação mútua dos callbacks no webhook Asaas.
- `INFINITEPAY_HANDLE`: Handle da conta da escola na InfinitePay (ex.: `novoimperio`).
- `INFINITEPAY_WEBHOOK_TOKEN`: Segredo para validação de notificações da InfinitePay.
- `PUBLIC_SITE_URL`: URL canônica pública da aplicação (ex.: `https://novoimperio.org`).

### Persistência Durável (Upstash Redis) & Segurança
- `UPSTASH_REDIS_REST_URL`: Endpoint REST do banco Upstash Redis (obrigatório em produção para persistir pedidos e métricas).
- `UPSTASH_REDIS_REST_TOKEN`: Token de autenticação REST do Upstash Redis.
- `CRON_SECRET`: Segredo de autorização Bearer exigido para disparar a rotina diária de consolidação de KPIs em `/api/analytics/cron-snapshot` (agendada via `vercel.json`).
- `ADMIN_API_KEY`: Chave de acesso ao painel `/admin/` e a `/api/analytics/summary`. Em produção precisa de pelo menos 16 caracteres.
- `ORDER_PII_ENCRYPTION_KEY`: Chave que cifra o CPF gravado nos pedidos. Sem ela, o CPF é salvo sem cifra. Se for perdida, os CPFs cifrados não podem mais ser lidos.
- `ADMIN_SESSION_SECRET`: Opcional. Assina a sessão do painel; sem ela, a assinatura deriva de `ADMIN_API_KEY`.
- `ADMIN_ALLOWED_OPERATORS`: Opcional. Nomes aceitos no login, separados por vírgula.
- `AMIGOS_MAGIC_LINK_TOKEN`: Token do link da Ala Amigos. Sem ela, vale o padrão do código, que é público. Defina antes de reativar a venda.
- `ALLOW_PLACEHOLDERS`: Quando definido como `true`, permite testes de build em staging ignorando avisos de dados provisórios.
- `ALLOW_EPHEMERAL_ORDER_STORE`: Quando definido como `true`, permite execução em produção sem Upstash Redis (não recomendado).

---

## Bloqueio de Placeholders em Produção (`check:prod`)

O script `scripts/check-placeholders.mjs` atua como guardião de qualidade antes da abertura pública de vendas:
- Bloqueia deploys se encontrar o número de WhatsApp provisório `(27) 99999-0000` em `src/data/placeholders.ts`.
- Bloqueia deploys se houver e-mails com terminação `.example` em `src/data/placeholders.ts`.
- Bloqueia deploys se houver alas marcadas com `isPlaceholderPrice: true` em `shared/costumeCatalog.ts`.
