# Referência do código-fonte

O que cada arquivo faz, no commit `8275c9e` (24/12/2026). O funcionamento em conjunto está em [ARCHITECTURE.md](ARCHITECTURE.md).

Para listar os arquivos e o tamanho atual de cada um:

```bash
git ls-files api lib shared src scripts tests | xargs wc -l
```

## Raiz

| Arquivo | O que faz |
|---|---|
| `index.html` | Entrada do site. Aplica o tema antes do React, mostra o esqueleto de carregamento e traz os dados estruturados para buscadores. |
| `admin/index.html` | Entrada do painel, sem indexação por buscadores. |
| `vite.config.ts` | Build com duas entradas e um pacote separado para as bibliotecas. |
| `vercel.json` | Rotina diária, atalho `/amigos-do-imperio`, cabeçalhos de segurança e cache. |
| `tsconfig.json`, `tsconfig.api.json` | TypeScript do navegador e da API. |
| `vitest.config.ts`, `playwright.config.ts` | Testes de unidade e de navegador. |
| `.github/workflows/ci.yml` | Verificações de cada PR e de cada commit na `main`. |
| `.env.example` | Variáveis de ambiente, com explicação. |

## `shared/`: regras usadas pelo site e pela API

| Arquivo | O que faz |
|---|---|
| `shared/costumeCatalog.ts` | Preços, tamanhos, cotas, cupons, limite por pedido e regras de ala ativa ou por link mágico. |
| `shared/orderFilters.ts` | Busca, filtro e ordenação de pedidos. |
| `shared/quadraVisit.ts` | Regras do pedido de visita, usadas no site e no servidor. |

## `lib/`

| Arquivo | O que faz |
|---|---|
| `lib/redis.ts` | Lê as credenciais (`UPSTASH_*` ou `KV_*`), cria o cliente do Upstash e os limitadores de requisição. |

## `api/`: rotas

| Arquivo | O que faz |
|---|---|
| `api/checkout/create.ts` | Valida a compra, segura o estoque, salva o pedido, cria a cobrança e devolve a resposta idempotente. |
| `api/checkout/status.ts` | Informa o status a quem tem o `statusToken` e consulta o provedor se o pedido não estiver encerrado. |
| `api/checkout/magic-access.ts` | Valida o link mágico da Ala Amigos do Império. |
| `api/catalog/stock.ts` | Quantidade disponível por ala e tamanho, sem dados internos. |
| `api/webhooks/payment.ts` | Autentica o aviso do provedor, confere a cobrança e atualiza pedido, estoque e funil. |
| `api/admin/auth.ts` | Verifica, abre e encerra a sessão do painel. |
| `api/admin/orders.ts` | Pedidos, totais e gráficos do painel. |
| `api/admin/cancel-order.ts` | Cancela pedido não pago, encerra a cobrança e devolve as unidades. Pode ser repetida. |
| `api/admin/operations.ts` | Leituras `history`, `stock` e `funnel`. Ações `deliver`, `undo_delivery`, `retry_stock`, `resolve_stock` e `adjust_stock`. |
| `api/analytics/event.ts` | Recebe eventos do funil e descarta dados pessoais. Também atende `/api/quadra-visit`. |
| `api/analytics/summary.ts` | Resumo de indicadores protegido por chave. Nenhuma tela o usa. |
| `api/analytics/cron-snapshot.ts` | Consolidação diária dos indicadores. |

## `api/_lib/`: módulos internos

