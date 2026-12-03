# Arquitetura Técnica — A.C.S.E.G.R.E.S. Novo Império

Documentação canônica de arquitetura, contratos de dados, design system e infraestrutura da plataforma digital oficial da **A.C.S.E.G.R.E.S. Novo Império** (Caratoíra, Vitória–ES) para o Carnaval de Vitória 2027.

Estado verificado no commit HEAD `a0d9ad5` (Novembro/2026).

---

## 1. Visão Geral e Stack Tecnológica

O projeto é uma aplicação web híbrida de alta performance e acessibilidade inclusiva, combinando uma Single Page Application (SPA) responsiva no frontend com uma camada de microsserviços serverless na borda (Vercel Functions) para o processamento de pagamentos, persistência durável e telemetria de funil de vendas.

O objetivo central é celebrar os **70 anos da Família Imperiana** (fundada em 20 de dezembro de 1956) e viabilizar a comercialização oficial das fantasias para o enredo de 2027: **"O Império da Arte Desce o Morro"** (carnavalesco Cahê Rodrigues, desfile marcado para sábado, 30/01/2027 às 22h00 no Sambão do Povo).

### Tabela de Tecnologias

| Camada | Tecnologia | Versão | Função Primária |
|---|---|---|---|
| **Core UI** | React | `^19.1.0` | Biblioteca de interface reativa e concorrente |
| **Build & Tooling** | Vite | `^6.3.5` | Bundler e servidor de desenvolvimento ultra-rápido |
| **Tipagem** | TypeScript | `~5.8.3` | Tipagem estática rigorosa no frontend e backend |
| **Animações** | Motion | `^14.14.0` | Transições e microinterações com respeito a `prefers-reduced-motion` |
| **Microinterações** | AutoAnimate & Confetti | `^0.11.0` / `^1.9.4` | Transições suaves de lista e efeitos comemorativos no checkout |
| **Ícones** | Lucide React | `^0.511.0` | Conjunto iconográfico consistente e acessível |
| **Testes** | Vitest | `^5.1.2` | Suíte de testes unitários e de integração de execução instantânea |
| **Serverless API** | Vercel Functions | Node.js ESM | 6 endpoints serverless em `api/` para checkout e telemetria |
| **Banco de Dados** | Upstash Redis | REST API | Armazenamento de pedidos, locks, rate limiting e KPIs |
| **Gateway Pagamentos** | Asaas v3 / InfinitePay | REST API | Processamento de Pix e Cartão de Crédito/Débito (Asaas para CNPJ 399-9), além de reserva em Dinheiro (na retirada) |

---

### Diagrama Geral de Arquitetura

```mermaid
graph TD
    subgraph Cliente ["Cliente / Navegador SPA"]
        UI["Vitrine & Seções Institucionais (React 19)"]
        Senior["Senior-Inclusive UX (useSeniorMode + tokens.css)"]
        Audio["SambaAudioPlayer (Web Audio API Sintetizado)"]
        CheckoutFlow["Checkout Modal 4 Etapas (useCostumeCheckout)"]
        Voucher["WithdrawalVoucher (Protocolo & Retirada)"]
        Telemetria["Telemetria de Funil (utils/referral.ts)"]
    end

    subgraph Borda ["Camada Serverless (Vercel Functions - api/)"]
        AuthCat["api/_lib/catalog.ts (Preços Autoritativos)"]
        RouteCheckout["POST /api/checkout/create"]
        RouteStatus["GET /api/checkout/status"]
        RouteWebhook["POST /api/webhooks/payment"]
        RouteEvent["POST /api/analytics/event"]
        RouteSummary["GET /api/analytics/summary"]
        RouteCron["GET|POST /api/analytics/cron-snapshot"]
        RateLimiter["api/_lib/rateLimit.ts (Proteção Anti-Abuso)"]
    end

    subgraph Dados ["Armazenamento Durável & Cache"]
        Redis[("Upstash Redis (REST)")\n- Pedidos (180d)\n- Locks & Idempotência (24h)\n- Eventos KPI (90d)\n- Rate Limiting]
        FallbackTmp[("Fallback /tmp (Dev/Staging)")\nArquivo JSON local]
    end

    subgraph Gateways ["Provedores Externos de Pagamento"]
        Asaas["Asaas v3 API\n(Pix Dinâmico, Cartão Crédito/Débito 1-3x)"]
        InfinitePay["InfinitePay Checkout\n(Links Integrados)"]
    end

    UI --> CheckoutFlow
    Senior --> UI
    Audio --> UI
    CheckoutFlow --> Voucher
    CheckoutFlow -->|1. Cria Cobrança| RouteCheckout
    CheckoutFlow -->|2. Polling Status| RouteStatus
    Telemetria -->|Eventos de Funil| RouteEvent

    RouteCheckout --> RateLimiter
    RouteCheckout --> AuthCat
    RouteCheckout -->|Lock Idempotente| Redis
    RouteCheckout -->|Cria Cobrança| Asaas
    RouteCheckout -->|Grava Pedido| Redis
    Redis -.->|Fallback se sem Redis| FallbackTmp

    RouteStatus -->|Lê Pedido & Token| Redis
    RouteStatus -->|Verifica Gateway se PENDING| Asaas

    Asaas -->|Notificação Webhook| RouteWebhook
    InfinitePay -->|Notificação Webhook| RouteWebhook
    RouteWebhook -->|Atualiza Status PAID| Redis

    RouteCron -->|Calcula Métricas| Redis
    RouteSummary -->|Lê Snapshots & Janelas| Redis
```

---

## 2. Mapa Completo de Pastas e Arquivos

