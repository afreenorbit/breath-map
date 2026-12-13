import type { Health, RawSession, ChatTurn } from '../../../shared/types';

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

export const api = {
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
  demo: () => fetch('/api/demo', { method: 'POST' }).then((r) => j<RawSession>(r)),
  remove: (id: string) => fetch(`/api/sessions/${id}`, { method: 'DELETE' }).then((r) => j<{ deleted: boolean }>(r)),
};