| Arquivo | O que faz |
|---|---|
| `api/_lib/adminAuth.ts` | Chave de acesso, sessão assinada, bloqueio por falhas, revogação, cifra e máscara de CPF. |
| `api/_lib/adminGuard.ts` | `requireAdminSession`: método, limite, origem e sessão em uma chamada. Usado por `operations`. |
| `api/_lib/adminOrders.ts` | Converte pedidos para o painel e calcula totais, gráficos e vendas por dia. |
| `api/_lib/auditLog.ts` | Histórico das ações do painel. |
| `api/_lib/catalog.ts` | Resolve o carrinho com preço do servidor, valida CPF e gera protocolo, token e `orderId`. |
| `api/_lib/delivery.ts` | Marca e desmarca a retirada. |
| `api/_lib/env.ts` | Leitura de variáveis e detecção de produção. |
| `api/_lib/http.ts` | Tipos de requisição, cabeçalhos, cookies, comparação segura, origem e erros. |
| `api/_lib/inventoryStore.ts` | Estoque e retenções, com scripts Lua no Redis e versão em memória. |
| `api/_lib/paymentDispute.ts` | Contestação no cartão e estorno parcial: marca, remove e resolve no pedido. |
| `api/_lib/kpiStore.ts` | Eventos, consolidações e cálculo de indicadores. |
| `api/_lib/magicLink.ts` | Token do link mágico. |
| `api/_lib/orderStock.ts` | Baixa e devolução de estoque de um pedido, com registro de falhas. |
| `api/_lib/orderStore.ts` | Grava, lê, lista e altera pedidos. Guarda também a idempotência. |
| `api/_lib/quadraVisits.ts` | Grava e lista os pedidos de visita por mês. |
| `api/_lib/rateLimit.ts` | Limite de requisições por IP. |
| `api/_lib/redis.ts` | Comandos do Redis usados pela API. |
| `api/_lib/salesFunnel.ts` | Visitas por etapa da compra. |
| `api/_lib/stockOps.ts` | Lista e ajusta o estoque, repete ou encerra a baixa de um pedido. |
| `api/_lib/stockSnapshot.ts` | Cálculo único da quantidade disponível para loja e painel. |
| `api/_lib/gateways/index.ts` | Escolhe o provedor por `PAYMENT_PROVIDER`. |
| `api/_lib/gateways/types.ts` | Contrato dos provedores. |
| `api/_lib/gateways/asaas.ts` | Cliente, cobrança, Pix, cancelamento e status no Asaas. |
| `api/_lib/gateways/infinitepay.ts` | Link de pagamento e conferência na InfinitePay. |

## `src/`: site e loja

| Arquivo | O que faz |
|---|---|
| `src/main.tsx` | Monta o React e carrega os estilos do site. |
| `src/App.tsx` | Ordem das seções, abertura dos modais e parâmetros `?pedido=`, `?acesso=`, `?ala=` e `?ref=`. |
| `src/types/qrcode.d.ts` | Tipos da biblioteca `qrcode`. |

### Seções

| Arquivo | O que faz |
|---|---|
| `src/components/sections/HeroSection.tsx` | Abertura com foto, data do desfile e botão de compra. |
| `src/components/sections/Enredo2027Section.tsx` | Enredo, galeria e tocador do samba com letra. |
| `src/components/sections/AlasShowcaseSection.tsx` | Vitrine das alas com filtro, ordem e quantidade ao vivo. |
| `src/components/sections/FAQSection.tsx` | Perguntas frequentes. |
| `src/components/sections/HistoryTimelineSection.tsx` | Sete títulos e história da escola. |
| `src/components/sections/QuadraCommunitySection.tsx` | Quadra, fotos e formulário de visita. Abre o WhatsApp da escola e registra o pedido para o painel. |
| `src/components/sections/EditorialNewsSection.tsx` | Notícias, três por vez. |

### Fluxos

| Arquivo | O que faz |
|---|---|
| `src/components/flows/CostumeCheckoutModal.tsx` | Janela da compra e troca de etapas. |
| `src/components/flows/checkout/CheckoutStepCart.tsx` | Etapa 1: alas, tamanhos e participantes. |
| `src/components/flows/checkout/CheckoutStepBuyer.tsx` | Etapa 2: dados de quem compra. |
| `src/components/flows/checkout/CheckoutStepPayment.tsx` | Etapa 3: Pix ou cartão. |
| `src/components/flows/checkout/CheckoutStepCharge.tsx` | Etapa 4: QR, código Pix, link do cartão e espera do pagamento. |
| `src/components/flows/checkout/CheckoutCouponField.tsx` | Campo de cupom. |
| `src/components/flows/WithdrawalVoucher.tsx` | Comprovante de retirada com QR do protocolo, impressão e envio por WhatsApp. |
| `src/components/flows/CostumeLightbox.tsx` | Fotos ampliadas das fantasias. |
| `src/components/flows/NewsReaderDrawer.tsx` | Leitura de uma notícia. |

