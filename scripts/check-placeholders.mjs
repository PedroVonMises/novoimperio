/**
 * Production launch guard: blocks deploying placeholder WhatsApp numbers,
 * .example emails, unconfirmed placeholder costume prices/quotas, generic
 * CNPJ display, incomplete quadra address, or a non-scannable voucher QR to
 * production.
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
const alasSource = readFileSync(resolve(root, 'src/data/alas.ts'), 'utf8');
const voucherSource = readFileSync(
  resolve(root, 'src/components/flows/WithdrawalVoucher.tsx'),
  'utf8',
);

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

/**
 * (NOVO) cnpjDisplay: não pode continuar genérico ("Recebimento oficial · Carnaval 2027"
 * sem CNPJ real). A liderança deve informar o CNPJ ativo e o nome exato do pagante.
 */
if (
  placeholdersSource.includes("cnpjDisplay: 'Recebimento oficial · Carnaval 2027'") ||
  !/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}\-?\d{2}/.test(
    (placeholdersSource.match(/cnpjDisplay:\s*'([^']*)'/)?.[1] ?? ''),
  )
) {
  issues.push(
    "src/data/placeholders.ts: cnpjDisplay ainda é genérico sem CNPJ real no formato XX.XXX.XXX/XXXX-XX (aguardar confirmação da diretoria).",
  );
}

/**
 * (NOVO) preços do catálogo: nenhuma fantasia pode ter preço zero ou ausente.
 * Preços só deixam de ser provisórios com confirmação da diretoria.
 */
const priceMatches = catalogSource.match(/priceBrl:\s*(\d+(?:\.\d+)?)/g);
if (!priceMatches || priceMatches.some((m) => Number(m.replace(/[^0-9.]/g, '')) <= 0)) {
  issues.push(
    'shared/costumeCatalog.ts: todas as fantasias precisam de priceBrl maior que zero (confirmar com a diretoria).',
  );
}

/**
 * (NOVO) isPlaceholderQuota: cotas de ala ainda marcadas como provisórias em src/data/alas.ts.
 */
if (/isPlaceholderQuota:\s*true/.test(alasSource)) {
  issues.push('src/data/alas.ts ainda tem cotas de ala marcadas como provisórias (isPlaceholderQuota: true).');
}

/**
 * (NOVO) endereço incompleto: quadraAddressDisplay precisa de rua, número e CEP reais.
 */
const addressMatch = placeholdersSource.match(/quadraAddressDisplay:\s*'([^']*)'/);
const quadraAddress = addressMatch ? addressMatch[1] : '';
const hasStreetNumber = /\d/.test(quadraAddress);
const hasCep = /\d{5}-?\d{3}/.test(quadraAddress);
if (!quadraAddress || !hasStreetNumber || !hasCep) {
  issues.push(
    'src/data/placeholders.ts: endereço da quadra incompleto (informe rua, número e CEP em quadraAddressDisplay).',
  );
}

/**
 * (NOVO) voucher: o QR do comprovante de retirada deve ser scannável (gerador real de QR
 * code do protocolo NI2027-....), não um padrão de hash aleatório.
 */
if (/VoucherQrSvg/.test(voucherSource) || /hash \^= seed.charCodeAt/.test(voucherSource)) {
  issues.push(
    'src/components/flows/WithdrawalVoucher.tsx: QR do comprovante não é scannável (substitua pelo gerador real de QR code do protocolo).',
  );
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
