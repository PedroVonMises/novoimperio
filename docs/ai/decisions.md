---
summary: Decisões vigentes com data, motivo e arquivos - fim do dinheiro, estoque no cancelamento, skeleton no HTML, imagens -v2 e testes por largura.
---

# Decisões

## 2026-12-23: links mágicos da Ala Amigos do Império pausados

- **Decisão:** `amigos-do-imperio` voltou para `isActive: false` em `shared/costumeCatalog.ts`, pausando todos os links mágicos criados em 15/12.
- **Motivo:** pedido para suspender novas compras da Ala Amigos do Império pelo site (nem Pix nem cartão de crédito).
- **Efeito:** `POST /api/checkout/magic-access` e `POST /api/checkout/create` respondem `403` mesmo com token válido; o frontend exibe aviso de pausa sem abrir checkout. Pedidos antigos continuam acessíveis pelo comprovante (`?pedido=`) e pelo painel.
- **Onde:** `shared/costumeCatalog.ts`, `api/checkout/magic-access.ts`, `api/checkout/create.ts`, `src/App.tsx`, `src/hooks/useCostumeCheckout.ts`.

## 2026-12-22: sem pagamento em dinheiro

- **Decisão:** o site aceita só Pix e cartão. Saíram o método `CASH`, o estado `RESERVED` e o provedor `quadra`.
- **Motivo:** pedido do Pedro para remover a opção de todo o código e de todas as telas, inclusive do painel.
- **Efeito nos dados:** pedidos antigos em dinheiro são ignorados na leitura, não apagados; expiram sozinhos no Redis. Antes de publicar, não pode haver pedido ativo em dinheiro no painel.
- **Onde:** `api/checkout/create.ts`, `api/_lib/orderStore.ts`. `tests/no-cash-payment.test.ts` reprova a volta do termo.
- **Não confundir:** retenção de estoque (`reservationId`) e o evento `RECEIVED_IN_CASH` do Asaas continuam.

## 2026-12-22: cancelar sempre devolve a fantasia

- **Decisão:** o painel tenta liberar a retenção e, se ela já estava confirmada, recompõe o estoque.
- **Motivo:** cancelar um pedido com retenção confirmada deixava a unidade fora do estoque.
- **Onde:** `api/admin/cancel-order.ts`, `tests/admin-cancel-order.test.ts`.

## 2026-12-22: pagamento depois dos 30 minutos

- **Decisão:** o pagamento tardio é aceito se houver unidade livre. Sem unidade, o pedido fica `PAID` com `stockIssue`, sem tirar a unidade de quem a está segurando.
- **Motivo:** a retenção dura 30 minutos e a cobrança do Asaas vence no dia seguinte; a última unidade podia ser vendida duas vezes. Encerrar toda cobrança aos 30 minutos perderia vendas que ainda podem ser atendidas.
- **Prevenção:** quando uma venda é paga e resta pouco estoque, até 5 cobranças vencidas que não podem mais ser atendidas são encerradas no Asaas (`cancelReason: SOLD_OUT`).
- **Onde:** `api/_lib/orderStock.ts`, `tests/late-payment.test.ts`.

## 2026-12-22: falha de leitura não vira lista vazia

- **Decisão:** erro do Redis ao listar pedidos ou estoque interrompe a resposta; lista cortada ou registro ilegível marca `dataComplete: false` e o painel avisa.
- **Motivo:** a queda do Redis aparecia como "nenhum pedido".
- **Onde:** `listOrderRecords` em `api/_lib/orderStore.ts`.

## 2026-12-22: operações do painel em uma rota só

- **Decisão:** retirada, histórico e as próximas ações ficam em `api/admin/operations.ts`, separadas por `action` e `view`.
- **Motivo:** o plano gratuito da Vercel aceita 12 funções por deploy, e esta é a 12ª. Rota nova exige juntar rotas ou mudar de plano.

## 2026-12-22: cancelar compra parcelada encerra o parcelamento

- **Decisão:** no cartão, `cancelAsaasCharge` consulta a cobrança e, se houver `installment`, chama `DELETE /installments/{id}`.
- **Motivo:** a documentação do Asaas (`docs.asaas.com/reference/excluir-cobranca`) avisa que remover uma cobrança não encerra o parcelamento.
- **Falta confirmar:** testado só com o Asaas simulado; conferir no sandbox.

## 2026-12-22: pedidos lidos só pelo índice

- **Decisão:** a listagem usa `ni:orders:index`. Na primeira leitura após a publicação, uma varredura inclui os pedidos antigos e grava `done` em `ni:orders:index:backfill`.
- **Motivo:** a varredura repetia até 25 consultas em sequência a cada abertura do painel e do estoque.
- **Se faltar pedido na lista:** apague `ni:orders:index:backfill`, e a próxima leitura varre de novo.

## 2026-12-22: chave compartilhada continua

- **Decisão:** o acesso segue com uma chave única e nome digitado; o histórico mostra "Nome informado".
- **Motivo:** contas individuais não foram pedidas. O nome não prova autoria. `ADMIN_ALLOWED_OPERATORS` limita os nomes aceitos.
- **Onde:** `api/_lib/auditLog.ts`, que guarda as últimas 1000 ações sem dados de compradores.

## 2026-12-22: testes executam o Lua real

- **Decisão:** `tests/helpers/fakeRedis.ts` simula a API do Upstash e roda os scripts `EVAL` com `fengari`.
- **Motivo:** o teste antigo reescrevia o Lua em JavaScript e não pegaria erro no script de produção.

## 2026-12-22: skeleton no HTML

- **Decisão:** o esqueleto da tela fica dentro de `#root` no HTML, com uma linha de texto visível; o React o substitui.
- **Motivo:** aparece antes do JavaScript. O texto é necessário porque blocos sem texto não contam para o FCP: a medida caiu de cerca de 2,5 s para 1,0 s no teste de celular lento.
- **Onde:** `src/styles/skeleton.css`, `src/components/ui/LoadingSkeleton.tsx`, `tests/e2e/loading.e2e.ts`, `scripts/perf-probe.mjs`.

## 2026-12-22: imagens com sufixo -v2

- **Decisão:** fotos viraram WebP com nomes novos (`-v2`, e `-v2-sm` para telas pequenas).
- **Motivo:** `/assets/` é servido com cache imutável de um ano. Sobrescrever um arquivo deixaria quem já visitou com a versão antiga. Na próxima troca, use `-v3`.
- **Onde:** `scripts/optimize-images.mjs`, `src/data/alas.ts`, `src/data/news.ts`.

## 2026-12-22: corte de tela medido por controle

- **Decisão:** o teste compara cada botão, link, campo e título com as bordas da tela, de 320 a 1440px, com e sem Modo Sênior.
- **Motivo:** a página usa `overflow-x: clip`, então `scrollWidth` não acusa conteúdo cortado.
- **Onde:** `tests/e2e/responsive.e2e.ts`.
