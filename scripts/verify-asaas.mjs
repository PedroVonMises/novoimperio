/**
 * Read-only Asaas v3 integration healthcheck.
 * Reads `.env` locally (without overwriting existing process.env) and performs
 * strictly read-only GET calls against Asaas v3 to verify credentials, account approval,
 * CNPJ 27.418.102/0001-88, active Pix key, and webhook configuration.
 *
 * NEVER prints or logs ASAAS_API_KEY, ASAAS_WEBHOOK_TOKEN, Redis tokens, or PII.
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const EXPECTED_CNPJ = '27418102000188';
const REQUIRED_WEBHOOK_EVENTS = [
  'PAYMENT_RECEIVED',
  'PAYMENT_CONFIRMED',
  'PAYMENT_OVERDUE',
  'PAYMENT_DELETED',
  'PAYMENT_REFUNDED',
  'PAYMENT_PARTIALLY_REFUNDED',
  'PAYMENT_CHARGEBACK_REQUESTED',
  'PAYMENT_CHARGEBACK_DISPUTE',
  'PAYMENT_AWAITING_CHARGEBACK_REVERSAL',
];

function loadLocalDotEnv() {
  const envPath = resolve(process.cwd(), '.env');
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^([A-Za-z0-9_]+)\s*=\s*(.*)$/);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key] !== undefined && process.env[key] !== '') continue;
    const unquoted = rawValue.trim().replace(/^(['"])(.*)\1$/, '$2');
    process.env[key] = unquoted;
  }
}

async function fetchAsaasJson(baseUrl, apiKey, path) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'novo-imperio-oficial/1.0',
      access_token: apiKey,
    },
    signal: typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(15_000) : undefined,
  });

  if (!res.ok) {
    throw new Error(`${path} -> HTTP ${res.status}`);
  }
  return res.json();
}

function safeHostname(rawUrl) {
  try {
    return new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
}

async function main() {
  loadLocalDotEnv();

  const errors = [];
  const warnings = [];

  const provider = (process.env.PAYMENT_PROVIDER || '').trim().toLowerCase();
  if (provider !== 'asaas') {
    errors.push(`PAYMENT_PROVIDER="${provider || '(vazio)'}" — esperado "asaas".`);
  }

  const asaasEnv = (process.env.ASAAS_ENV || '').trim().toLowerCase();
  if (asaasEnv !== 'sandbox' && asaasEnv !== 'production') {
    errors.push(`ASAAS_ENV="${asaasEnv || '(vazio)'}" — deve ser "sandbox" ou "production".`);
  }

  const apiKey = (process.env.ASAAS_API_KEY || '').trim();
  if (!apiKey || apiKey.startsWith('replace_with_')) {
    errors.push('ASAAS_API_KEY ausente ou ainda com valor placeholder.');
  } else {
    if (asaasEnv === 'production' && apiKey.startsWith('$aact_hmlg')) {
      errors.push('ASAAS_API_KEY de sandbox ($aact_hmlg) incompatível com ASAAS_ENV=production.');
    }
    if (asaasEnv === 'sandbox' && apiKey.startsWith('$aact_prod')) {
      errors.push('ASAAS_API_KEY de produção ($aact_prod) incompatível com ASAAS_ENV=sandbox.');
    }
  }

  const webhookToken = (process.env.ASAAS_WEBHOOK_TOKEN || '').trim();
  if (!webhookToken || webhookToken.startsWith('replace_with_')) {
    errors.push('ASAAS_WEBHOOK_TOKEN ausente ou ainda com valor placeholder.');
  } else if (webhookToken.length < 32) {
    errors.push(`ASAAS_WEBHOOK_TOKEN muito curto (${webhookToken.length} chars; mínimo 32).`);
  }

  const redisUrl = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').trim();
  const redisToken = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();
  if (!redisUrl || !redisToken) {
    warnings.push(
      'UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN ausentes no .env local (ok em dev, porém OBRIGATÓRIOS na Vercel em produção; sem eles o checkout responde 503).',
    );
  }

  if (errors.length > 0) {
    console.error('[check:asaas] ERRO DE CONFIGURAÇÃO:');
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  const baseUrl =
    asaasEnv === 'production' ? 'https://api.asaas.com/v3' : 'https://sandbox.asaas.com/api/v3';

  console.log(`[check:asaas] Ambiente: ${asaasEnv} (${baseUrl})`);

  // 1. Account approval status
  let accountStatus;
  try {
    accountStatus = await fetchAsaasJson(baseUrl, apiKey, '/myAccount/status');
  } catch (err) {
    errors.push(`Falha ao consultar /myAccount/status: ${err.message}`);
  }

  if (accountStatus) {
    const general = String(accountStatus.general || '');
    console.log(
      `[check:asaas] Conta: general=${general}, commercial=${accountStatus.commercialInfo}, bank=${accountStatus.bankAccountInfo}, docs=${accountStatus.documentation}`,
    );
    if (general !== 'APPROVED') {
      errors.push(`Conta Asaas ainda não aprovada (general=${general}).`);
    }
  }

  // 2. Commercial info & CNPJ check
  try {
    const commercial = await fetchAsaasJson(baseUrl, apiKey, '/myAccount/commercialInfo');
    const cnpjDigits = String(commercial.cpfCnpj || '').replace(/\D/g, '');
    const cnpjMatch = cnpjDigits === EXPECTED_CNPJ;
    console.log(
      `[check:asaas] Titular: ${commercial.companyName || 'N/A'} | Tipo: ${commercial.companyType || 'N/A'} | Status: ${commercial.status || 'N/A'} | CNPJ confere: ${cnpjMatch}`,
    );
    if (!cnpjMatch) {
      errors.push('CNPJ da conta Asaas diverge do CNPJ oficial 27.418.102/0001-88.');
    }
  } catch (err) {
    errors.push(`Falha ao consultar /myAccount/commercialInfo: ${err.message}`);
  }

  // 3. Active Pix key check
  try {
    const pixData = await fetchAsaasJson(baseUrl, apiKey, '/pix/addressKeys');
    const keys = Array.isArray(pixData.data) ? pixData.data : [];
    const activeKeys = keys.filter((k) => k?.status === 'ACTIVE');
    console.log(
      `[check:asaas] Chaves Pix: ${activeKeys.length} ativa(s) de ${keys.length} cadastrada(s).`,
    );
    if (activeKeys.length === 0) {
      errors.push('Nenhuma chave Pix ACTIVE cadastrada na conta Asaas.');
    }
  } catch (err) {
    errors.push(`Falha ao consultar /pix/addressKeys: ${err.message}`);
  }

  // 4. Webhooks check (advisory warnings if misaligned)
  try {
    const webhooksData = await fetchAsaasJson(baseUrl, apiKey, '/webhooks');
    const hooks = Array.isArray(webhooksData.data) ? webhooksData.data : [];
    const enabledHooks = hooks.filter((w) => w?.enabled);
    if (enabledHooks.length === 0) {
      warnings.push('Nenhum webhook ativo encontrado no painel Asaas.');
    }
    const publicSiteHost = safeHostname(process.env.PUBLIC_SITE_URL || '');
    for (const hook of hooks) {
      const events = Array.isArray(hook.events) ? hook.events : [];
      const missingEvents = REQUIRED_WEBHOOK_EVENTS.filter((ev) => !events.includes(ev));
      const hasAuthToken = Boolean(hook.hasAuthToken ?? hook.authToken);
      const penalized = Number(hook.penalizedRequestsCount || 0);
      console.log(
        `[check:asaas] Webhook "${hook.name || hook.id}": url=${hook.url} | enabled=${Boolean(hook.enabled)} | interrupted=${Boolean(hook.interrupted)} | hasAuthToken=${hasAuthToken} | penalized=${penalized} | missingEvents=${missingEvents.length === 0 ? 'none' : missingEvents.join(',')}`,
      );
      if (hook.interrupted) {
        warnings.push(`Webhook "${hook.name || hook.id}" está interrompido (interrupted=true).`);
      }
      if (penalized > 0) {
        warnings.push(
          `Webhook "${hook.name || hook.id}" possui penalizedRequestsCount=${penalized} (verifique se a URL responde POST /api/webhooks/payment sem 404).`,
        );
      }
      if (!hasAuthToken) {
        warnings.push(`Webhook "${hook.name || hook.id}" sem authToken configurado no Asaas.`);
      }
      if (missingEvents.length > 0) {
        warnings.push(
          `Webhook "${hook.name || hook.id}" sem eventos obrigatórios: ${missingEvents.join(', ')}.`,
        );
      }
      const hookHost = safeHostname(hook.url || '');
      if (publicSiteHost && hookHost && hookHost !== publicSiteHost) {
        warnings.push(
          `Host do webhook (${hookHost}) difere de PUBLIC_SITE_URL (${publicSiteHost}).`,
        );
      }
    }
  } catch (err) {
    warnings.push(`Não foi possível consultar /webhooks: ${err.message}`);
  }

  if (warnings.length > 0) {
    console.warn('[check:asaas] AVISOS (não bloqueantes localmente):');
    for (const warn of warnings) console.warn(`  - ${warn}`);
  }

  if (errors.length > 0) {
    console.error('[check:asaas] FALHAS:');
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log('[check:asaas] OK — credenciais, conta aprovada, CNPJ e chave Pix verificados.');
}

main().catch((err) => {
  console.error('[check:asaas] Erro inesperado:', err instanceof Error ? err.message : err);
  process.exit(1);
});