```
novoimperio/
├── .agents/                    # Definições de agentes e automações locais
│   └── hooks.json
├── .env.example                # Especificação das variáveis de ambiente de produção e dev
├── .gitignore
├── index.html                  # Ponto de entrada HTML com fontes Archivo e Plus Jakarta Sans
├── package.json                # Dependências, metadados e scripts npm
├── package-lock.json
├── tsconfig.json               # Configuração TypeScript para a aplicação frontend (Vite/React)
├── tsconfig.api.json           # Configuração TypeScript para as funções serverless (Node.js ESM)
├── vercel.json                 # Configuração de cron jobs na Vercel (/api/analytics/cron-snapshot)
├── vite.config.ts              # Configuração do bundler Vite com plugin React
├── vitest.config.ts            # Configuração do executor de testes Vitest
│
├── docs/                       # Documentação técnica do projeto
│   ├── ARCHITECTURE.md         # Este documento
│   └── ASAAS-GUIA-NAO-TECNICO.md # Passo a passo para a diretoria obter as chaves Asaas (CNPJ 27.418.102/0001-88)
│
├── scripts/                    # Scripts de suporte e validação de deploy
│   └── check-placeholders.mjs  # Validador de bloqueio de dados provisórios antes do deploy
│
├── shared/                     # Código compartilhado puro (sem dependências de Node ou DOM)
│   └── costumeCatalog.ts       # Fonte única da verdade de preços, tamanhos e cotas (12 alas: 11 a R$ 200,00 + Amigos do Império a R$ 180,00)
│
├── public/                     # Ativos estáticos públicos
│   ├── robots.txt              # Diretivas para motores de busca (Allow: /, Disallow: /api/, sitemap)
│   ├── sitemap.xml             # Mapa XML canônico indexando https://novoimperio.org/
│   ├── favicon.svg             # Favicon vetorial leve oficial
│   └── assets/
│       ├── brand/              # Logotipos e brasões oficiais
│       ├── cinema/             # Fotografias editoriais de quadra e bastidores (com variantes responsivas -sm.webp)
│       └── crest/              # Brasão oficial da agremiação
│
├── src/                        # Código-fonte da Single Page Application
│   ├── main.tsx                # Ponto de montagem React 19 (ReactDOM.createRoot)
│   ├── App.tsx                 # Componente raiz, orquestrador de seções e modais
│   │
│   ├── components/
│   │   ├── flows/              # Modais e fluxos complexos de interação
│   │   │   ├── CostumeCheckoutModal.tsx   # Modal desacoplado do checkout de fantasias (com recuperação ?pedido=)
│   │   │   ├── CostumeLightbox.tsx        # Visualizador expandido de fotos das fantasias (Estúdio/Quadra)
│   │   │   ├── NewsReaderDrawer.tsx       # Gaveta lateral de leitura de artigos e comunicados
│   │   │   ├── QuadraRsvpModal.tsx        # Modal de confirmação de presença para ensaios (3 etapas)
│   │   │   ├── WithdrawalVoucher.tsx      # Comprovante de retirada com QR escaneável e protocolo anti-fraude
│   │   │   └── checkout/                  # Etapas modulares do checkout de fantasias
│   │   │       ├── CheckoutStepCart.tsx   # Etapa 1: Seleção de ala, tamanhos, quantidades e medidas
│   │   │       ├── CheckoutStepBuyer.tsx  # Etapa 2: Coleta de nome, CPF, WhatsApp e e-mail
│   │   │       ├── CheckoutStepPayment.tsx# Etapa 3: Seleção do método de pagamento e avisos
│   │   │       └── CheckoutStepCharge.tsx # Etapa 4: Apresentação do Pix, link Cartão ou comprovante de reserva em Dinheiro e polling
│   │   │
│   │   ├── layout/             # Estruturas persistentes de navegação
│   │   │   ├── SiteHeader.tsx  # Cabeçalho fixo com navegação, toggle sênior e atalho de alas
│   │   │   └── SiteFooter.tsx  # Rodapé com dados da agremiação, créditos e links institucionais
│   │   │
│   │   ├── sections/           # 7 seções verticais canônicas da página principal
│   │   │   ├── HeroSection.tsx            # Abertura impactante com ala13.jpeg, contagem regressiva e CTA
│   │   │   ├── Enredo2027Section.tsx      # Sinopse e galeria conceitual do Enredo 2027
│   │   │   ├── AlasShowcaseSection.tsx    # Vitrine com filtro, ordem numérica e cards sold-out
│   │   │   ├── FAQSection.tsx             # Perguntas frequentes em accordion (substitui OrquestraSection na página)
│   │   │   ├── HistoryTimelineSection.tsx # Linha do tempo editorial dos 70 anos de glórias (PavilionStar azul/cerulean)
│   │   │   ├── QuadraCommunitySection.tsx # Ensaios, comunidade, fotos e formulário inline de visitas
│   │   │   └── EditorialNewsSection.tsx   # Carousel de destaques (6 matérias, 3 por página)
│   │   │
│   │   └── ui/                 # Componentes visuais atômicos e utilitários
│   │       ├── ActionButton.tsx           # Botão padronizado com variantes semânticas e loading
│   │       ├── BackToTopFloat.tsx         # Botão flutuante 'Voltar ao topo' com estética glassware sem borda e tag reativa
│   │       ├── BrandCrest.tsx             # Renderizador do brasão oficial em SVG
│   │       ├── MotionPrimitives.tsx       # Provedores e utilitários de animação (FestiveMarquee)
│   │       ├── PavilionStar.tsx           # Estrela emblemática do pavilhão (sem rotação 360°, tokens azuis)
│   │       ├── PaymentMethodsIcons.tsx    # Ícones minimalistas acessíveis de Pix (simple-icons), Cartão de Crédito/Débito e Dinheiro (lucide-react)
│   │       ├── ProtocolQr.tsx             # Gerador de QR Code vetorial escaneável para protocolos
│   │       ├── SambaAudioPlayer.tsx       # Player interativo com síntese Web Audio API (140 BPM, faixa única)
│   │       ├── SectionShell.tsx           # Envelope padronizado para seções com espaçamentos
│   │       ├── ThemeToggle.tsx            # Alternador acessível de modo Claro/Escuro integrado ao ThemeProvider
│   │       └── WhatsAppFloat.tsx          # Botão flutuante acessível com painel anti-golpe
│   │
│   ├── data/                   # Estruturas de dados estáticas e de conteúdo
│   │   ├── alas.ts             # Dados visuais, fotos, descrições e detalhes das 12 alas
│   │   ├── faq.ts              # FAQ_ITEMS (10 perguntas: compra, pagamento, retirada, ensaios, contato)
│   │   ├── heritage.ts         # Letra do samba, compositores verificados e histórico oficial
│   │   ├── news.ts             # 6 matérias editoriais (3 originais + 3 de imprensa)
│   │   └── placeholders.ts     # Constantes provisórias monitoradas pelo guard de produção
│   │
│   ├── hooks/                  # Custom hooks para gerenciamento de estado e DOM
│   │   ├── useCostumeCheckout.ts # Máquina de estado do carrinho, validações e comunicação com API
│   │   ├── useDialogFocusTrap.ts # Acessibilidade e aprisionamento de foco para modais
│   │   └── useSeniorMode.ts      # Controle de persistência do modo sênior e alto contraste
│   │
│   ├── styles/                 # Folhas de estilo modulares
│   │   ├── tokens.css          # Design tokens (cores estritas, tipografia, grid e espaçamentos)
│   │   ├── senior.css          # Regras do modo sênior (escala 120%, alvos >= 56px, contraste)
│   │   ├── base.css            # Reset CSS e estilos fundamentais de tags HTML
│   │   ├── layout.css          # Estruturas de grid, container e alinhamentos globais
│   │   ├── controls.css        # Estilos de formulários, inputs, botões e controles (sem border-left slop)
│   │   ├── sections.css        # Estilos específicos das seções editoriais (sem .ficha-*)
│   │   ├── alas-social.css     # Estilos para vitrine de alas, pagamento, redes sociais e Instagram CTA
│   │   ├── back-to-top.css     # Estilização glassware e microinterações do botão flutuante de retorno ao topo
│   │   ├── samba-player.css    # Estilização visual do player de samba
│   │   └── history-stars.css   # Estilização de PavilionStar em azul real e cerúleo (sem rosa)
│   │
│   └── utils/                  # Utilitários de apoio
│       ├── celebrate.ts        # Disparo de confetes temáticos azul e rosa
│       ├── phones.ts           # Formatação e validação de telefones
│       ├── qrcode.ts           # Renderizador leve de QR Code vetorial SVG
│       └── referral.ts         # Captura de ?ref=, hash anônimo e despacho de telemetria
│
├── api/                        # Funções Serverless (Vercel Functions - Node.js ESM)
│   ├── checkout/
│   │   ├── create.ts           # POST: Criação autoritativa de pedido e cobrança no gateway
│   │   └── status.ts           # GET: Consulta segura de status do pedido via statusToken
│   ├── webhooks/
│   │   └── payment.ts          # POST: Recepção e validação de callbacks dos gateways
│   ├── analytics/
│   │   ├── event.ts            # POST: Ingestão de eventos públicos de funil com filtro anti-PII
│   │   ├── summary.ts          # GET: Painel administrativo de métricas e KPIs (protegido)
│   │   └── cron-snapshot.ts    # GET/POST: Fechamento diário de snapshot de KPIs (Vercel Cron)
│   │
│   └── _lib/                   # Módulos internos compartilhados da API
│       ├── catalog.ts          # Resolução autoritativa do carrinho, validação de CPF e hashes
│       ├── env.ts              # Leitor seguro de variáveis de ambiente com defaults
│       ├── http.ts             # Utilitários HTTP (CORS, noStore, safeEqual, clientIp)
│       ├── inventoryStore.ts   # Gestão durável de reservas e estoque com Upstash Redis e concorrência atômica
│       ├── kpiStore.ts         # Métricas de conversão, janelas de dados e snapshots
│       ├── orderStore.ts       # Persistência de pedidos, índices e idempotência
│       ├── rateLimit.ts        # Rate limiter atômico (Upstash Redis + fallback em memória)
│       ├── redis.ts            # Cliente HTTP leve para Upstash Redis (comandos e pipelines)
│       └── gateways/           # Adaptadores de pagamento
│           ├── index.ts        # Factory do gateway ativo (Asaas / InfinitePay)
│           ├── types.ts        # Tipos e interfaces padronizadas para provedores de cobrança
│           ├── asaas.ts        # Adaptador Asaas v3 (Pix dinâmico e Cartão de Crédito/Débito)
│           └── infinitepay.ts  # Adaptador InfinitePay (Checkout Integrado)
│
└── tests/                      # Suíte Vitest (16 arquivos; contagem final pendente do QA) + E2E Playwright
    ├── catalog.test.ts         # Testes do catálogo de preços, carrinho, CPF e referências
    ├── analytics-and-kpi.test.ts # Testes de eventos KPI, rate limiting e sanitização
    ├── checkout-and-webhooks.test.ts # Testes de criação, idempotência e webhooks
    ├── seniorMode.test.tsx     # Testes do modo sênior e contraste
    ├── dialogFocusTrap.test.tsx # Testes de aprisionamento de foco em modais
    ├── protocolQr.test.tsx     # Testes do gerador de QR vetorial com guard de input
    ├── costumeLightbox.test.tsx # Testes da galeria expandida de fotos
    ├── history-stars.test.tsx  # Testes da linha do tempo com PavilionStar e redução de movimento
    ├── quadraRsvp.test.tsx     # Testes do formulário inline da quadra e modal de RSVP com persistência e telemetria
    ├── checkoutModal.test.tsx  # Testes do fluxo modal de checkout
    ├── brandLogos.test.tsx     # Testes de integridade de logotipos e ativos da marca
    ├── marquee.test.tsx        # Testes da faixa festiva com animação contínua e pausa acessível
    ├── themeMode.test.tsx      # Testes de alternância de tema Claro/Escuro e ThemeProvider
    ├── alasAndInstagram.test.tsx # Testes de ícones de pagamento e CTA institucional do Instagram
    ├── heroAndNewsResponsive.test.tsx # Testes de imagens responsivas (srcSet e sizes) no Hero e Destaques
    └── e2e/                    # Testes ponta a ponta com Playwright (novo-imperio.e2e.ts, a11y-check.e2e.ts)
```

