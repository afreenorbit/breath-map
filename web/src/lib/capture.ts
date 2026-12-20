import type { LiveServerMsg, RmsPoint } from '../../../shared/types';
import { FRAME_HEADER_BYTES } from '../../../shared/types';

/**
 * Live capture: camera frames → server (→ Presage SDK), microphone loudness → server,
 * and a local audio recording for optional word timings. Video never leaves this
 * computer: it only goes to the Breath Map server running on localhost.
 */
export interface CaptureHandle {
  stop: () => Promise<Blob | null>;
  stream: MediaStream;
  /** Tell the server about a live coach cue the page showed. */
  cue: (kind: string) => void;
}

const W = 480, H = 360, FPS = 24;

/** Plain words for the ways a browser can refuse the camera or microphone. */
export function captureErrorMessage(e: unknown): string {
  const name = (e as { name?: string })?.name ?? '';
  switch (name) {
    case 'NotAllowedError': case 'PermissionDeniedError':
      return 'The browser blocked the camera or microphone. Allow both for this page (the camera icon in the address bar), then press Start again.';
    case 'NotFoundError': case 'DevicesNotFoundError':
      return 'No camera or microphone was found. Plug one in, or upload a recorded video from the setup page instead.';
    case 'NotReadableError': case 'TrackStartError':
      return 'The camera or microphone is busy in another app (a video call, perhaps). Close it there, then press Start again.';
    case 'OverconstrainedError':
      return 'This camera can\'t give a usable picture. Try another camera, or upload a recorded video instead.';
    case 'SecurityError': case 'NoMediaDevices':
      return 'The camera only works on a secure page. Open Breath Map at http://localhost, not at a network address.';
    default:
      return (e as Error)?.message || 'Could not start the camera.';
  }
}

export const LOST_CONNECTION = 'Lost the connection to the Breath Map server. Press Stop to keep what was recorded so far.';

/**
 * `sessionId` null is the breathing game: camera only (no microphone, no recording), sent to /ws/play,
 * where the server keeps nothing.
 */
export async function startCapture(sessionId: string | null, onMsg: (m: LiveServerMsg) => void, onLevel: (rms: number, t: number) => void): Promise<CaptureHandle> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error(captureErrorMessage({ name: 'NoMediaDevices' }));
  const withMic = sessionId !== null;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
      audio: withMic ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false,
    });
  } catch (e) {
    throw new Error(captureErrorMessage(e));
  }
  const release = () => stream.getTracks().forEach((t) => t.stop());

  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}${withMic ? `/ws/live/${sessionId}` : '/ws/play'}`);
  ws.binaryType = 'arraybuffer';
  ws.onmessage = (e) => { if (typeof e.data === 'string') onMsg(JSON.parse(e.data)); };
  try {
    await new Promise<void>((res, rej) => {
      const timer = setTimeout(() => rej(new Error('The Breath Map server did not answer. Is `npm run dev` still running?')), 8000);
      ws.onopen = () => { clearTimeout(timer); res(); };
      ws.onerror = () => { clearTimeout(timer); rej(new Error('Could not reach the Breath Map server. Is `npm run dev` still running?')); };
    });
  } catch (e) {
    release(); // don't leave the camera light on
    try { ws.close(); } catch { /* already closed */ }
    throw e;
  }
  let stopping = false;
  ws.onclose = () => { if (!stopping) onMsg({ type: 'status', state: 'error', message: LOST_CONNECTION }); };
  for (const t of stream.getTracks()) {
    t.onended = () => { if (!stopping) onMsg({ type: 'status', state: 'error', message: `The ${t.kind === 'video' ? 'camera' : 'microphone'} stopped (unplugged, or turned off in the browser). Press Stop to keep what was recorded so far.` }); };
  }

  const startedAtMs = Date.now();
  const t0 = performance.now();
  ws.send(JSON.stringify({ type: 'start', width: W, height: H, startedAtMs }));

  // Video frames → RGBA → WebSocket (binary).
  const video = document.createElement('video');
  video.srcObject = new MediaStream(stream.getVideoTracks());
  video.muted = true;
  video.playsInline = true;
  await video.play();
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  let lastTs = 0;
  const frameTimer = window.setInterval(() => {
    if (ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 3_000_000) return; // skip if the socket is backed up
    ctx.drawImage(video, 0, 0, W, H);
    const img = ctx.getImageData(0, 0, W, H);
    const buf = new ArrayBuffer(FRAME_HEADER_BYTES + img.data.byteLength);
    const dv = new DataView(buf);
    const tsUs = Math.max(lastTs + 1, Math.round(startedAtMs * 1000 + (performance.now() - t0) * 1000));
    lastTs = tsUs;
    dv.setUint8(0, 1); dv.setUint32(1, W, true); dv.setUint32(5, H, true); dv.setFloat64(9, tsUs, true);
    new Uint8Array(buf, FRAME_HEADER_BYTES).set(img.data);
    ws.send(buf);
  }, 1000 / FPS);

  // Microphone loudness (RMS) at ~50 Hz, batched every 250 ms. Without a microphone, only the clock ticks.
  const ac = withMic ? new AudioContext() : null;
  const an = ac?.createAnalyser();
  if (ac && an) {
    an.fftSize = 1024;
    ac.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(an);
  }
  const samples = new Float32Array(1024);
  let batch: RmsPoint[] = [];
  const levelTimer = window.setInterval(() => {
    if (!an) { onLevel(0, (performance.now() - t0) / 1000); return; }
    an.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const s of samples) sum += s * s;
    const rms = Math.sqrt(sum / samples.length);
    const t = (performance.now() - t0) / 1000;
    batch.push({ t: +t.toFixed(3), rms: +rms.toFixed(4) });
    onLevel(rms, t);
  }, 20);
  const flushTimer = window.setInterval(() => {
    if (batch.length && ws.readyState === WebSocket.OPEN) { ws.send(JSON.stringify({ type: 'rms', points: batch })); batch = []; }
  }, 250);

  // Local audio recording (for Whisper word timings, if turned on).
  let recorder: MediaRecorder | null = null;
  const chunks: Blob[] = [];
  if (withMic) {
    try {
      recorder = new MediaRecorder(new MediaStream(stream.getAudioTracks()));
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.start(1000);
    } catch { recorder = null; }
  }

  const stop = async () => {
    stopping = true;
    clearInterval(frameTimer); clearInterval(levelTimer); clearInterval(flushTimer);
    if (batch.length && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'rms', points: batch }));
    const audio = await new Promise<Blob | null>((res) => {
      if (!recorder || recorder.state === 'inactive') return res(null);
      recorder.onstop = () => res(new Blob(chunks, { type: recorder!.mimeType || 'audio/webm' }));
      recorder.stop();
    });
    await new Promise<void>((res) => {
      if (ws.readyState !== WebSocket.OPEN) return res();
      const prev = ws.onmessage;
      const timer = setTimeout(res, 8000);
      ws.onmessage = (e) => {
        prev?.call(ws, e);
        if (typeof e.data === 'string' && JSON.parse(e.data).state === 'stopped') { clearTimeout(timer); res(); }
      };
      ws.send(JSON.stringify({ type: 'stop' }));
    });
    ws.close();
    release();
    await ac?.close();
    return audio;
  };
  const cue = (kind: string) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'cue', kind })); };
  return { stop, stream, cue };
}
