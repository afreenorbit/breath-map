/**
 * Rough cost of a coach run from list prices (US$ per million tokens).
 * gpt-oss-120b: Groq's model page, read 13 Dec 2026 ($0.33 in, $0.71 out).
 * Claude: Anthropic's list prices, read 14 Dec 2026.
 * Other models: set GROQ_PRICE_IN and GROQ_PRICE_OUT, or the cost shows as unknown.
 */
const KNOWN: Record<string, { in: number; out: number }> = {
  'openai/gpt-oss-120b': { in: 0.33, out: 0.71 },
  'claude-opus-5-5': { in: 4, out: 20 },
  'claude-sonnet-5-5': { in: 2, out: 10 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5 },
  // Adaption hosted models: credits per million tokens (docs, Models page, read 15 Dec 2026).
  'deepseek-v4-flash': { in: 0.045, out: 0.14 },
  // Renamed on the platform; priced like v4-flash until the Models page says otherwise (checked against the balance).
  'deepseek-v4.1-flash-1017': { in: 0.045, out: 0.14 },
  'glm-5.3-flash': { in: 0.15, out: 0.5 },
};

export function priceFor(model: string, env: NodeJS.ProcessEnv = process.env): { in: number; out: number } | null {
  const pin = Number(env.GROQ_PRICE_IN), pout = Number(env.GROQ_PRICE_OUT);
  if (env.GROQ_PRICE_IN && env.GROQ_PRICE_OUT && Number.isFinite(pin) && Number.isFinite(pout)) return { in: pin, out: pout };
  return KNOWN[model] ?? null;
}

/**
 * inputTokens is every input token the model read. Of those, `cache.read` came from the prompt cache
 * (billed at 10% of the input price) and `cache.write` were written to it (125%), as Anthropic bills them.
 */
export function estimateCost(model: string, inputTokens: number, outputTokens: number, env?: NodeJS.ProcessEnv, cache: { read?: number; write?: number } = {}): number | null {
  const p = priceFor(model, env);
  if (!p) return null;
  const read = cache.read ?? 0, write = cache.write ?? 0;
  const fresh = Math.max(0, inputTokens - read - write);
  return Math.round(((fresh * p.in + read * p.in * 0.1 + write * p.in * 1.25 + outputTokens * p.out) / 1e6) * 1e6) / 1e6;
}