> [!NOTE]
> **Remoção de Código Órfão e Alinhamento à Baseline `a0d9ad5`:**
> O arquivo `AlaRegistrationModal.tsx` foi removido definitivamente do repositório, assim como os componentes não autorizados de ondas anteriores (`FichaTecnicaSection`, `SchoolSegmentsSection`, `SegmentSelector`, `ProtocolValidator`). A arquitetura física e renderizada mantém exatamente as 7 seções canônicas de `main` (`a0d9ad5`).

---

## 3. Arquitetura de Frontend

### 3.1 Tokens e Contrato Semântico de Cores (`tokens.css`)

O design do projeto adota uma estética editorial clássica com alto rigor visual:
- **Base Monocromática (85% a 90% da superfície):**
  - Fundo principal escuro: `--ni-obsidian: #121212`
  - Fundo elevado para cards e modais: `--ni-obsidian-elevated: #1A1A1C` e `--ni-obsidian-surface: #1E1E21`
  - Texto e superfícies claras: `--ni-alabaster: #F3F2F7` (94% de luminância)
  - Variações neutras obtidas puramente por opacidade (`rgba(243, 242, 247, 0.14)` e `0.74`), impedindo deriva cromática.
- **Contrato Semântico Rígido de Ação:**
  - **Família Azul (Confirmar / Avançar / Selecionar):**
    - `--ni-royal: #1769B2` (Azul Real Imperiano)
    - `--ni-cerulean: #3196CE` (Azul Cerúleo de Destaque)
    - Usado exclusivamente em botões de confirmação, avanço de etapa, finalização de compra e links primários.
  - **Rosa (Cancelar / Voltar / Destrutivo):**
    - `--ni-rose: #FF69B4` (Rosa Tradicional)
    - Reservado estritamente para cancelamento, fechar modal, voltar etapa ou descarte de rascunho. Garante clareza psicológica imediata ao usuário.
