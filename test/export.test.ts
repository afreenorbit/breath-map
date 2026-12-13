import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSampleSession } from '../server/demo/sample.js';
import { analyze } from '../server/analysis/analyze.js';
import { ruleCoach } from '../server/coach/fallback.js';
import { exportHtml, exportFileName } from '../server/export.js';

test('handout escapes everything the singer typed and shows heart rate only when present', () => {
  const s = makeSampleSession('exp');
  s.title = 'My <script>alert(1)</script> song';
  s.lyrics = s.lyrics.replace('Amazing', 'Amazing <img src=x onerror=alert(1)>');
  s.analysis = analyze(s);
  s.coach = ruleCoach(s.analysis);
  const html = exportHtml(s);
  assert.doesNotMatch(html, /<script>alert|<img src=x/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /Heart rate/);
  assert.match(html, /not a medical reading/);
  delete s.analysis.heart;
  assert.doesNotMatch(exportHtml(s), /<h2>Heart rate/);
  assert.match(exportFileName(s), /^breath-map-my-script-alert-1-script-song-\d{4}-\d{2}-\d{2}\.html$/);
  assert.throws(() => exportHtml({ ...s, analysis: undefined }), /not been analysed/);
});
