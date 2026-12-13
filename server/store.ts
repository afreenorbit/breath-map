import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config } from './config.js';
import type { RawSession } from '../shared/types.js';

/** Sessions live as JSON files on this computer only: data/sessions/<id>.json. */
const root = fileURLToPath(config.dataDir);
const sessionsDir = path.join(root, 'sessions');
const audioDir = path.join(root, 'audio');

const safeId = (id: string) => /^[a-zA-Z0-9-]{6,64}$/.test(id);

export const newId = () => randomUUID();

export async function saveSession(s: RawSession) {
  await mkdir(sessionsDir, { recursive: true });
  await writeFile(path.join(sessionsDir, `${s.id}.json`), JSON.stringify(s));
}

export async function loadSession(id: string): Promise<RawSession | null> {
  if (!safeId(id)) return null;
  try {
    return JSON.parse(await readFile(path.join(sessionsDir, `${id}.json`), 'utf8')) as RawSession;
  } catch {
    return null;
  }
}

export async function listSessions() {
  await mkdir(sessionsDir, { recursive: true });
  const files = (await readdir(sessionsDir)).filter((f) => f.endsWith('.json'));
  const out = [];
  for (const f of files) {
    const s = await loadSession(f.replace(/\.json$/, ''));
    if (!s) continue;
    out.push({
      id: s.id, title: s.title, createdAt: s.createdAt, source: s.source, simulated: !!s.simulated,
      durationSec: s.durationSec, ranOut: s.analysis?.stats.ranOutCount ?? null, breaths: s.analysis?.stats.breaths ?? null,
      supportScore: s.analysis?.stats.supportScore ?? null,
      hasBreathing: s.analysis?.hasBreathing ?? false,
      bellyShare: s.analysis?.stats.bellyShare ?? null,
      meanPhraseSec: s.analysis?.stats.meanPhraseSec ?? null,
      longestPhraseSec: s.analysis?.stats.longestPhraseSec ?? null,
      catchBreaths: s.analysis?.stats.catchBreaths ?? null,
    });
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Every coach agent run on this computer, newest first. */
export async function listAgentRuns() {
  await mkdir(sessionsDir, { recursive: true });
  const files = (await readdir(sessionsDir)).filter((f) => f.endsWith('.json'));
  const out: import('./coach/runs.js').RunRow[] = [];
  for (const f of files) {
    const s = await loadSession(f.replace(/\.json$/, ''));
    if (s?.coach?.run) out.push({ sessionId: s.id, title: s.title, createdAt: s.coach.generatedAt, simulated: !!s.simulated, traceId: s.coach.traceId, run: s.coach.run });
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveAudio(id: string, buf: Buffer, ext: string) {
  if (!safeId(id)) throw new Error('bad id');
  await mkdir(audioDir, { recursive: true });
  const file = path.join(audioDir, `${id}.${ext}`);
  await writeFile(file, buf);
  return file;
}

/** Absolute path of a session's audio file, or null if the name isn't one we wrote. */
export function audioPath(id: string, file: string | undefined) {
  if (!safeId(id) || !file || !/^[a-zA-Z0-9-]+\.(webm|ogg|mp4|wav)$/.test(file) || !file.startsWith(id)) return null;
  return path.join(audioDir, file);
}

/** Deletes the session and its audio. */
export async function deleteSession(id: string) {
  if (!safeId(id)) return false;
  await rm(path.join(sessionsDir, `${id}.json`), { force: true });
  for (const ext of ['webm', 'ogg', 'mp4', 'wav']) await rm(path.join(audioDir, `${id}.${ext}`), { force: true });
  return true;
}