- **Tipografia:**
  - Display: `Archivo` (títulos imponentes, peso 700/900).
  - Body: `Plus Jakarta Sans` (leitura confortável, peso 400/500/600).
  - Mono: `JetBrains Mono` (protocolos, valores monetários e códigos Pix).
  - Escala: H1 de 72px (`--text-h1`), H2 de 48px (`--text-h2`), com números estatísticos travados em 64px (`--text-stat`), permanecendo estritamente subordinados ao H1.

### 3.2 Acessibilidade 60+ (Senior-Inclusive UX)

Projetada com base nas diretrizes WCAG 2.2 níveis AA e AAA e pesquisas de consumo da terceira idade no Brasil:
- **Hook `useSeniorMode` & Estilos `senior.css`:**
  - Ativa o atributo `html[data-senior="true"]`, persistido em `localStorage` (`ni_senior_mode`).
  - Eleva a escala básica de fonte para **120%** em todo o documento.
  - Zera durações de animações (`0.01ms !important`) para eliminar vertigem ou sobrecarga motora.
  - Força alvos de toque mínimos de **56px** em botões e campos interativos.
  - Opção secundária **`Fundo Claro de Alto Contraste`** (`html[data-seniorLight="true"]`) para leitura sob iluminação intensa.
- **WhatsApp Oficial Flutuante (`WhatsAppFloat.tsx`):**
  - Posicionado no canto inferior direito, com cor oficial `#0E7A40` (contraste 5.45:1 AA contra Alabaster).
  - Inclui painel anti-golpe exibindo o recebedor oficial e botão com 3 intenções rápidas (Tirar dúvidas sobre fantasias, Horários de ensaio na quadra, Falar com a diretoria), dispensando digitação manual.
- **Alternador de Tema e Exclusão Mútua (`ThemeToggle.tsx`, `useThemeMode`, `useSeniorMode`):**
  - Suporte completo a tema Claro (`data-theme="light"`) e tema Escuro (`data-theme="dark"`), respeitando `prefers-color-scheme` do sistema operacional com override manual persistido em `localStorage` (`ni_theme_mode`).
  - **Exclusão mútua estrita entre Modo Escuro e Alto Contraste Claro:** Quando o usuário ativa `Fundo Claro de Alto Contraste` (`html[data-senior-light="true"]`), a interface força `data-theme="light"`. No `index.html`, o script inline de inicialização verifica `localStorage.getItem('ni_senior_light') === 'true'` antes de aplicar qualquer classe escura, eliminando completamente qualquer flicker de tema escuro antes da hidratação do React.
  - Ao desligar o Modo Sênior, o estado de alto contraste claro é igualmente reinicializado para garantir consistência visual.

### 3.3 Seções da Página Principal (`App.tsx`)

