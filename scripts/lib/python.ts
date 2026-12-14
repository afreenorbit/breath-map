/**
 * Finds a working Python 3. Linux and macOS call it python3; Windows usually has
 * python or the py launcher, and its "python3" is often a Microsoft Store shortcut
 * that only prints "Python was not found". So each candidate must answer --version
 * with "Python 3.x" before we use it.
 */
import { spawnSync } from 'node:child_process';

export interface PythonCmd { cmd: string; args: string[]; label: string }

export const PYTHON_CANDIDATES: PythonCmd[] = [
  { cmd: 'python3', args: [], label: 'python3' },
  { cmd: 'python', args: [], label: 'python' },
  { cmd: 'py', args: ['-3'], label: 'py -3' },
];

export const PYTHON_MISSING =
  'Python 3 was not found (tried python3, python and py). Install it from python.org or run: winget install Python.Python.3.12 ' +
  '(on Windows, tick "Add python.exe to PATH"), then open a new terminal and run the check again.';

type Runner = (cmd: string, args: string[]) => { status: number | null; stdout?: string; stderr?: string; error?: Error };
const defaultRunner: Runner = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true, timeout: 15_000 });

export function findPython(run: Runner = defaultRunner): PythonCmd | undefined {
  for (const c of PYTHON_CANDIDATES) {
    const r = run(c.cmd, [...c.args, '--version']);
    if (r.error || r.status !== 0) continue;
    if (/Python 3\.\d+/.test(`${r.stdout ?? ''}${r.stderr ?? ''}`)) return c;
  }
  return undefined;
}
