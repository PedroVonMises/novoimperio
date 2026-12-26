# AGENTS.md — A.C.S.E.G.R.E.S. Novo Império

Instruções de sistema para agentes de código (Claude Code, Codex, Cursor, Copilot) que trabalham no site oficial da agremiação. Arquivo único, commands-first, progressivo. Fonte da verdade: README.md + docs/ARCHITECTURE.md. Antes de mexer em um fluxo, leia `docs/ai/README.md` (regras do domínio, decisões e como dirigir cada tela).

## Contexto do projeto

Site oficial da **A.C.S.E.G.R.E.S. Novo Império** (Caratoíra, Vitória–ES), 7× campeã do Grupo Especial, fundação 20/12/1956, 70 anos da Família Imperiana, enredo 2027: *"O Império da Arte Desce o Morro"* (carnavalesco Cahê Rodrigues, desfile 30/01/2027, 22h00, Sambão do Povo). SPA React 19 + Vite 6 + TypeScript 5.8 com camada serverless (Vercel Functions) para checkout, pagamentos e telemetria.

## Comandos (commands-first)

Executa sempre da raiz do projeto (`E:\Users\HP\novoimperio`):

| Comando | O que faz | Quando usar |
|---|---|---|
| `npm run dev` | Servidor Vite com hot reload | Desenvolvimento local |
| `npm run typecheck` | `tsc` no frontend + `tsc` na API serverless | Antes de qualquer commit/PR |
| `npm test` | Vitest (32 arquivos, 265 testes em 2026-12-26) | Após alterar src/ ou tests/ |
| `npx playwright test --workers=5` | E2E em 1440, 768 e 390px (exige `npm run build` antes) | Após alterar telas ou fluxos |
| `npm run perf` | Mede a home em celular lento (exige build) | Após alterar carregamento, imagens ou bundle |
| `npm run check:ai-docs` | Valida `docs/ai` (caminhos, seções, índice) | Após alterar `docs/ai` ou mover arquivos |
| `npm run check:prod` | `scripts/check-placeholders.mjs --strict` | Antes de build/deploy; bloqueia placeholders |
| `npm run build` | check-placeholders + typecheck + vite build | Pipeline de produção |
| `npm run preview` | Visualiza dist/ localmente | Após build |

## Stack e convenções

- **React 19** (funcionais + hooks), **TypeScript strict**, **Vite 6** (ESM).
- Animações: **Motion** (`^14.14.0`), `@formkit/auto-animate`, `canvas-confetti`.
- Ícones: **lucide-react** (substitua `<Star />` por `PavilionStar.tsx` próprio em `src/components/ui/`).
- Testes: **Vitest** + `@testing-library/react` + `@testing-library/jest-dom`, pasta `tests/`.
- Estilos: CSS modular em `src/styles/` (`tokens.css`, `base.css`, `layout.css`, `controls.css`, `sections.css`, `senior.css`, `samba-player.css`, `history-stars.css`, `alas-social.css`, `marquee.css`, `back-to-top.css`, `skeleton.css`, `christmas-promo.css`, `admin.css`).
- Dados: `src/data/` (alas, faq, heritage, news, placeholders) + `shared/costumeCatalog.ts` (fonte única de preços/cotas, puro, sem DOM). Catálogo vigente: 12 alas. As 11 numeradas (03, 04, 06, 07, 10, 12, 13, 14, 15, 16, 18) custam `priceBrl: 200`; `amigos-do-imperio` custa `180` e está com a venda pausada (`isActive: false`) desde 2026-12-23. Imagens em `/assets/cinema/*-v2.webp`, geradas por `scripts/optimize-images.mjs`: `/assets/` tem cache imutável de um ano, então troca de imagem exige nome novo. Ala 16 e o título `Funk e Rap`, com `stockBySize` zerado (sold-out, badge `ESGOTADO` e botão de compra desabilitado). `faq.ts` traz 10 perguntas frequentes; `news.ts` tem 6 destaques paginados em 3 por vez.
- Hooks: `src/hooks/` (`useChristmasPromo`, `useCostumeCheckout`, `useDialogFocusTrap`, `useLiveCatalogStock`, `useSeniorMode`, `useThemeMode`).
- API: `api/` (12 rotas, limite do plano gratuito Vercel Functions: checkout/create, checkout/status, checkout/magic-access, catalog/stock, webhooks/payment, admin/auth, admin/orders, admin/cancel-order, admin/operations, analytics/event, analytics/summary, analytics/cron-snapshot) + `api/_lib/`.
- Pagamento: somente `PIX` e `CREDIT_CARD`. A reserva em dinheiro foi removida; `tests/no-cash-payment.test.ts` impede a volta.

## Estrutura de pastas (padrão do projeto)

