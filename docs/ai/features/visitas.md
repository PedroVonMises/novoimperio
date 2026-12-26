---
summary: Pedido de visita à Quadra pelo site, enviado ao WhatsApp da escola e listado por dia no calendário do painel.
---

# Visitas à Quadra

## Sub-features

- Formulário em `src/components/sections/QuadraCommunitySection.tsx`, aberto também pelo rodapé e pelas notícias.
- Regras em `shared/quadraVisit.ts`; gravação em `api/_lib/quadraVisits.ts`.
- Calendário em `src/admin/views/VisitsView.tsx` e lista do dia em `src/admin/components/VisitDayModal.tsx`.

## How to get to it (user POV)

1. No site, preencha o formulário da seção Quadra e toque em "Pedir visita pelo WhatsApp".
2. No painel, abra "Visitas", escolha o mês e toque em um dia com visitas.

## Driving it with Playwright

Exemplos em `tests/e2e/novo-imperio.e2e.ts` e `tests/e2e/admin-operations.e2e.ts`.

```ts
await page.getByRole('button', { name: 'Visitas', exact: true }).click();
await page.getByRole('button', { name: '30 de dezembro: 2 visitas' }).click();
```

## Gotchas

- Estar no painel não prova que a mensagem do WhatsApp foi enviada. Nunca escreva "agendada" na tela.
- Se o registro falhar, o site não avisa a pessoa: a mensagem do WhatsApp leva os mesmos dados.
- O mesmo WhatsApp no mesmo dia conta uma vez, com o último horário pedido.
- Os contatos saem do Redis 90 dias depois do fim do mês da visita.
- `/api/quadra-visit` só existe na Vercel, por rewrite. Em `npm run dev` ele não responde.
