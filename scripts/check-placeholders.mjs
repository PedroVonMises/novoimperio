/**
 * Production launch guard: blocks deploying placeholder WhatsApp numbers,
 * .example emails, or unconfirmed placeholder costume prices to production.
 *
 * Run manually via `npm run check:prod`.
 * Automatically enforced during `npm run build` ONLY when `VERCEL_ENV=production`
 * (can be temporarily bypassed for staging dry-runs with `ALLOW_PLACEHOLDERS=true`).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const placeholdersSource = readFileSync(resolve(root, 'src/data/placeholders.ts'), 'utf8');
const catalogSource = readFileSync(resolve(root, 'shared/costumeCatalog.ts'), 'utf8');

const issues = [];

if (placeholdersSource.includes('5527999990000') || placeholdersSource.includes('(27) 99999-0000')) {
  issues.push('src/data/placeholders.ts ainda contém número de WhatsApp provisório (27) 99999-0000.');
}

if (placeholdersSource.includes('.example')) {
  issues.push('src/data/placeholders.ts ainda contém e-mails fictícios (.example).');
}

if (/isPlaceholderPrice:\s*true/.test(catalogSource)) {
  issues.push('shared/costumeCatalog.ts ainda tem preços marcados como provisórios (isPlaceholderPrice: true).');
}

const isStrictProd =
  process.argv.includes('--strict') ||
  (process.env.VERCEL_ENV === 'production' && process.env.ALLOW_PLACEHOLDERS !== 'true');

if (issues.length > 0) {
  const header = isStrictProd
    ? '[BLOQUEIO DE PRODUÇÃO] Dados provisórios encontrados:'
    : '[AVISO] Dados provisórios ainda presentes (substituir antes de abrir vendas):';
  console.error(header);
  for (const issue of issues) {
    console.error(`  - ${issue}`);
  }
  if (isStrictProd) {
    process.exit(1);
  }
} else {
  console.log('[check-placeholders] OK — nenhum dado provisório pendente.');
}