### Estrutura e componentes

| Arquivo | O que faz |
|---|---|
| `src/components/layout/SiteHeader.tsx` | Menu, tema e Modo Sênior. |
| `src/components/layout/SiteFooter.tsx` | Contatos, dados da escola, atalhos e pedidos salvos. |
| `src/components/ui/ActionButton.tsx` | Botão com as intenções de cor do contrato visual. |
| `src/components/ui/BackToTopFloat.tsx` | Botão de voltar ao topo. |
| `src/components/ui/BrandCrest.tsx` | Logotipo. |
| `src/components/ui/LoadingSkeleton.tsx` | Esqueleto de carregamento. |
| `src/components/ui/MotionPrimitives.tsx` | Animações de entrada, barra de rolagem e faixa festiva. |
| `src/components/ui/PavilionStar.tsx` | Estrela do pavilhão. |
| `src/components/ui/PaymentMethodsIcons.tsx` | Ícones de Pix e cartão. |
| `src/components/ui/ProtocolQr.tsx` | QR do protocolo. |
| `src/components/ui/ReveillonAssets.tsx` | Assets vetoriais da Promoção de Réveillon (brasão estelar, fogos geométricos no Hero e etiqueta 50% OFF). |
| `src/components/ui/ReveillonPromoBanner.tsx` | Faixa editorial da Promoção de Réveillon com contador até 31/12 23h59 e atalhos das 7 alas. |
| `src/components/ui/SectionShell.tsx` | Moldura das seções conforme o tema. |
| `src/components/ui/SavedOrders.tsx` | "Meu comprovante" e "Meu pedido" no rodapé, com remoção confirmada. |
| `src/components/ui/ThemeToggle.tsx` | Troca entre claro e escuro. |
| `src/components/ui/WhatsAppFloat.tsx` | Atendimento oficial com mensagens prontas e aviso contra golpe. |

### Hooks

| Arquivo | O que faz |
|---|---|
| `src/hooks/useCostumeCheckout.ts` | Todo o estado da compra: carrinho, dados, cupom, cobrança, espera e recuperação. |
| `src/hooks/useLiveCatalogStock.ts` | Quantidade ao vivo aplicada às alas. |
| `src/hooks/useReveillonPromo.ts` | Janela ativa, contagem regressiva e preço efetivo da Promoção de Réveillon. |
| `src/hooks/useDialogFocusTrap.ts` | Mantém o foco dentro da janela aberta e fecha com Esc. |
| `src/hooks/useSeniorMode.ts` | Modo Sênior e fundo claro de alto contraste. |
| `src/hooks/useThemeMode.tsx` | Tema claro ou escuro. |

### Dados e utilitários

| Arquivo | O que faz |
|---|---|
| `src/data/alas.ts` | Textos e imagens das alas. O preço vem de `shared/costumeCatalog.ts`. |
| `src/data/faq.ts` | Perguntas e respostas. |
| `src/data/heritage.ts` | Identidade da escola, enredo e títulos. |
| `src/data/news.ts` | Notícias. |
| `src/data/placeholders.ts` | Contatos e dados que dependem da diretoria, verificados por `check:prod`. |
| `src/data/samba-enredo.ts` | Letra do samba com o tempo de cada verso. |
| `src/utils/celebrate.ts` | Confetes, respeitando Modo Sênior e movimento reduzido. |
| `src/utils/phones.ts` | Formatação de telefone. |
| `src/utils/qrcode.ts` | Gera o QR em SVG. |
| `src/utils/referral.ts` | Indicação, eventos do funil e pedidos salvos no aparelho (até 07/02/2027). |

## `src/admin/`: painel