```
src/
  main.tsx          # ponto de montagem React 19
  App.tsx           # raiz, orquestra seções e modais
  components/
    flows/          # modais e fluxos (checkout 4 etapas, lightbox, RSVP, etc.)
    layout/         # SiteHeader, SiteFooter
    sections/       # 7 seções: Hero, Enredo2027, AlasShowcase, FAQ, HistoryTimeline, QuadraCommunity, EditorialNews
    ui/             # componentes pequenos (lista em docs/CODIGO-FONTE.md)
  data/             # alas, faq, heritage, news, placeholders
  hooks/            # useChristmasPromo, useCostumeCheckout, useDialogFocusTrap, useLiveCatalogStock, useSeniorMode, useThemeMode
  styles/           # 14 arquivos CSS
  admin/            # painel da diretoria: AdminApp, api, components, hooks, views
  utils/            # celebrate, phones, qrcode, referral
api/                # 12 serverless routes (limite do plano gratuito) + _lib (catalog, env, http, kpiStore, orderStore, rateLimit, redis, gateways)
shared/             # costumeCatalog.ts (preços/cotas autoritativos), orderFilters.ts (busca e ordenação de pedidos)
tests/              # Vitest (32 arquivos) + tests/e2e/ (Playwright, 7 specs e adminMock)
docs/               # ARCHITECTURE.md, CODIGO-FONTE.md, ASAAS-GUIA-NAO-TECNICO.md, ai/ (base de conhecimento para agentes)
scripts/            # check-placeholders, check-ai-docs, optimize-images, perf-probe, verify-asaas
```

## Regras de código

- **TypeScript strict**: sem `any`, tipos explícitos em interfaces e retornos de função.
- **Componentes React funcionais** com PascalCase; arquivo por componente; `src/components/ui/` para atômicos.
- **Acessibilidade**: `aria-label`, `aria-pressed`, `aria-expanded`, `aria-hidden="true"` em ícones decorativos; respeite `useReducedMotion()` (animações zeradas no Modo Sênior e `prefers-reduced-motion`).
- **Contraste semântico**: azul `#1769B2`/`#3196CE` para confirmar/avançar; rosa `#FF69B4` estritamente para cancelar/voltar/fechar; base monocromática `#121212` / `#F3F2F7`.
- **Modo Sênior (`useSeniorMode`)**: escala 120%, alvos de toque >= 56px, animações zeradas, fundo claro de alto contraste.
- **Não commite** `.env` (use `.env.example`); não push sem revisão do Pedro (merge na `main` é exclusivo humano). Chaves Asaas (`ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`) ficam só na Vercel; guia para obtê-las em `docs/ASAAS-GUIA-NAO-TECNICO.md`.

## Guard de produção (`check:prod`)

Bloqueia deploy se encontrar:
- WhatsApp provisório `(27) 99999-0000` em `src/data/placeholders.ts`
- E-mails `.example` em `src/data/placeholders.ts`
- Alas com `isPlaceholderPrice: true` em `shared/costumeCatalog.ts`

Nunca invente preços, contatos ou datas. Dados provisórios ficam em `placeholders.ts` com `data-assumed="true"`; aguarde confirmação da diretoria.

## Anti-patternes a evitar

- Arquivo muito longo; instruções vagas sem caminho de arquivo.
- Não commitar o AGENTS.md; não manter atualizado com o código real.
- Editar `sections.css`, `samba-player.css`, `controls.css` ou `senior.css` em paralelo com outra worktree (conflito garantido — use worktrees isoladas por branch `feat/*`).
- **Ciclo de vida de worktrees**: worktree só existe durante a task; após integrar o trabalho, remova-a imediatamente (`git worktree remove` + `git worktree prune`).

## Progressive disclosure

Este arquivo cobre o essencial para começar. Detalhes completos estão em `README.md` (visão geral, variáveis de ambiente, como rodar), `docs/ARCHITECTURE.md` (funcionamento, rotas, chaves do Redis, fluxo de pagamento), `docs/CODIGO-FONTE.md` (o que cada arquivo faz; atualize ao criar ou remover arquivo) e `docs/ASAAS-GUIA-NAO-TECNICO.md` (passo a passo para a diretoria obter as chaves do gateway). Consulte-os conforme necessário.

## Memoria, skills e ecossistema OpenBot

- **Segundo cerebro**: `C:\Users\HP\second-brain` (Obsidian, AI-first, wikilinks, frontmatter, pastas Daily/Projects/Knowledge/Dev Logs/Decisions/Boards/OKRs/People/). Notas AI-first registram decisoes, dev logs e diario de operacoes do projeto.
- **Skills locais**: 2 skills instaladas e registradas (QA Pipeline Novo Imperio com Vitest + typecheck + check:prod; Sincronizar logs do Novo Imperio para o second-brain, formato AI-first). `computer_use` built-in mantido para automacao de browser/desktop.
- **Plugins MCP**: OpenBot integra com servidores MCP; `computer_use` built-in para automacao de browser/desktop. OpenBot Marketplace (tabs Agents, Plugins, Skills) existe, mas catalogo de skills locais ainda nao esta populado para o time.
- **Comparacao com concorrentes**: veja `C:\Users\HP\OpenBot\Shared\comparacao-setup-agentes-concorrentes.md` (Ana, 2026-11-25) para analise contra Cursor, Claude Code, Copilot, Codex, Windsurf/Devin, Replit e sistemas de memoria (mem0, LangMem, Graphiti, Zep, Letta).
- **Gaps identificados**: skills locais em Rubens/Junior Dev/QA resolvidas (2 skills instaladas); memoria duravel aproveitada via segundo cerebro Obsidian AI-first (`C:\Users\HP\second-brain`); marketplace de skills populado com as 2 skills propias do time. Mateus manter AGENTS.md atualizado e estruturar notas AI-first no segundo cerebro.

## Registro no second-brain

Dev Log `2026-11-25 - Novo Imperio AGENTS.md instrucao sistema` e Dev Log `2026-11-25 - Novo Imperio frontend anti-slop and roadmap plan` (pasta `Dev Logs/` do vault `C:\Users\HP\second-brain`).
