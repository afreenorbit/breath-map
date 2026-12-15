/**
 * The coach agent's model, behind one small interface so the same tool loop runs on
 * Groq (OpenAI-style chat completions) or Claude (Anthropic Messages API).
 */
import Anthropic from '@anthropic-ai/sdk';
import Groq from 'groq-sdk';
import { config } from '../config.js';
import { TOOL_DEFS } from './tools.js';
import { fetchWithBackoff } from '../adaption/chat.js';

export interface ToolCall { id: string; name: string; args: string }
export interface ToolResult { id: string; content: string; isError: boolean }

export interface CoachLlm {
  provider: 'groq' | 'anthropic' | 'adaption';
  model: string;
  /** One model turn. `last` is the final allowed round, where the model should call finish. */
  ask(last: boolean): Promise<{ calls: ToolCall[]; inputTokens: number; outputTokens: number }>;
  toolResults(results: ToolResult[]): void;
  /** A note from the app to the model (a nudge to use the tools or to finish). */
  note(text: string): void;
  /** On a model-not-found error, switch to a fallback model; true means retry the round. */
  fallback(err: unknown): string | undefined;
  /** The message of a rejected forced finish, if this error is one. */
  rejectedFinish(err: unknown): string | undefined;
}

export function coachLlm(system: string, firstMessage: string): CoachLlm | undefined {
  if (config.coachProvider === 'claude') return claudeLlm(system, firstMessage);
  if (config.coachProvider === 'groq') return groqLlm(system, firstMessage);
  if (config.coachProvider === 'adaption') return adaptionLlm(system, firstMessage);
  return undefined;
}

const GROQ_FALLBACK = 'llama-3.3-70b-versatile';
const FINISH_ONLY = TOOL_DEFS.filter((t) => t.function.name === 'finish');

function groqLlm(system: string, firstMessage: string): CoachLlm {
  const groq = new Groq({ apiKey: config.groqApiKey, baseURL: config.groqBaseUrl });
  const messages: Groq.Chat.Completions.ChatCompletionMessageParam[] = [
    { role: 'system', content: system },
    { role: 'user', content: firstMessage },
  ];
  const llm: CoachLlm = {
    provider: 'groq',
    model: config.groqModel,
    async ask(last) {
      const res = await groq.chat.completions.create({
        model: llm.model,
        messages,
        // On the last round offer only finish: forcing it while listing every tool lets the model
        // reach for another one, which Groq rejects with a 400.
        tools: last ? FINISH_ONLY : TOOL_DEFS,
        tool_choice: last ? { type: 'function', function: { name: 'finish' } } : 'auto',
        temperature: 0.4,
        max_completion_tokens: 1200,
      });
      const msg = res.choices[0]?.message;
      if (msg) messages.push({ role: 'assistant', content: msg.content ?? '', tool_calls: msg.tool_calls });
      return {
        calls: (msg?.tool_calls ?? []).map((c) => ({ id: c.id, name: c.function.name, args: c.function.arguments })),
        inputTokens: res.usage?.prompt_tokens ?? 0,
        outputTokens: res.usage?.completion_tokens ?? 0,
      };
    },
    toolResults(results) {
      for (const r of results) messages.push({ role: 'tool', tool_call_id: r.id, content: r.content });
    },
    note(text) { messages.push({ role: 'user', content: text }); },
    fallback(err) {
      if (llm.model === GROQ_FALLBACK || !isModelError(err)) return undefined;
      const from = llm.model;
      llm.model = GROQ_FALLBACK;
      return from;
    },
    rejectedFinish(err) {
      const s = (err as { status?: number })?.status;
      const m = err instanceof Error ? err.message : '';
      return s === 400 && /tool_use_failed|tool call validation failed/i.test(m) ? m.slice(0, 200) : undefined;
    },
  };
  return llm;
}

