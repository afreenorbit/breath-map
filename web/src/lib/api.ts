import type { Health, RawSession, ChatTurn, AgentRun, CoachFeedback } from '../../../shared/types';

async function j<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`;
    try { msg = (await res.json()).error ?? msg; } catch { /* not json */ }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export interface SessionSummary {
  id: string; title: string; createdAt: string; source: string; simulated: boolean;
  durationSec: number; ranOut: number | null; breaths: number | null; supportScore: number | null;
  hasBreathing: boolean; bellyShare: number | null; meanPhraseSec: number | null; longestPhraseSec: number | null; catchBreaths: number | null;
}

export interface RunRow { sessionId: string; title: string; createdAt: string; simulated: boolean; traceId?: string; traceUrl?: string; run: AgentRun }
export interface RunSummary {
  runs: number; medianLatencyMs: number | null; p95LatencyMs: number | null; meanTokens: number | null; totalCostUsd: number | null;
  toolCalls: number; toolErrorRate: number | null; fallbacks: number; failed: number;
  byTool: { name: string; calls: number; errors: number; meanMs: number }[];
}
export interface AgentRunsData { summary: RunSummary; rows: RunRow[] }

export type { TrainingStatus } from '../../../shared/types';
import type { TrainingStatus } from '../../../shared/types';

export type { CoachQaResult } from '../../../shared/types';
import type { CoachQaResult } from '../../../shared/types';

export const api = {
  coachQa: (lang: string, q: string) => fetch(`/api/coach-qa?lang=${encodeURIComponent(lang)}&q=${encodeURIComponent(q)}`).then((r) => j<CoachQaResult>(r)),
  adaption: () => fetch('/api/adaption').then((r) => j<TrainingStatus>(r)),
  agentRuns: () => fetch('/api/agent-runs').then((r) => j<AgentRunsData>(r)),
  health: () => fetch('/api/health').then((r) => j<Health>(r)),
  list: () => fetch('/api/sessions').then((r) => j<SessionSummary[]>(r)),
  get: (id: string) => fetch(`/api/sessions/${id}`).then((r) => j<RawSession>(r)),
  create: (title: string, lyrics: string) =>
    fetch('/api/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title, lyrics }) }).then((r) => j<RawSession>(r)),
  uploadAudio: (id: string, blob: Blob) =>
    fetch(`/api/sessions/${id}/audio`, { method: 'POST', headers: { 'content-type': blob.type || 'audio/webm' }, body: blob }).then((r) => j<{ ok: boolean }>(r)),
  analyze: (id: string) => fetch(`/api/sessions/${id}/analyze`, { method: 'POST' }).then((r) => j<RawSession>(r)),
  chat: (id: string, question: string) =>
    fetch(`/api/sessions/${id}/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question }) }).then((r) => j<{ answer: string; chat: ChatTurn[] }>(r)),
  /** Uploads a recorded video; reports upload progress 0..1, resolves when the analysis is done. */
  uploadVideo: (id: string, file: File, onProgress: (f: number) => void) => new Promise<RawSession>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', `/api/sessions/${id}/video`);
    x.setRequestHeader('content-type', file.type || 'application/octet-stream');
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => {
      let body: { error?: string } & Partial<RawSession> = {};
      try { body = JSON.parse(x.responseText); } catch { /* not json */ }
      if (x.status >= 200 && x.status < 300) resolve(body as RawSession);
      else reject(new Error(body.error ?? `${x.status} ${x.statusText}`));
    };
    x.onerror = () => reject(new Error('Upload failed. Is the server running?'));
    x.send(file);
  }),
  feedback: (id: string, vote: 'up' | 'down', note?: string) =>
    fetch(`/api/sessions/${id}/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ vote, note }) }).then((r) => j<CoachFeedback>(r)),
  demo: () => fetch('/api/demo', { method: 'POST' }).then((r) => j<RawSession>(r)),
  remove: (id: string) => fetch(`/api/sessions/${id}`, { method: 'DELETE' }).then((r) => j<{ deleted: boolean }>(r)),
};
