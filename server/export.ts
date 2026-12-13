import type { BreathMark, RawSession } from '../shared/types.js';
import { heartLine } from '../shared/heart.js';

/**
 * A take as one self-contained HTML file to send a singing teacher: the marked-up
 * lyric sheet, the air chart, the numbers and the practice plan. No scripts, no
 * links back to this computer, no camera or audio data, so it opens anywhere and
 * prints on one or two pages.
 */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const MARK: Record<BreathMark['kind'], { sym: string; label: string; color: string }> = {
  kept: { sym: '✓', label: 'good breath, keep it', color: '#1f9e7f' },
  add: { sym: '+', label: 'add a breath here', color: '#2a6fdb' },
  move: { sym: '→', label: 'move your breath here', color: '#b8860b' },
  ran_out: { sym: '!', label: 'ran out of air before here', color: '#d6334a' },
};

function airChart(s: RawSession): string {
  const a = s.analysis!;
  const W = 760, H = 150, top = 10, bottom = 128;
  const dur = Math.max(s.durationSec, ...a.curve.map((p) => p.t), 1);
  const x = (t: number) => ((t / dur) * W).toFixed(1);
  const y = (v: number) => (bottom - Math.min(1, Math.max(0, v)) * (bottom - top)).toFixed(1);
  const phrases = a.phrases.map((p) => `<rect x="${x(p.start)}" y="${bottom + 6}" width="${Math.max(1, (p.end - p.start) / dur * W).toFixed(1)}" height="8" rx="3" fill="${p.ranOut ? '#d6334a' : '#8f74e8'}"/>`).join('');
  const breaths = a.inhales.map((i) => `<circle cx="${x(i.peak)}" cy="${bottom + 22}" r="3" fill="${i.chestShare > 0.6 ? '#e0684a' : '#1f9e7f'}"/>`).join('');
  const air = a.hasBreathing && a.curve.length
    ? `<path d="${a.curve.map((p, i) => `${i ? 'L' : 'M'}${x(p.t)},${y(p.air)}`).join(' ')}" fill="none" stroke="#c99a2e" stroke-width="2"/>
       <line x1="0" x2="${W}" y1="${y(0.12)}" y2="${y(0.12)}" stroke="#d6334a" stroke-dasharray="3 4" stroke-opacity=".6"/>`
    : `<text x="${W / 2}" y="${(top + bottom) / 2}" text-anchor="middle" font-size="13" fill="#7a7088">No breathing data in this take: phrases from the microphone only</text>`;
  const ticks = Array.from({ length: Math.floor(dur / 10) + 1 }, (_, k) => `<text x="${x(k * 10)}" y="${H - 2}" font-size="10" fill="#7a7088">${k * 10}s</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Estimated air over the song">${air}${phrases}${breaths}${ticks}</svg>`;
}

function lyricSheet(s: RawSession): string {
  const a = s.analysis!;
  const marks = s.coach?.marks ?? [];
  return a.lines.map((l) => {
    const words = l.text.split(/\s+/).filter(Boolean);
    const at = (k: number) => marks.filter((m) => m.lineIndex === l.index && m.afterWord === k)
      .map((m) => `<span class="mk" style="color:${MARK[m.kind].color}" title="${esc(m.note)}">${MARK[m.kind].sym}</span>`).join('');
    const body = words.map((w, k) => `${at(k)}${esc(w)}`).join(' ') + at(words.length);
    const notes = marks.filter((m) => m.lineIndex === l.index && m.note).map((m) => `<li><b style="color:${MARK[m.kind].color}">${MARK[m.kind].sym}</b> ${esc(m.note)}</li>`).join('');
    const ran = l.phraseIndexes.some((i) => a.phrases[i]?.ranOut);
    return `<div class="line${ran ? ' ran' : ''}"><div class="lyric">${body}</div>${notes ? `<ul class="notes">${notes}</ul>` : ''}</div>`;
  }).join('');
}

export function exportHtml(s: RawSession): string {
  if (!s.analysis) throw new Error('This take has not been analysed yet.');
  const a = s.analysis, c = s.coach, st = a.stats;
  const date = new Date(s.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const stat = (v: string, k: string) => `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div></div>`;
  const stats = [
    stat(String(a.phrases.length), 'phrases sung'),
    stat(String(st.breaths), 'breaths taken'),
    ...(a.hasBreathing ? [stat(String(st.ranOutCount), 'times ran out'), stat(`${Math.round(st.bellyShare * 100)}%`, 'from the belly')] : []),
    stat(`${st.longestPhraseSec.toFixed(1)}s`, 'longest phrase'),
    ...(st.supportScore !== null ? [stat(String(st.supportScore), 'support score')] : []),
  ].join('');
  const legend = Object.values(MARK).map((m) => `<span><b style="color:${m.color}">${m.sym}</b> ${m.label}</span>`).join('');
  const drills = (c?.drills ?? []).map((d) => `<li><b>${esc(d.name)}</b> · ${d.minutes} min<br><span class="muted">${esc(d.why)}</span><ol>${d.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></li>`).join('');
  const focus = (c?.focus ?? []).map((f) => `<li>${esc(f)}</li>`).join('');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(s.title)} · Breath Map</title>
<style>
  body{font:15px/1.55 -apple-system,Segoe UI,Roboto,sans-serif;color:#2a2135;background:#fbf5e9;margin:0;padding:32px}
  main{max-width:820px;margin:0 auto}
  h1{font-family:Georgia,serif;font-weight:400;font-size:34px;margin:4px 0}
  h2{font-family:Georgia,serif;font-weight:400;font-size:22px;margin:28px 0 10px}
  .eyebrow{text-transform:uppercase;letter-spacing:.12em;font-size:11px;color:#7a7088}
  .muted{color:#6b6178}
  .notice{background:#fff3d6;border:1px solid #ecd398;padding:10px 14px;border-radius:10px;margin:14px 0}
  .stats{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0}
  .stat{background:#fff;border:1px solid #e7dccb;border-radius:12px;padding:10px 14px;min-width:110px}
  .stat .v{font-family:Georgia,serif;font-size:26px}.stat .k{font-size:12px;color:#7a7088}
  .card{background:#fff;border:1px solid #e7dccb;border-radius:14px;padding:16px 18px}
  .legend{display:flex;flex-wrap:wrap;gap:14px;font-size:13px;margin-bottom:10px}
  .line{padding:8px 0;border-bottom:1px dashed #e7dccb}.line.ran .lyric{text-decoration:underline wavy #d6334a55}
  .lyric{font-family:Georgia,serif;font-size:19px}.mk{font-weight:700;margin:0 3px;font-family:sans-serif}
  .notes{margin:4px 0 0;padding-left:18px;font-size:13px;color:#4d4459}
  ol{margin:6px 0 10px}footer{margin-top:32px;font-size:12px;color:#7a7088}
  @media print{body{background:#fff;padding:0}.card,.stat{border-color:#ccc}}
</style></head><body><main>
<div class="eyebrow">Breath Map · ${esc(date)}${s.simulated ? ' · simulated sample' : ''}</div>
<h1>${esc(s.title)}</h1>
${c ? `<p style="font-size:17px">${esc(c.summary)}</p>` : ''}
${s.simulated ? '<div class="notice">This is a simulated sample take. Its breathing and voice data are generated, not measured from a real singer.</div>' : ''}
<div class="stats">${stats}</div>
<div class="card">${airChart(s)}<div class="muted" style="font-size:12px">Gold: estimated air in the lungs (dashed red: nearly empty). Bars: phrases, red where air ran out. Dots: breaths, green from the belly, orange from the chest.</div></div>
<h2>Lyric sheet with breath marks</h2>
<div class="legend">${legend}</div>
<div class="card">${lyricSheet(s)}</div>
${focus ? `<h2>Next time, focus on</h2><ul>${focus}</ul>` : ''}
${a.heart ? `<h2>Heart rate</h2><p>${esc(heartLine(a.heart))} <span class="muted">(Camera reading, for practice only, not a medical reading.)</span></p>` : ''}
${drills ? `<h2>Practice plan</h2><ol>${drills}</ol>` : ''}
<footer>Made with Breath Map. ${c?.by === 'agent' ? `Coach notes by an AI agent (${esc(c.model ?? '')}).` : 'Coach notes from basic rules.'} Breathing was read from a webcam with the Presage SmartSpectra SDK; estimates, not a medical device. This file holds no video or audio.</footer>
</main></body></html>`;
}

export function exportFileName(s: RawSession): string {
  const slug = s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'take';
  return `breath-map-${slug}-${s.createdAt.slice(0, 10)}.html`;
}