function isModelError(err: unknown) {
  const s = (err as { status?: number })?.status;
  const m = err instanceof Error ? err.message : '';
  return s === 404 || /model/i.test(m) && /(not found|does not exist|decommissioned|unavailable)/i.test(m);
}

const CLAUDE_TOOLS: Anthropic.Tool[] = TOOL_DEFS.map((t) => ({
  name: t.function.name,
  description: t.function.description,
  input_schema: t.function.parameters as Anthropic.Tool.InputSchema,
}));

function claudeLlm(system: string, firstMessage: string): CoachLlm {
  const client = new Anthropic({ apiKey: config.claudeApiKey });
  const messages: Anthropic.MessageParam[] = [{ role: 'user', content: firstMessage }];
  // Text for the next user turn, sent with the tool results.
  const pending: Anthropic.ContentBlockParam[] = [];
  const flush = () => {
    if (!pending.length) return;
    messages.push({ role: 'user', content: pending.splice(0) });
  };
  return {
    provider: 'anthropic',
    model: config.claudeModel,
    async ask() {
      flush();
      // Claude decides between tools itself (forced tool_choice is not available on current models);
      // the last-round note asks it to call finish. Low effort keeps each run cheap.
      const res = await client.messages.create({
        model: config.claudeModel,
        max_tokens: 16000,
        system,
        tools: CLAUDE_TOOLS,
        tool_choice: { type: 'auto' },
        output_config: { effort: 'low' },
        messages,
      });
      // Send the whole reply back next turn, thinking blocks included.
      messages.push({ role: 'assistant', content: res.content });
      return {
        calls: res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
          .map((b) => ({ id: b.id, name: b.name, args: JSON.stringify(b.input ?? {}) })),
        inputTokens: res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0),
        outputTokens: res.usage.output_tokens,
      };
    },
    toolResults(results) {
      for (const r of results) pending.push({ type: 'tool_result', tool_use_id: r.id, content: r.content, is_error: r.isError });
    },
    note(text) { pending.push({ type: 'text', text }); },
    fallback() { return undefined; },
    rejectedFinish() { return undefined; },
  };
}

interface ChatMsg { role: string; content: string | null; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[]; tool_call_id?: string }

/** Adaption's OpenAI-compatible chat completions (POST /chat/completions) with function tools. */
function adaptionLlm(system: string, firstMessage: string): CoachLlm {
  const messages: ChatMsg[] = [
    { role: 'system', content: system },
    { role: 'user', content: firstMessage },
  ];
  const llm: CoachLlm = {
    provider: 'adaption',
    model: config.adaptionModel,
    async ask(last) {
      const res = await fetchWithBackoff(`${config.adaptionBaseUrl}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.adaptionApiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: llm.model,
          messages,
          tools: last ? FINISH_ONLY : TOOL_DEFS,
          tool_choice: last ? { type: 'function', function: { name: 'finish' } } : 'auto',
          temperature: 0.4,
          max_completion_tokens: 1200,
        }),
      });
      if (!res.ok) {
        const err = new Error(`Adaption ${res.status}: ${(await res.text()).slice(0, 300)}`) as Error & { status: number };
        err.status = res.status;
        throw err;
      }
      const body = await res.json() as {
        choices?: { message?: ChatMsg }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const msg = body.choices?.[0]?.message;
      if (msg) messages.push({ role: 'assistant', content: msg.content ?? '', ...(msg.tool_calls?.length ? { tool_calls: msg.tool_calls } : {}) });
      return {
        calls: (msg?.tool_calls ?? []).map((c) => ({ id: c.id, name: c.function.name, args: c.function.arguments })),
        inputTokens: body.usage?.prompt_tokens ?? 0,
        outputTokens: body.usage?.completion_tokens ?? 0,
      };
    },
    toolResults(results) {
      for (const r of results) messages.push({ role: 'tool', tool_call_id: r.id, content: r.content });
    },
    note(text) { messages.push({ role: 'user', content: text }); },
    fallback() { return undefined; },
    rejectedFinish() { return undefined; },
  };
  return llm;
}