A SPA organiza a narrativa da escola através dos seguintes blocos estruturados:
1. `SiteHeader`: Navegação fixa com indicador de contagem de dias, alternador de acessibilidade e links diretos.
2. `HeroSection`: Impacto visual com fotografia cinematográfica da Ala 13 - Olodum (`/assets/cinema/ala13.jpeg`), com as camadas de brilho/scrim e animações preservadas, contagem regressiva para 30/01/2027 e CTA principal para as fantasias.
3. `Enredo2027Section`: Apresentação cultural do enredo "O Império da Arte Desce o Morro", com sinopse assinada e galeria de referências artísticas.
4. `AlasShowcaseSection`: Catálogo comercial das 12 alas de 2027 (03, 04, 06, 07, 10, 12, 13, 14, 15, 16 e 18 a R$ 200,00, mais a ala especial Amigos do Império — 70 Anos a R$ 180,00 com galeria multi-imagem) com filtro "Apenas fantasias disponíveis", ordenação crescente/decrescente pelo número da ala, indicativo de lote e acionamento do checkout. Cards sem estoque exibem badge **ESGOTADO** e desabilitam o botão de compra; a Ala 16 - Funk e Rap é a primeira aplicação (estoque zero em todos os tamanhos).
5. `FAQSection`: Perguntas frequentes em accordion acessível, com dados em `src/data/faq.ts` (10 perguntas sobre a escola, compra, formas de pagamento, retirada, tamanhos, cancelamento, ensaios, quadra, voluntariado e contato), inspiradas em dúvidas do Instagram oficial `@novoimperio`. Substitui a antiga `OrquestraSection` na página; o componente `SambaAudioPlayer` segue disponível em `src/components/ui/`.
6. `HistoryTimelineSection`: Retrospectiva dos 70 anos de fundação (1956–2026/2027), marcos da comunidade de Caratoíra e títulos conquistados.
7. `QuadraCommunitySection`: Calendário de ensaios, endereço da quadra e agendamento de visita comunitária.
8. `EditorialNewsSection`: Carousel de notícias e destaques oficiais com 6 matérias (`EDITORIAL_HIGHLIGHTS`: 3 originais + título 2022, quadra Polha e Arrastão oficial), exibidas 3 por página com setas "Notícias anteriores" / "Próximas notícias" e abertura detalhada via `NewsReaderDrawer`.
9. `SiteFooter`: Dados institucionais da agremiação, créditos e aviso legal.

### 3.4 Checkout em 4 Etapas

O fluxo de aquisição de fantasias é gerenciado pelo hook `useCostumeCheckout` e estruturado em 4 componentes desacoplados:
- **Etapa 1 — Carrinho (`CheckoutStepCart.tsx`):**
  - Adição de fantasias das 12 alas do catálogo (11 alas a R$ 200,00 e Amigos do Império a R$ 180,00; máximo de 10 por pedido, conforme `MAX_COSTUMES_PER_ORDER`). A Ala 16 (Funk e Rap) tem `stockBySize` zerado e aparece como esgotada: o botão de compra é desabilitado e a API recusa a reserva (fail-closed).
  - Seleção individual de tamanho (`P`, `M`, `G`, `GG`, `EXG`) e guia de medidas por ala.
  - Nome do participante para cada fantasia para emissão correta do voucher.
- **Etapa 2 — Dados do Comprador (`CheckoutStepBuyer.tsx`):**
  - Coleta de Nome Completo, CPF (com validação estrita dos dígitos verificadores via algoritmo oficial), WhatsApp e E-mail de contato.
- **Etapa 3 — Forma de Pagamento (`CheckoutStepPayment.tsx`):**
  - Escolha entre **Pix** (aprovação instantânea), **Cartão de Crédito/Débito** (em até 3x) ou **Dinheiro (na retirada na quadra)** (reserva pelo site com nome e CPF para pagamento presencial na retirada).
  - Exibição de banner anti-golpe alertando que o recebedor oficial é a A.C.S.E.G.R.E.S. Novo Império.
- **Etapa 4 — Cobrança e Conclusão (`CheckoutStepCharge.tsx`):**
  - Exibição de QR Code Pix (código copia e cola com botão de cópia com um clique), link de cartão ou emissão imediata do comprovante de reserva para pagamento em **Dinheiro (na retirada)**.
  - Polling reativo consultando `/api/checkout/status` a cada 5 segundos (via cabeçalho `x-order-token`).
  - Assim que a API confirma o status `PAID`, dispara efeito comemorativo de confetes (`celebrate.ts`) e renderiza o `WithdrawalVoucher.tsx`.
- **Comprovante de Retirada (`WithdrawalVoucher.tsx`):**
  - Apresenta o protocolo oficial `NI2027-XXXXXX-XXXX`, dados das fantasias adquiridas, instruções de retirada na quadra (Caratoíra, Vitória-ES) e aviso sobre apresentação de documento original com foto.

### 3.5 SambaAudioPlayer (Síntese Web Audio API)

O tocador `src/components/ui/SambaAudioPlayer.tsx` não requer arquivos externos pesados de MP3 durante o período de produção:
- Implementa um motor procedural de áudio através da Web Audio API (`AudioContext`).
- Simula a cadência autêntica de samba a 140 BPM em compasso 2/4 (resolução de 16 semicolcheias por compasso):
  - **Surdo de marcação:** Osciladores senoidais com queda exponencial de frequência (118Hz -> 52Hz no boom aberto, 104Hz -> 64Hz no fechado).
  - **Caixas e repiques:** Buffers de ruído branco modulados com filtro passa-faixa nos tempos acentuados e fantasmas.
  - **Tamborim:** Disparos de alta frequência com ressonância metálica.
- Exibe o refrão visual "Ser Imperiano é minha religião!" e indica explicitamente tratar-se de uma prévia sintetizada provisória enquanto a gravação oficial de estúdio de Danilo Cezar não é embarcada.

### 3.6 Funil e Rastreamento de Indicações (`utils/referral.ts`)

