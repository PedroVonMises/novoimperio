/** Runtime-safe env reader compatible with Node, Vercel Functions, and Cloudflare Workers */
export function getEnv(key: string): string | undefined {
  const g = globalThis as { process?: { env?: Record<string, string | undefined> } };
  return g.process?.env?.[key];
}
