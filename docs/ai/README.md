---
summary: Índice da base de conhecimento para agentes. Leia primeiro; aponta para domínio, decisões e um arquivo por fluxo.
---

# Base de conhecimento para agentes

O texto completo de cada fato vive aqui, junto do código. As memórias (ai-memory, claude-mem, second-brain) guardam só o resumo e o caminho do arquivo. Se uma memória contradisser estes arquivos, valem estes; se estes contradisserem o código, vale o código, e a nota precisa ser corrigida.

## Ordem de leitura

1. `domain.md`: vocabulário e regras (ala, pedido, estoque, cupom, link mágico, estados).
2. `decisions.md`: o que foi decidido, por quê e onde está no código.
3. O arquivo do fluxo que você vai alterar.

## Fluxos

| Arquivo | Quando ler |
|---|---|
| `features/comprar-fantasia.md` | Checkout, Pix, cartão, cupom, comprovante |
| `features/link-amigos.md` | Venda da Ala Amigos do Império por link exclusivo |
| `features/painel-pedidos.md` | `/admin/`: pedidos, cancelamento, PDF e CSV |
| `features/retirada.md` | Entrega das fantasias, leitura do QR e histórico de ações |
| `features/atencao-e-producao.md` | Fila de pedidos que pedem ação e lista de produção por ala e tamanho |
| `features/visitas.md` | Visita à Quadra: formulário, WhatsApp e calendário do painel |
| `features/funil.md` | Funil de vendas: visitas em cada etapa da compra |
| `features/estoque-ao-vivo.md` | Quantidade disponível, esgotado, retenção de unidades |
| `features/modo-senior.md` | Leitura ampliada, contraste e largura de tela |

## Manutenção

- Mudou uma regra, um seletor ou um fluxo: atualize a nota no mesmo PR.
- `npm run check:ai-docs` (também no CI) reprova caminho inexistente, seção fora do padrão e nota fora do índice. Ele não confere se o texto está certo.
- Nunca registre chaves, tokens, CPFs ou dados de compradores.