- Detecta parâmetros na URL ao carregar a página: `?ref=` (código de indicação de diretores/alas) e `?ala=` (ala específica).
- Armazena os valores de forma segura em `sessionStorage` (`ni_referral_code` e `ni_session_id`).
- Dispara eventos de intenção e navegação para a rota `/api/analytics/event`:
  - `page_view`, `ala_detail_view`, `checkout_opened`, `step_2`, `step_3`, `quadra_lead_submitted`.
- Mantém o anonimato do visitante através de hash de identificação FNV-1a (`leadHash`), sem armazenar dados pessoais do comprador na telemetria.

---

## 4. Arquitetura Serverless e Dados (`api/`)

A camada de backend opera sob a infraestrutura serverless da Vercel (`Node.js ESM`), sem servidores persistentes ativos.

### 4.1 Contratos HTTP das 6 Rotas

#### 1. `POST /api/checkout/create`
- **Função:** Inicia uma compra, valida os dados e cria a cobrança no gateway ativo.
- **Proteções:** Rate limit de 15 requisições por IP a cada 5 minutos; suporte ao cabeçalho `Idempotency-Key` (evita duplicidade em múltiplos cliques).
- **Regra Autoritativa:** Nunca aceita o preço enviado pelo navegador. O backend invoca `resolveCheckoutCart(body)` que consulta os preços fixados em `shared/costumeCatalog.ts`.
- **Payload de Entrada (JSON):**
  ```json
  {
    "items": [
      { "alaId": "olodum", "size": "G", "quantity": 1, "participantName": "Nome" }
    ],
    "paymentMethod": "PIX",
    "installments": 1,
    "buyer": {
      "name": "Comprador",
      "cpf": "12345678909",
      "whatsapp": "27999990000",
      "email": "comprador@email.com"
    },
    "referralCode": "DIRETORIA"
  }
  ```
- **Resposta de Sucesso (200 OK):**
  ```json
  {
    "orderId": "ni_ord_1700000000_abc123",
    "protocol": "NI2027-ABC123-DEF4",
    "statusToken": "64_caracteres_hex...",
    "provider": "asaas",
    "method": "PIX",
    "amountBrl": 200,
    "status": "PENDING",
    "pixPayload": "00020126...",
    "pixQrCodeBase64": "iVBORw0KGgo... (base64 bruto prefixado no frontend pelo CheckoutStepCharge)",
    "expiresInMinutes": 30
  }
  ```

#### 2. `GET /api/checkout/status`
- **Função:** Consulta o estado de um pedido existente para atualização do checkout no frontend.
- **Autenticação:** Exige obrigatoriamente `orderId` (ou `paymentId`) e o token secreto via cabeçalho `x-order-token` ou `Authorization: Bearer <token>` (nunca na query string da URL, evitando vazamento em logs/Referer). O token é comparado com `safeEqual` contra o `statusToken` gerado na criação.
- **Resposta (200 OK):**
  ```json
  {
    "orderId": "ni_ord_1700000000_abc123",
    "protocol": "NI2027-ABC123-DEF4",
    "provider": "asaas",
    "status": "PAID",
    "paidAt": "2026-11-25T16:00:00.000Z",
    "amountBrl": 200,
    "updatedAt": "2026-11-25T16:00:05.000Z"
  }
  ```

#### 3. `POST /api/webhooks/payment`
- **Função:** Recebe notificações assíncronas dos gateways (Asaas ou InfinitePay) informando alteração no status de cobranças.
- **Autenticação:**
  - Asaas: Valida o cabeçalho `asaas-access-token` contra `ASAAS_WEBHOOK_TOKEN` configurado.
  - InfinitePay: Revalida a transação chamando o endpoint interno `payment_check` do gateway.
- **Efeito:** Atualiza o pedido no Redis de `PENDING` para `PAID`, `OVERDUE` ou `CANCELLED`. Ao confirmar pagamento, emite o evento KPI `paid` e grava a chave de desduplicação.

#### 4. `POST /api/analytics/event`
- **Função:** Ingestão de eventos públicos de funil enviados pelo frontend.
- **Proteções:** Rate limit de 60 requisições por IP a cada minuto; validação estrita contra a lista `CLIENT_ALLOWED_KPI_EVENTS`.
- **Filtro Anti-PII:** Bloqueia automaticamente chaves sensíveis como `cpf`, `email`, `whatsapp`, `name`, `token` em qualquer metadado submetido.

#### 5. `GET /api/analytics/summary`
- **Função:** Consulta administrativa consolidada das métricas de conversão e metas do projeto.
- **Autenticação:** Protegida obrigatoriamente por `ADMIN_API_KEY` (via cabeçalho `x-admin-key` ou `Authorization: Bearer <ADMIN_API_KEY>`). Se a variável não estiver definida, a rota responde 503 (*fail-closed*).
- **Parâmetros:** `?windowDays=7` (suporta de 1 a 90 dias).
- **Retorno:** Taxas reais vs metas (`KPI_TARGETS`), volume de receita, ticket médio e desempenho por código de indicação (`referralStats`).

#### 6. `GET|POST /api/analytics/cron-snapshot`
- **Função:** Executado diariamente às 06h00 UTC pelo Vercel Cron (`vercel.json`).
- **Autenticação:** Exige cabeçalho `Authorization: Bearer <CRON_SECRET>`. Responde 503 se a variável estiver ausente.
- **Efeito:** Lê a janela dos últimos 7 dias de eventos, calcula as métricas consolidadas e salva no Redis sob a chave `ni:kpi:snapshot:<YYYY-MM-DD>`.

---

### 4.2 Esquema de Chaves e TTLs no Upstash Redis

