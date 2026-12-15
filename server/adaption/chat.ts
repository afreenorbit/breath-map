/**
 * One OpenAI-style chat completion, for any server that speaks it: Adaption's hosted models
 * (POST {base}/chat/completions, docs: api/resources/chat/subresources/completions/methods/create),
 * or a local server running the AutoScientist-trained coach (Ollama, vLLM, llama.cpp).
 */
/** noThink: ask the server to skip the model's reasoning (Ollama: reasoning_effort "none"). Trained coaches answer directly. */
export interface ChatTarget { url: string; model: string; key?: string; noThink?: boolean }

export async function chatOnce(t: ChatTarget, prompt: string, opts: { maxTokens?: number; temperature?: number; json?: boolean } = {}) {
  const res = await fetchWithBackoff(`${t.url.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(t.key ? { Authorization: `Bearer ${t.key}` } : {}) },
    body: JSON.stringify({
      model: t.model,
      messages: [{ role: 'user', content: prompt }],
      temperature: opts.temperature ?? 0.3,
      max_tokens: opts.maxTokens ?? 1200,
      ...(opts.json === false ? {} : { response_format: { type: 'json_object' } }),
      ...(t.noThink ? { reasoning_effort: 'none' } : {}),
    }),
  });
  if (!res.ok) {
    const err = new Error(`${t.model} ${res.status}: ${(await res.text()).slice(0, 300)}`) as Error & { status: number };
    err.status = res.status;
    throw err;
  }
  const body = await res.json() as { choices?: { message?: { content?: string | null } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  return { text: body.choices?.[0]?.message?.content ?? '', inputTokens: body.usage?.prompt_tokens ?? 0, outputTokens: body.usage?.completion_tokens ?? 0 };
}

/**
 * fetch that waits and tries again when the server says it is busy (429 rate limit, 502/503).
 * Honors Retry-After; otherwise backs off 2 s, 4 s, 8 s… with jitter, up to `tries` attempts.
 */
export async function fetchWithBackoff(url: string, init: RequestInit, tries = Number(process.env.ADAPTION_RETRIES) || 6): Promise<Response> {
  const base = Number(process.env.ADAPTION_BACKOFF_MS) || 2000;
  for (let i = 1; ; i++) {
    const res = await fetch(url, init);
    if (![429, 502, 503].includes(res.status) || i >= tries) return res;
    const after = Number(res.headers.get('retry-after'));
    const wait = Number.isFinite(after) && after > 0 ? after * 1000 : base * 2 ** (i - 1) * (0.75 + Math.random() / 2);
    await res.body?.cancel().catch(() => undefined);
    await new Promise((r) => setTimeout(r, Math.min(wait, 60_000)));
  }
}
