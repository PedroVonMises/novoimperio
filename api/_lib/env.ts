/** Runtime-safe env reader compatible with Node, Vercel Functions, and Cloudflare Workers */
export function getEnv(key: string): string | undefined {
  const g = globalThis as { process?: { env?: Record<string, string | undefined> } };
  const value = g.process?.env?.[key];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/** True on a deployed production environment (Vercel production or NODE_ENV=production). */
export function isProduction(): boolean {
  const vercelEnv = getEnv('VERCEL_ENV');
  if (vercelEnv) return vercelEnv === 'production';
  return getEnv('NODE_ENV') === 'production';
}