| Chave / Padrão | Tipo Redis | TTL | Finalidade |
|---|---|---|---|
| `ni:order:<orderId>` | String (JSON) | 180 dias | Registro completo do pedido (`OrderRecord`), itens, status e comprador |
| `ni:order_charge:<providerChargeId>` | String | 180 dias | Mapeamento reverso do ID da cobrança no gateway para o `orderId` interno |
| `ni:idem:<key>` | String (JSON) | 24 horas | Cache de resposta para requisições com chave de idempotência repetida |
| `ni:idem:lock:<key>` | String | 30 segundos | Lock atômico (`SET NX EX`) para evitar concorrência no checkout |
| `ni:kpi:events:<YYYY-MM-DD>` | List (JSON) | 90 dias | Fila diária de eventos (`RPUSH`) para processamento e consolidação de KPIs |
| `ni:kpi:paid_dedupe:<orderId>` | String | 180 dias | Flag atômica (`SET NX`) para evitar contagem dupla de pedidos pagos |
| `ni:kpi:snapshot:<YYYY-MM-DD>` | String (JSON) | 365 dias | Snapshot estático das métricas consolidado pelo cron diário |
| `ni:rl:<bucket>:<safeId>:<window>` | String (Int) | Janela + 5s | Contador de requisições (`INCR`) para controle de taxa (Rate Limit) |

#### Fallback Local para Desenvolvimento
Quando `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` não são fornecidos, o sistema ativa automaticamente:
- Estado em memória no processo Node (`globalThis.__niDurableOrderStore2027` e `globalThis.__niRateLimitStore2027`).
- Persistência serializada em arquivo local em `os.tmpdir()/novo-imperio-orders-2027.json`.
- **Trava de Produção:** Se o ambiente for `production`, a inicialização do checkout lança `DurableStorageUnavailableError` (503) para impedir vendas sem persistência durável, a menos que explicitamente autorizado por `ALLOW_EPHEMERAL_ORDER_STORE=true`.

---

### 4.3 Controles de Segurança Implementados

1. **Preços Fixados no Servidor:** Impossibilidade de injeção de valores alterados pelo cliente. O valor do pedido é sempre recalculado em `api/_lib/catalog.ts`.
2. **Tokens de Status Anti-Enumeração:** A consulta do pedido exige um `statusToken` de 256 bits criptograficamente seguro, validado com `safeEqual` (comparação em tempo constante contra ataques de timing).
3. **Idempotência no Checkout:** Uso de locks atômicos e cache de resposta para impedir que cliques duplos gerem cobranças duplicadas no cartão ou gerem múltiplos Pix no gateway.
4. **Proteção Anti-PII na Telemetria:** Sanitização rigorosa em `/api/analytics/event`, impedindo armazenamento acidental de dados pessoais em conformidade com a LGPD.
5. **Rate Limiting em Camadas:** Limites por IP em endpoints públicos para conter ataques de negação de serviço ou esgotamento de cotas de gateways.
6. **Autenticação Fail-Closed:** Rotas de administração e cron bloqueiam imediatamente o tráfego caso suas variáveis de segredo não estejam configuradas no ambiente.

---

### 4.4 Variáveis de Ambiente (`.env.example`)

| Variável | Obrigatória em Prod? | Descrição e Valores |
|---|---|---|
| `PAYMENT_PROVIDER` | Sim | Provedor ativo de pagamento: `asaas` (recomendado) ou `infinitepay`. |
| `ASAAS_ENV` | Sim (se Asaas) | Ambiente do gateway Asaas: `sandbox` (testes) ou `production` (vendas reais). |
| `ASAAS_API_KEY` | Sim (se Asaas) | Chave secreta de API gerada no painel do Asaas (conta com CNPJ `27.418.102/0001-88`). Passo a passo não-técnico em `docs/ASAAS-GUIA-NAO-TECNICO.md`. |
| `ASAAS_WEBHOOK_TOKEN` | Sim (se Asaas) | Token secreto de autenticação configurado no webhook do Asaas (32+ caracteres). |
| `INFINITEPAY_HANDLE` | Opcional | Tag/handle da conta da escola na InfinitePay (ex.: `novoimperio`). |
| `INFINITEPAY_WEBHOOK_TOKEN` | Opcional | Segredo para validação de callbacks da InfinitePay. |
| `PUBLIC_SITE_URL` | Sim | URL pública canônica (ex.: `https://novoimperio.org`) para redirecionamentos. |
| `UPSTASH_REDIS_REST_URL` | Sim | URL da instância Upstash Redis (REST) para persistência de pedidos e KPIs. |
| `UPSTASH_REDIS_REST_TOKEN` | Sim | Token de autenticação REST do Upstash Redis. |
| `CRON_SECRET` | Sim | Segredo Bearer exigido para acionar `/api/analytics/cron-snapshot`. |
| `ADMIN_API_KEY` | Sim | Chave de autorização para o painel de métricas `/api/analytics/summary`. |
| `ALLOW_PLACEHOLDERS` | Não | Se `true`, permite build de staging mesmo com dados provisórios. |
| `ALLOW_EPHEMERAL_ORDER_STORE`| Não | Se `true`, permite rodar em produção sem Upstash Redis (desaconselhado). |

---

### 4.5 Cabeçalhos HTTP de Segurança e Estratégia de Cache (`vercel.json`)

