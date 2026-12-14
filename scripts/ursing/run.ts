/**
 * Runs fetch.py with whichever Python 3 this computer has (python3, python or py -3),
 * so `npm run ursing:list` and `npm run ursing:fetch` work on Windows too.
 * Any arguments are passed through:  npm run ursing:fetch -- --song 01 --max-mb 400
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findPython, PYTHON_MISSING } from '../lib/python.js';

const py = findPython();
if (!py) {
  console.error(PYTHON_MISSING);
  process.exit(1);
}
const script = fileURLToPath(new URL('./fetch.py', import.meta.url));
const r = spawnSync(py.cmd, [...py.args, script, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(r.status ?? 1);
