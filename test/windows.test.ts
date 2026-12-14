/** Windows set-up help: the Presage DLL check and the Python finder. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { windowsSdkHint, VC_RUNTIME_DLLS, MEDIA_DLLS, RUNTIME_DLLS } from '../server/presage/windows.js';
import { findPython, PYTHON_MISSING } from '../scripts/lib/python.js';

const sys32 = 'C:\\Windows\\System32';
const rt = 'C:\\dev\\breath-map\\node_modules\\@smartspectra\\node-sdk-win32-x64';
const all = new Set([...VC_RUNTIME_DLLS, ...MEDIA_DLLS].map((f) => path.win32.join(sys32, f)).concat(RUNTIME_DLLS.map((f) => path.win32.join(rt, f))));
const probe = (missing: string[] = [], over: Partial<Parameters<typeof windowsSdkHint>[0]> = {}) => ({
  system32: sys32, runtimeDir: rt, cwd: 'C:\\dev\\breath-map',
  exists: (p: string) => all.has(p) && !missing.some((m) => p.toLowerCase().endsWith('\\' + m)),
  ...over,
});

test('names missing Visual C++ files and how to install the redistributable', () => {
  const h = windowsSdkHint(probe(['vcruntime140_threads.dll', 'msvcp140_atomic_wait.dll']));
  assert.match(h, /Missing Visual C\+\+ runtime files: vcruntime140_threads\.dll, msvcp140_atomic_wait\.dll/);
  assert.match(h, /Visual C\+\+ Redistributable for Visual Studio 2015-2022" \(x64\)/);
  assert.match(h, /winget install Microsoft\.VCRedist\.2015\+\.x64/);
  assert.doesNotMatch(h, /Media Feature Pack|OneDrive/);
});

test('names Media Foundation on N editions', () => {
  const h = windowsSdkHint(probe(['mfplat.dll']));
  assert.match(h, /Missing mfplat\.dll\. .*Media Feature Pack/);
});

test('flags OneDrive folders and missing runtime files', () => {
  const h = windowsSdkHint(probe(['opencv_world4100.dll'], { cwd: 'C:\\Users\\ADMIN\\OneDrive\\Desktop\\Afreen\\breath-map' }));
  assert.match(h, /missing from node_modules: opencv_world4100\.dll/);
  assert.match(h, /inside a OneDrive folder/);
  assert.match(windowsSdkHint(probe([], { runtimeDir: undefined })), /runtime package .* is not installed/);
});

test('names Smart App Control when it is on, instead of the Visual C++ guess', () => {
  const h = windowsSdkHint(probe([], { smartAppControl: true }));
  assert.match(h, /Smart App Control is on/);
  assert.match(h, /not code-signed/);
  assert.doesNotMatch(h, /older build/);
});

test('with nothing missing, still points at updating the Visual C++ runtime', () => {
  assert.match(windowsSdkHint(probe()), /may be an older build\. Install the latest/);
});

test('findPython skips the Windows Store shortcut and falls back to py -3', () => {
  const tried: string[] = [];
  const py = findPython((cmd, args) => {
    tried.push([cmd, ...args].join(' '));
    if (cmd === 'python3') return { status: 9009, stderr: 'Python was not found; run without arguments to install from the Microsoft Store' };
    if (cmd === 'python') return { status: null, error: new Error('ENOENT') };
    return { status: 0, stdout: 'Python 3.12.4\n' };
  });
  assert.deepEqual(tried, ['python3 --version', 'python --version', 'py -3 --version']);
  assert.equal(py?.label, 'py -3');
  assert.equal(findPython(() => ({ status: 0, stdout: 'Python 2.7.18' })), undefined);
  assert.match(PYTHON_MISSING, /tried python3, python and py/);
});

test('Presage gets the video as is except on Windows, where only AVI passes through', async () => {
  const { readableVideo } = await import('../server/presage/file.js');
  assert.equal(readableVideo('/clips/take.mp4', undefined, 'linux').path, '/clips/take.mp4');
  assert.equal(readableVideo('C:\\clips\\take.avi', undefined, 'win32').path, 'C:\\clips\\take.avi');
});