| Arquivo | O que faz |
|---|---|
| `src/admin/main.tsx` | Monta o painel e aplica o tema antes do React. |
| `src/admin/AdminApp.tsx` | Verifica a sessão e escolhe entre login e painel. |
| `src/admin/api.ts` | Chamadas à API e tratamento de erros. |
| `src/admin/types.ts` | Tipos das respostas. |
| `src/admin/attention.ts` | Separa os pedidos que pedem ação. |
| `src/admin/production.ts` | Lista de produção por ala e tamanho. |
| `src/admin/format.ts` | Rótulos, moeda e data. |
| `src/admin/csvExport.ts` | Exportação CSV com proteção contra fórmulas. |
| `src/admin/pdfReport.ts` | Relatório em PDF, carregado sob demanda. |
| `src/admin/hooks/useAdminReport.ts` | Busca os pedidos e os renova a cada 60 segundos. |
| `src/admin/hooks/useHashView.ts` | Tela aberta, lida do endereço (`/admin/#retirada`). |
| `src/admin/hooks/useOperationsView.ts` | Busca os dados de Estoque, Visitas, Funil e Histórico. |
| `src/admin/components/AdminDashboard.tsx` | Estrutura do painel, período, exportações e troca de telas. |
| `src/admin/components/AdminNav.tsx` | Menu das nove telas, com o endereço de cada uma e a contagem de "Precisa de atenção". |
| `src/admin/components/AdminLoginGate.tsx` | Login com nome e chave, com contagem do bloqueio. |
| `src/admin/components/AdminOrdersTable.tsx` | Lista de pedidos, 25 por página. |
| `src/admin/components/AdminOrderFilters.tsx` | Busca e filtros. |
| `src/admin/components/AdminOrderRow.tsx` | Um pedido, com detalhes e cancelamento. |
| `src/admin/components/AdminOrderAlerts.tsx` | Avisos gravados no pedido. |
| `src/admin/components/AdminMethodBadge.tsx` | Selo de Pix ou cartão. |
| `src/admin/components/AdminCancelledOrders.tsx` | Cancelados, com nova tentativa quando algo ficou pendente. |
| `src/admin/components/AdminSalesCharts.tsx` | Gráficos por pagamento, situação, ala e dia. |
| `src/admin/components/QrScanner.tsx` | Leitura do QR pela câmera. |
| `src/admin/components/VisitDayModal.tsx` | Lista das visitas de um dia, com WhatsApp. |
| `src/admin/views/AttentionView.tsx` | Precisa de atenção. |
| `src/admin/views/ProductionView.tsx` | Produção. |
| `src/admin/views/PickupView.tsx` | Retirada. |
| `src/admin/views/SummaryView.tsx` | Resumo: indicadores e gráficos do período. |
| `src/admin/views/StockView.tsx` | Estoque. |
| `src/admin/views/FunnelView.tsx` | Funil. |
| `src/admin/views/VisitsView.tsx` | Calendário de visitas à Quadra. |
| `src/admin/views/HistoryView.tsx` | Histórico. |

## `src/styles/`

| Arquivo | O que faz |
|---|---|
| `src/styles/tokens.css` | Cores, fontes, espaços e temas. |
| `src/styles/base.css` | Estilos básicos das tags. |
| `src/styles/layout.css` | Largura, faixas e grades. |
| `src/styles/controls.css` | Botões e formulários. |
| `src/styles/sections.css` | Seções do site e checkout. |
| `src/styles/senior.css` | Modo Sênior. |
| `src/styles/alas-social.css` | Vitrine, pagamento e Instagram. |
| `src/styles/samba-player.css` | Tocador do samba. |
| `src/styles/history-stars.css` | Estrelas da história. |
| `src/styles/marquee.css` | Faixa festiva. |
| `src/styles/back-to-top.css` | Botão de voltar ao topo. |
| `src/styles/skeleton.css` | Carregamento. |
| `src/styles/reveillon-promo.css` | Estilos da Promoção de Réveillon (claro, escuro e Modo Sênior). |
| `src/styles/admin.css` | Painel. |

## `scripts/`

