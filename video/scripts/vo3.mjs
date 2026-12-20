// Voiceover for the challenge cuts, from src/cuts/<cut>/script.json.
//   node scripts/vo3.mjs sentry|presage [--engine orpheus|edge] [--only s05,s06] [--voice troy] [--edge-voice en-US-AndrewNeural] [--rate +0%]
// Writes public/vo3/<cut>/<id>.mp3 (loudness-normalised, silence trimmed) and src/cuts/<cut>/vo.json (seconds per line),
// then transcribes every line with Groq Whisper and flags words that came back different (a mispronunciation check).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(path.join(HERE, '..', 'package.json'));
require('dotenv').config({ path: path.join(HERE, '..', '.env'), quiet: true });
const KEY = process.env.GROQ_API_KEY;

const args = process.argv.slice(2);
const cut = args[0];
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const engine = opt('engine', 'orpheus');
const only = opt('only', '')?.split(',').filter(Boolean);
const script = JSON.parse(readFileSync(path.join(HERE, 'src/cuts', cut, 'script.json'), 'utf8'));
const voice = opt('voice', script.voice);
const edgeVoice = opt('edge-voice', script.edgeVoice);
const rate = opt('rate', '+0%');
const out = path.join(HERE, 'public/vo3', cut);
mkdirSync(out, { recursive: true });
const metaFile = path.join(HERE, 'src/cuts', cut, 'vo.json');
const meta = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf8')) : {};

// Words the engines get wrong, respelled for speech only (captions keep the real spelling).
const SAY = [[/\bPresage\b/g, 'Presij'], [/\bSmartSpectra\b/g, 'Smart Spectra']];
const spoken = (t) => SAY.reduce((s, [a, b]) => s.replace(a, b), t);

async function orpheus(text, file) {
  for (let a = 0; a < 4; a++) {
    const r = await fetch('https://api.groq.com/openai/v1/audio/speech', {
      method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'canopylabs/orpheus-v1-english', voice, input: text, response_format: 'wav' }),
    });
    if (r.ok) { writeFileSync(file, Buffer.from(await r.arrayBuffer())); return; }
    const e = await r.text();
    if (r.status !== 429 && r.status < 500) throw new Error(`orpheus ${r.status}: ${e.slice(0, 300)}`);
    await new Promise((res) => setTimeout(res, 3000 * (a + 1)));
  }
  throw new Error('orpheus: gave up after retries');
}
function edge(text, file) {
  for (let a = 0; a < 5; a++) {
    try { execFileSync('python', ['-m', 'edge_tts', '--voice', edgeVoice, `--rate=${rate}`, '--text', text, '--write-media', file], { stdio: 'ignore' }); return; }
    catch { if (existsSync(file)) unlinkSync(file); execFileSync('powershell', ['-NoProfile', '-Command', `Start-Sleep -Seconds ${2 + a * 2}`]); }
  }
  throw new Error('edge-tts failed');
}
async function whisper(file) {
  const fd = new FormData();
  fd.append('file', new Blob([readFileSync(file)]), path.basename(file));
  fd.append('model', process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo');
  fd.append('language', 'en');
  const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}` }, body: fd });
  return r.ok ? (await r.json()).text : `(whisper ${r.status})`;
}
const words = (s) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
const NUM = { 'fifty-four': '54', 'twenty-six': '26', 'thirty-seven': '37', twelve: '12', five: '5', zero: '0', three: '3', eight: '8', four: '4', hundred: '100' };

for (const sc of script.scenes) for (const ln of sc.lines) {
  if (only.length && !only.includes(ln.id)) continue;
  const raw = path.join(out, `${ln.id}.raw.${engine === 'edge' ? 'mp3' : 'wav'}`);
  const mp3 = path.join(out, `${ln.id}.mp3`);
  if (engine === 'edge') edge(spoken(ln.text), raw); else await orpheus(spoken(ln.text), raw);
  // trim edge silence, normalise to -16 LUFS, 48 kHz mono mp3
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-af',
    'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,areverse,loudnorm=I=-16:TP=-1.5:LRA=11',
    '-ar', '48000', '-ac', '1', '-b:a', '192k', mp3]);
  unlinkSync(raw);
  const sec = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3]).toString().trim();
  meta[ln.id] = Math.round(sec * 1000) / 1000;
  writeFileSync(metaFile, JSON.stringify(meta, null, 1));
  const heard = await whisper(mp3);
  const want = new Set(words(ln.text).flatMap((w) => [w, NUM[w] ?? w]));
  const odd = words(heard).filter((w) => !want.has(w) && !want.has(w.replace(/s$/, '')));
  console.log(`${ln.id} ${sec.toFixed(2)}s ${odd.length ? `CHECK [${odd.join(' ')}]` : 'ok'} | ${heard.trim()}`);
}
writeFileSync(metaFile, JSON.stringify(meta, null, 1));