O arquivo `vercel.json` define políticas estritas de segurança de borda e otimização de cache estático:
- **Cabeçalhos de Segurança para todas as rotas (`/(.*)`):**
  - `X-Content-Type-Options: nosniff`: Impede ataques de sniffing de MIME type.
  - `Referrer-Policy: strict-origin-when-cross-origin`: Protege dados de referência em navegações externas.
  - `X-Frame-Options: DENY`: Previne ataques de clickjacking.
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`: Desativa APIs de hardware desnecessárias no navegador.
- **Cache Estático Imutável para `/assets/(.*)`:**
  - `Cache-Control: public, max-age=31536000, immutable`: Habilita cache de longo prazo de 1 ano para fontes, ícones, imagens WebP e bundles versionados, otimizando Core Web Vitals (LCP/CLS) e desonerando a borda.
- **SEO & Indexação (`robots.txt` e `sitemap.xml`):**
  - `public/robots.txt`: Permite indexação geral (`Allow: /`), protege endpoints serverless (`Disallow: /api/`) e aponta o sitemap canônico.
  - `public/sitemap.xml`: Define a URL canônica `https://novoimperio.org/` com prioridade máxima (1.0) e frequência semanal.

---

## 5. Scripts de Build, Typecheck, Testes e Bloqueio de Placeholders

O fluxo de integração e entrega do projeto conta com rotinas automatizadas no `package.json`:

### 5.1 Comandos Disponíveis

```bash
# Executa o servidor de desenvolvimento local Vite
npm run dev

# Executa verificação estática dupla do TypeScript (Frontend e API)
npm run typecheck

# Executa a suíte de testes automatizados com Vitest
npm test

# Executa o guard de validação rigorosa de placeholders de produção
npm run check:prod

# Diagnóstico somente leitura das credenciais, CNPJ, Pix e webhook Asaas v3
npm run check:asaas

# Pipeline completo de build de produção (guard + typecheck + vite build)
npm run build

# Visualiza o build de produção localmente
npm run preview
```

### 5.2 Validação de Typecheck Dupla

O comando `npm run typecheck` executa sequencialmente:
1. `tsc -p tsconfig.json`: Valida todo o código de interface React 19, DOM, hooks e estilos.
2. `tsc -p tsconfig.api.json`: Valida todo o ecossistema serverless Node.js em `api/`, garantindo tipagem de requisições, respostas, Upstash Redis e gateways.

### 5.3 Suíte de Testes Automatizados (Vitest)

A suíte cobre regras de negócio, acessibilidade e renderização. A contagem final da rodada FAQ/sold-out/carousel depende do QA (Bruno); em 2026-11-29 o `npm test` mostrava 16 arquivos e 2 falhas em `heroAndNewsResponsive.test.tsx` (contrato de `imageSm` esperava 3 destaques, mas `news.ts` agora tem 6):
- `tests/catalog.test.ts`: Resolução autoritativa de preços a partir de `shared/costumeCatalog.ts`, validação de CPF e integridade do catálogo.
- `tests/analytics-and-kpi.test.ts`: Eventos de telemetria permitidos, filtro anti-PII, rate limiter e agregações de funil.
- `tests/checkout-and-webhooks.test.ts`: Criação de cobranças, idempotência, isolamento de tokens, webhooks Asaas/InfinitePay e fallback local.
- `tests/seniorMode.test.tsx`: Modo Sênior 60+, escala de fonte 120%, alvos >= 56px, contraste e exclusão mútua com tema escuro.
- `tests/dialogFocusTrap.test.tsx`: Aprisionamento de foco acessível para modais e estabilidade de handlers.
- `tests/protocolQr.test.tsx`: Geração de QR Code vetorial e sanitização de entradas.
- `tests/costumeLightbox.test.tsx`: Visualizador expandido de fotos com visão estúdio e quadra.
- `tests/history-stars.test.tsx`: Linha do tempo de 70 anos com PavilionStar e redução de movimento.
- `tests/quadraRsvp.test.tsx`: Formulário inline da quadra e modal de RSVP em 3 etapas com persistência em `localStorage` (`ni_quadra_leads`) e disparo de telemetria.
- `tests/checkoutModal.test.tsx`: Fluxo completo de checkout de fantasias (etapas 1 a 4).
- `tests/brandLogos.test.tsx`: Integridade de logotipos, brasões oficiais e fidelidade visual.
- `tests/marquee.test.tsx`: Faixa festiva contínua com pause acessível e estrelas do pavilhão.
- `tests/themeMode.test.tsx`: Alternância de modo Claro/Escuro, integração com ThemeProvider e detecção de SO.
- `tests/alasAndInstagram.test.tsx`: Ícones minimalistas de pagamento (Pix, Cartão de Crédito/Débito, Dinheiro) e CTA de Instagram no cabeçalho editorial.
- `tests/heroAndNewsResponsive.test.tsx`: Imagens responsivas com `srcSet` e `sizes` no Hero e nos cards de Destaques.
- `tests/e2e/`: Testes ponta a ponta com Playwright (`novo-imperio.e2e.ts`, `a11y-check.e2e.ts`).

### 5.4 Bloqueio de Placeholders em Produção (`scripts/check-placeholders.mjs`)

O script `scripts/check-placeholders.mjs` é uma barreira de segurança ativa:
- **O que ele verifica:**
  1. Presença do número de WhatsApp fictício `(27) 99999-0000` ou `5527999990000` em `src/data/placeholders.ts`.
  2. Presença de e-mails terminados em `.example` em `src/data/placeholders.ts`.
  3. Preços marcados como provisórios (`isPlaceholderPrice: true`) em `shared/costumeCatalog.ts` (as 11 alas vigentes têm `priceBrl: 200` e `isPlaceholderPrice: false`, portanto não disparam este bloqueio).
  4. CNPJ genérico em `cnpjDisplay`, cotas provisórias (`isPlaceholderQuota: true`) e endereço incompleto da quadra - estes dependem da diretoria.
- **Comportamento:**
  - Em desenvolvimento ou staging: exibe um aviso amarelo no terminal e permite o prosseguimento.
  - Em modo estrito (`--strict` ou `VERCEL_ENV=production` sem `ALLOW_PLACEHOLDERS=true`): **aborta o processo com código de saída 1**, bloqueando imediatamente o build e o deploy na Vercel até que a diretoria forneça os dados reais.