| Arquivo | O que faz |
|---|---|
| `scripts/check-placeholders.mjs` | Procura dados provisórios. Bloqueia o build de produção. |
| `scripts/check-ai-docs.mjs` | Valida `docs/ai`. |
| `scripts/optimize-images.mjs` | Gera as versões WebP das fotos. |
| `scripts/perf-probe.mjs` | Mede a abertura do site em celular lento simulado. |
| `scripts/verify-asaas.mjs` | Confere a conta, o Pix e o webhook do Asaas sem alterar nada. |

## `tests/`

| Arquivo | O que cobre |
|---|---|
| `tests/catalog.test.ts` | Preços, carrinho e CPF |
| `tests/reveillonPromo.test.tsx` | Promoção de Réveillon (7 alas a R$ 100 até 31/12 23h59, cupons e vitrine) |
| `tests/checkout-and-webhooks.test.ts` | Criação, status e webhook |
| `tests/late-payment.test.ts` | Pagamento depois dos 30 minutos |
| `tests/catalog-stock-sync.test.ts` | Estoque igual na loja e no painel |
| `tests/redisAndRatelimit.test.ts` | Cliente do Redis e limites |
| `tests/no-cash-payment.test.ts` | Impede a volta do pagamento em dinheiro |
| `tests/analytics-and-kpi.test.ts` | Funil e indicadores |
| `tests/admin-security-and-orders.test.ts` | Sessão, cifra e relatório |
| `tests/admin-cancel-order.test.ts` | Cancelamento |
| `tests/admin-operations.test.ts` | Retirada e estoque de pedido pago |
| `tests/admin-stock-and-funnel.test.ts` | Ajuste de estoque, índice e funil |
| `tests/admin-worklists.test.ts` | Atenção e produção |
| `tests/admin-alerts.test.tsx` | Avisos do painel |
| `tests/admin-refresh.test.tsx` | Atualização automática |
| `tests/admin-ui-and-csv.test.tsx` | Telas, CSV e PDF |
| `tests/order-filters.test.ts` | Busca e ordenação |
| `tests/checkoutModal.test.tsx` | Etapas da compra |
| `tests/saved-orders.test.tsx` | Pedido salvo, comprovante reaberto e aviso de `?pedido=` |
| `tests/magicLinkFlow.test.tsx` | Link mágico pausado |
| `tests/costumeLightbox.test.tsx` | Fotos ampliadas |
| `tests/quadraVisitForm.test.tsx` | Formulário de visita e WhatsApp |
| `tests/quadra-visits.test.ts` | Registro e consulta das visitas |
| `tests/alasAndInstagram.test.tsx` | Vitrine e Instagram |
| `tests/heroAndNewsResponsive.test.tsx` | Imagens por largura |
| `tests/history-stars.test.tsx` | História |
| `tests/brandLogos.test.tsx` | Logotipos |
| `tests/marquee.test.tsx` | Faixa festiva |
| `tests/protocolQr.test.tsx` | QR do protocolo |
| `tests/whatsappFloat.test.tsx` | WhatsApp |
| `tests/dialogFocusTrap.test.tsx` | Foco nas janelas |
| `tests/seniorMode.test.tsx` | Modo Sênior |
| `tests/themeMode.test.tsx` | Tema |
| `tests/helpers/fakeRedis.ts` | Redis simulado que roda o Lua real |
| `tests/helpers/adminFixtures.ts` | Pedidos de exemplo |
| `tests/e2e/novo-imperio.e2e.ts` | Site e compra |
| `tests/e2e/comprovante.e2e.ts` | Comprovante reaberto em outra aba e cópia do Pix negada |
| `tests/e2e/a11y-check.e2e.ts` | Acessibilidade com axe |
| `tests/e2e/responsive.e2e.ts` | Corte de tela de 320 a 1440 px |
| `tests/e2e/loading.e2e.ts` | Carregamento |
| `tests/e2e/admin-panel.e2e.ts` | Painel |
| `tests/e2e/admin-operations.e2e.ts` | Retirada, estoque e demais telas |
| `tests/e2e/adminMock.ts` | API simulada do painel |
