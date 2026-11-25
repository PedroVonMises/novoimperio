# A.C.S.E.G.R.E.S. Novo Império — Site Oficial & Loja de Fantasias

Site oficial da **A.C.S.E.G.R.E.S. Novo Império** (Caratoíra, Vitória–ES — fundada em 20 de dezembro de 1956, 7× campeã do Grupo Especial, *Orquestra Capixaba de Percussão*), celebrando os **70 anos da Família Imperiana** e o enredo do Carnaval de Vitória 2027: **"O Império da Arte Desce o Morro"** (carnavalesco **Cahê Rodrigues**).

## Destaques da Arquitetura
- **Identidade Editorial & Sistema Semântico:** Base 85–90% monocromática (`#121212` e `#F3F2F7`) com contrato semântico rígido (**Azul `#1769B2`/`#3196CE`** para confirmar/avançar; **Rosa `#FF69B4`** para cancelar/voltar/fechar) validado para contraste WCAG AA/AAA.
- **Acessibilidade 60+ (Senior-Inclusive UX):**
  - Controle persistente **`A+ Texto Maior`** no cabeçalho (escala `120%`, alvos de toque `>= 56px`, animações desativadas) + opção **`Fundo Claro de Alto Contraste`**.
  - Botão flutuante amplo do **WhatsApp Oficial (`#0E7A40`)** no canto inferior direito com painel anti-golpe de 3 intenções rápidas (sem precisar digitar).
- **Checkout de Fantasias 2027 (Asaas + InfinitePay):**
  - Fluxo convidado em 3 etapas (`CostumeCheckoutModal.tsx`) com seleção visual de tamanhos, guia simples, verificação oficial do recebedor/CNPJ, Pix Copia e Cola, Cartão e Boleto.
  - Camada serverless em `api/` com tabela autoritativa de preços no servidor (`api/_lib/catalog.ts`), adaptador primário **Asaas v3** (compatível com CNPJ `399-9` de associações culturais) e adaptador intercambiável **InfinitePay**.

## Como Rodar Localmente

```bash
npm install
npm run dev       # Servidor de desenvolvimento Vite
npm run build     # Verificação TypeScript + build de produção em dist/
npm run preview   # Visualização local do build de produção
```

## Configuração de Pagamentos (Produção)
1. Copie `.env.example` para as variáveis de ambiente do seu provedor de hospedagem (Vercel / Cloudflare) sem prefixo `VITE_`:
   - `PAYMENT_PROVIDER=asaas` (padrão recomendado para associações culturais; ou `infinitepay` após validação do CNPJ)
   - `ASAAS_ENV=sandbox` ou `production`
   - `ASAAS_API_KEY` e `ASAAS_WEBHOOK_TOKEN`
2. Atualize os dados provisórios de WhatsApp, horários de quadra e CNPJ oficial em `src/data/placeholders.ts`, e confirme os valores finais em `src/data/alas.ts` e `api/_lib/catalog.ts`.
