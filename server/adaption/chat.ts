/**
 * One OpenAI-style chat completion, for any server that speaks it: Adaption's hosted models
 * (POST {base}/chat/completions, docs: api/resources/chat/subresources/completions/methods/create),
 * or a local server running the AutoScientist-trained coach (Ollama, vLLM, llama.cpp).
 */
export interface ChatTarget { url: string; model: string; key?: string }

export async function chatOnce(t: ChatTarget, prompt: string, opts: { maxTokens?: number; temperature?: number; json?: boolean } = {}) {
  const res = await fetch(`${t.url.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(t.key ? { Authorization: `Bearer ${t.key}` } : {}) },
    body: JSON.stringify({
      model: t.model,
      messages: [{ role: 'user', content: prompt }],
      temperature: opts.temperature ?? 0.3,
      max_tokens: opts.maxTokens ?? 1200,
      ...(opts.json === false ? {} : { response_format: { type: 'json_object' } }),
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
