/**
 * Why the Presage runtime won't load on Windows, in plain words.
 *
 * The win32-x64 runtime (smartspectra_capi.dll and the DLLs next to it) links against
 * the Microsoft Visual C++ runtime, including two files that only come with recent
 * versions (vcruntime140_threads.dll, msvcp140_atomic_wait.dll), and against Windows
 * Media Foundation (mf.dll, mfplat.dll, mfreadwrite.dll), which "N" editions of Windows
 * leave out. Windows reports any of these as "could not load", so we look for them.
 */
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

export const VC_RUNTIME_DLLS = [
  'vcruntime140.dll', 'vcruntime140_1.dll', 'vcruntime140_threads.dll',
  'msvcp140.dll', 'msvcp140_atomic_wait.dll', 'concrt140.dll',
];
export const MEDIA_DLLS = ['mf.dll', 'mfplat.dll', 'mfreadwrite.dll'];
/** Files the runtime package ships next to smartspectra_capi.dll. */
export const RUNTIME_DLLS = ['smartspectra_capi.dll', 'smartspectra.dll', 'opencv_world4100.dll', 'vulkan-1.dll'];

export const VC_FIX =
  'Install the latest "Microsoft Visual C++ Redistributable for Visual Studio 2015-2022" (x64) from Microsoft\'s ' +
  '"Latest supported Visual C++ Redistributable downloads" page (or run: winget install Microsoft.VCRedist.2015+.x64), ' +
  'then open a new terminal and run the check again.';
export const MEDIA_FIX =
  'Your Windows edition is missing Media Foundation (common on "N" editions). Add it in Settings > Apps > Optional features > ' +
  'Add a feature > "Media Feature Pack", restart, then run the check again.';
export const APP_CONTROL_FIX =
  'Smart App Control is on, and it blocks the Presage DLLs because they are not code-signed (Windows says ' +
  '"An Application Control policy has blocked this file"). Turning it off in Windows Security > App & browser control > ' +
  'Smart App Control lets them load; that is your decision, since it lowers a Windows protection. Or run Presage on a Mac or Linux machine.';
export const ONEDRIVE_FIX =
  'The project is inside a OneDrive folder, which can keep files online-only. Move it to a plain folder such as C:\\dev\\breath-map, ' +
  'delete node_modules and run npm install there.';

export interface WindowsProbe {
  /** C:\Windows\System32 (from %SystemRoot%). */
  system32: string;
  /** Folder of @smartspectra/node-sdk-win32-x64, or undefined when it isn't installed. */
  runtimeDir?: string;
  cwd: string;
  exists: (p: string) => boolean;
  /** Smart App Control is enforcing (it blocks unsigned DLLs). */
  smartAppControl?: boolean;
}

/** Plain-words cause and fix, given what is and isn't on disk. Pure, so it can be tested anywhere. */
export function windowsSdkHint(p: WindowsProbe): string {
  const parts: string[] = [];
  if (p.smartAppControl) parts.push(APP_CONTROL_FIX);
  const inOneDrive = /[\\/]onedrive[^\\/]*[\\/]/i.test(p.cwd + path.win32.sep);
  if (!p.runtimeDir) {
    parts.push('The Presage Windows runtime package (@smartspectra/node-sdk-win32-x64) is not installed. Delete node_modules and run npm install again.');
  } else {
    const gone = RUNTIME_DLLS.filter((f) => !p.exists(path.win32.join(p.runtimeDir!, f)));
    if (gone.length) parts.push(`These Presage files are missing from node_modules: ${gone.join(', ')}. Delete node_modules and run npm install again.`);
  }
  const vc = VC_RUNTIME_DLLS.filter((f) => !p.exists(path.win32.join(p.system32, f)));
  if (vc.length) parts.push(`Missing Visual C++ runtime files: ${vc.join(', ')}. ${VC_FIX}`);
  const media = MEDIA_DLLS.filter((f) => !p.exists(path.win32.join(p.system32, f)));
  if (media.length) parts.push(`Missing ${media.join(', ')}. ${MEDIA_FIX}`);
  if (inOneDrive) parts.push(ONEDRIVE_FIX);
  if (!parts.length) {
    parts.push(`The files the runtime needs are all present, so the Visual C++ runtime may be an older build. ${VC_FIX}`);
  }
  return parts.join(' ');
}

/** Looks at this computer. Only meaningful on Windows. */
export function probeWindows(): WindowsProbe {
  let runtimeDir: string | undefined;
  try {
    const require = createRequire(import.meta.url);
    runtimeDir = path.dirname(require.resolve('@smartspectra/node-sdk-win32-x64/package.json'));
  } catch { runtimeDir = undefined; }
  return {
    system32: path.win32.join(process.env.SystemRoot ?? process.env.windir ?? 'C:\\Windows', 'System32'),
    runtimeDir,
    cwd: process.cwd(),
    exists: existsSync,
    smartAppControl: smartAppControlOn(),
  };
}

/** Reads Smart App Control's state (1 = on) from the registry. */
function smartAppControlOn(): boolean {
  const r = spawnSync('reg', ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\CI\\Policy', '/v', 'VerifiedAndReputablePolicyState'],
    { encoding: 'utf8', windowsHide: true, timeout: 5_000 });
  return r.status === 0 && /VerifiedAndReputablePolicyState\s+REG_DWORD\s+0x1\b/.test(r.stdout ?? '');
}
