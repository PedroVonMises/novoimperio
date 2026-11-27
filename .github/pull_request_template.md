## Resumo das alterações

- Descreva o problema resolvido ou a entrega realizada nesta PR.
- Liste os módulos/fluxos afetados (frontend, API serverless, estilos, testes ou configuração).

## Evidências de QA local / CI

- [ ] `npm run typecheck` (frontend + API) passou sem erros
- [ ] `npm test` (Vitest) passou integralmente
- [ ] `npm run build` concluído sem erros
- [ ] `npx playwright test --reporter=list` (E2E Chromium) passou
- [ ] Validação visual/interativa nos modos `Light`, `Dark`, `Senior` e `Senior-Light` (`1440px`, `390px`, `320px`)

## Checklist de Placeholders & `vercel.json`

- [ ] `npm run check:prod` revisado (nenhum dado provisório novo introduzido; placeholders oficiais da diretoria não alterados/inventados)
- [ ] Nenhum segredo, arquivo `.env` ou pasta local (`concepts/`, `test-results/`) incluído no diff
- [ ] `vercel.json` (crons, headers de segurança e cache de assets) conferido
- [ ] Impacto no deploy de produção da Vercel documentado (ex.: bloqueio intencional de `check:prod` enquanto houver placeholders pendentes)

## Plano de Rollback

- Estratégia de merge: **Merge commit** (`git revert -m 1 <merge-sha>` para reverter integralmente na `main` sem reescrever histórico).
- Em caso de regressão em produção na Vercel, promover o deployment estável anterior pelo painel/MCP da Vercel.
