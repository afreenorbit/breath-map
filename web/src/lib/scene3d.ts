/**
 * The 3D hero: two glassy, breathing forms (belly below, chest above) that fill and
 * empty on the breath loop, air drawn in on the inhale, and a ribbon of sound rising
 * while you sing. Loaded with a dynamic import so three.js never blocks first paint.
 */
import * as THREE from 'three';
import { breathCycle, type CyclePoint } from './breathCycle';
import * as L from './airLandscape';
import type { Analysis } from '../../../shared/types';

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

function blobMaterial(a: string, b: string, rim: string) {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 }, uAmp: { value: 0.12 }, uFill: { value: 0 },
      uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uRim: { value: new THREE.Color(rim) },
    },
    vertexShader: NOISE + /* glsl */ `
      uniform float uTime; uniform float uAmp; uniform float uFill;
      varying vec3 vN; varying vec3 vView; varying float vNoise; varying float vY;
      void main(){
        float n = snoise(normal * 1.4 + vec3(0.0, uTime * 0.35, uTime * 0.2));
        float n2 = snoise(normal * 3.2 - uTime * 0.25) * 0.35;
        vNoise = n;
        vec3 p = position * (0.78 + 0.32 * uFill) + normal * (n + n2) * uAmp * (0.7 + 0.6 * uFill);
        vY = position.y;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uA; uniform vec3 uB; uniform vec3 uRim; uniform float uFill;
      varying vec3 vN; varying vec3 vView; varying float vNoise; varying float vY;
      void main(){
        vec3 L = normalize(vec3(-0.5, 0.9, 0.7));
        float diff = max(dot(vN, L), 0.0);
        float fres = pow(1.0 - max(dot(vN, vView), 0.0), 2.4);
        float spec = pow(max(dot(reflect(-L, vN), vView), 0.0), 36.0);
        vec3 base = mix(uA, uB, clamp(0.5 + vNoise * 0.45 + vY * 0.35, 0.0, 1.0));
        // iridescent sheen that shifts with the viewing angle
        vec3 irid = 0.5 + 0.5 * cos(6.2831 * (fres * 0.8 + vNoise * 0.15 + vec3(0.0, 0.33, 0.67)));
        vec3 col = base * (0.35 + 0.65 * diff) + uRim * fres * (0.6 + 0.8 * uFill) + irid * fres * 0.25 + spec * 0.55;
        gl_FragColor = vec4(col, 0.78 + 0.2 * fres);
      }`,
  });
}

function airParticles(count: number) {
  const geo = new THREE.BufferGeometry();
  const seed = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) seed[i] = Math.random();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uIn: { value: 0 }, uVoice: { value: 0 }, uPx: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 seed; uniform float uTime; uniform float uIn; uniform float uVoice; uniform float uPx;
      varying float vA; varying float vKind;
      void main(){
        vec3 p; float a;
        if (seed.z < 0.45) {
          // inhale: air drifts in from a wide shell and sinks into the belly
          float life = fract(seed.x + uTime * 0.42);
          float ang = seed.y * 6.2831 + life * 1.5;
          float r = mix(2.6, 0.2, life * life);
          p = vec3(cos(ang) * r, -0.55 + sin(seed.y * 40.0) * 0.6 * (1.0 - life), sin(ang) * r * 0.6);
          a = uIn * smoothstep(0.0, 0.2, life) * (1.0 - smoothstep(0.8, 1.0, life));
          vKind = 0.0;
        } else {
          // singing: a ribbon of sound spirals up out of the chest
          float life = fract(seed.x + uTime * 0.25);
          float ang = seed.y * 0.6 + life * 7.0 + uTime * 0.6;
          float r = 0.12 + life * 0.9 + sin(life * 18.0 + uTime * 4.0 + seed.y * 6.0) * 0.06;
          p = vec3(cos(ang) * r, 1.05 + life * 2.4, sin(ang) * r * 0.7);
          a = uVoice * (1.0 - life) * smoothstep(0.0, 0.08, life);
          vKind = 1.0;
        }
        vA = a;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (14.0 + seed.z * 18.0) * uPx / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying float vKind;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float s = smoothstep(0.5, 0.0, d);
        vec3 c = mix(vec3(0.24, 0.86, 0.71), vec3(0.96, 0.76, 0.42), vKind);
        gl_FragColor = vec4(c, s * vA);
      }`,
  });
  return new THREE.Points(geo, mat);
}

export interface SceneHandle { dispose(): void; onFrame(cb: (c: CyclePoint) => void): void }

export function mountBreathScene(host: HTMLElement, opts: { reducedMotion?: boolean; onError?: (why: string) => void } = {}): SceneHandle {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  // If a GPU can't compile a shader, hand back to the flat hero instead of showing an empty box.
  let failed = false;
  renderer.debug.onShaderError = () => { if (!failed) { failed = true; opts.onError?.('shader'); } };
  const px = Math.min(2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(px);
  renderer.setClearColor(0x000000, 0);
  host.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
  camera.position.set(0, 0.6, 7.2);

  const group = new THREE.Group();
  scene.add(group);
  const geo = new THREE.IcosahedronGeometry(1, 64);
  const belly = new THREE.Mesh(geo, blobMaterial('#1f9e86', '#3ddbb4', '#9ffff0'));
  belly.position.y = -0.55;
  const chest = new THREE.Mesh(geo, blobMaterial('#7a5cff', '#ff7a59', '#ffd2f3'));
  chest.position.y = 0.95;
  chest.scale.setScalar(0.62);
  group.add(belly, chest);

  // a halo ring that tracks how full the belly is
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.012, 16, 160), new THREE.MeshBasicMaterial({ color: '#f5c26b', transparent: true, opacity: 0.5 }));
  ring.rotation.x = Math.PI / 2.25;
  ring.position.y = -0.55;
  group.add(ring);

  const air = airParticles(opts.reducedMotion ? 0 : 900);
  (air.material as THREE.ShaderMaterial).uniforms.uPx!.value = px * 60;
  group.add(air);

  let w = 0, h = 0;
  const resize = () => {
    const r = host.getBoundingClientRect();
    w = Math.max(1, r.width); h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  const pointer = { x: 0, y: 0 };
  const onMove = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
    pointer.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
  };
  window.addEventListener('pointermove', onMove, { passive: true });

  let visible = true;
  const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; });
  io.observe(host);

  const listeners: ((c: CyclePoint) => void)[] = [];
  const clock = new THREE.Clock();
  let raf = 0;
  const u = (m: THREE.Mesh) => (m.material as THREE.ShaderMaterial).uniforms;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    if (failed || !visible || document.hidden) return;
    const t = opts.reducedMotion ? 3 : clock.getElapsedTime();
    const c = breathCycle(t);
    u(belly).uTime!.value = t; u(belly).uFill!.value = c.belly;
    u(chest).uTime!.value = t * 1.1; u(chest).uFill!.value = c.chest;
    u(chest).uAmp!.value = 0.1 + c.voice * 0.08; // the chest buzzes a little while you sing
    const am = air.material as THREE.ShaderMaterial;
    am.uniforms.uTime!.value = t; am.uniforms.uIn!.value = c.phase === 'in' ? 1 : Math.max(0, 1 - c.progress * 5); am.uniforms.uVoice!.value = c.voice;
    ring.scale.setScalar(0.8 + c.belly * 0.35);
    (ring.material as THREE.MeshBasicMaterial).opacity = 0.15 + c.belly * 0.5;
    group.rotation.y += ((pointer.x * 0.35) - group.rotation.y) * 0.04;
    group.rotation.x += ((pointer.y * 0.12) - group.rotation.x) * 0.04;
    group.position.y = Math.sin(t * 0.5) * 0.05;
    renderer.render(scene, camera);
    for (const l of listeners) l(c);
  };
  frame();

  return {
    onFrame: (cb) => listeners.push(cb),
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      window.removeEventListener('pointermove', onMove);
      geo.dispose(); air.geometry.dispose();
      for (const m of [belly.material, chest.material, air.material, ring.material] as THREE.Material[]) m.dispose();
      ring.geometry.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/** True when this browser can draw WebGL (checked once, without keeping a context). */
export function canWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') ?? c.getContext('webgl');
    (gl as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch { return false; }
}

/**
 * The report's 3D view: your air as a glowing wall across the song, phrases on the
 * floor, breaths as pillars (teal = belly, coral = chest), red beacons where you ran
 * out. Drag to turn it; setNow() moves a playhead in step with the replay.
 */
export interface LandscapeHandle { dispose(): void; setNow(t: number | null): void }

export function mountAirLandscape(host: HTMLElement, a: Analysis, duration: number, opts: { onError?: () => void } = {}): LandscapeHandle {
  const g = L.buildLandscape(a, duration);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  let failed = false;
  renderer.debug.onShaderError = () => { if (!failed) { failed = true; opts.onError?.(); } };
  const px = Math.min(2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(px);
  renderer.setClearColor(0x000000, 0);
  host.appendChild(renderer.domElement);
  renderer.domElement.style.touchAction = 'none';

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x140f1f, 12, 26);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
  const world = new THREE.Group();
  scene.add(world);
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };

  // floor grid
  const grid = new THREE.GridHelper(L.SPAN + 2, 28, 0x3a2f52, 0x2a2140);
  (grid.material as THREE.Material).transparent = true;
  (grid.material as THREE.Material).opacity = 0.6;
  grid.position.y = -0.001;
  world.add(grid);
  track(grid.geometry); track(grid.material as THREE.Material);

  // the air wall
  const wg = track(new THREE.BufferGeometry());
  wg.setAttribute('position', new THREE.BufferAttribute(g.wall, 3));
  wg.setAttribute('color', new THREE.BufferAttribute(g.wallColor, 3));
  const wall = new THREE.Mesh(wg, track(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })));
  world.add(wall);
  const eg = track(new THREE.BufferGeometry());
  eg.setAttribute('position', new THREE.BufferAttribute(g.edge, 3));
  world.add(new THREE.Line(eg, track(new THREE.LineBasicMaterial({ color: 0xfbf5e9, transparent: true, opacity: 0.9 }))));
  // low-air line
  const lowG = track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-L.SPAN / 2, L.LOW_AIR * L.AIR_H, 0), new THREE.Vector3(L.SPAN / 2, L.LOW_AIR * L.AIR_H, 0)]));
  const low = new THREE.Line(lowG, track(new THREE.LineDashedMaterial({ color: 0xff5a6e, dashSize: 0.15, gapSize: 0.15, transparent: true, opacity: 0.6 })));
  low.computeLineDistances();
  world.add(low);

  // phrases on the floor
  const box = track(new THREE.BoxGeometry(1, 0.08, 0.5));
  const lilac = track(new THREE.MeshBasicMaterial({ color: 0xa98bff, transparent: true, opacity: 0.55 }));
  const redM = track(new THREE.MeshBasicMaterial({ color: 0xff5a6e, transparent: true, opacity: 0.9 }));
  for (const p of g.phrases) {
    const m = new THREE.Mesh(box, p.ranOut ? redM : lilac);
    m.scale.x = p.w; m.position.set(p.x, 0.04, 0.9);
    world.add(m);
  }
  // breath pillars, coloured by belly share
  const cyl = track(new THREE.CylinderGeometry(0.06, 0.06, 1, 16));
  const teal = new THREE.Color(0x3ddbb4), coral = new THREE.Color(0xff7a59);
  for (const b of g.breaths) {
    const mat = track(new THREE.MeshBasicMaterial({ color: coral.clone().lerp(teal, b.belly), transparent: true, opacity: b.catch ? 0.5 : 0.9 }));
    const m = new THREE.Mesh(cyl, mat);
    m.scale.y = b.h; m.position.set(b.x, b.h / 2, -0.8);
    world.add(m);
  }
  // ran-out beacons
  const sph = track(new THREE.SphereGeometry(0.11, 24, 16));
  const glow = track(new THREE.MeshBasicMaterial({ color: 0xff5a6e, transparent: true, opacity: 0.25 }));
  const beacons: THREE.Mesh[] = [];
  for (const r of g.ranOut) {
    const core = new THREE.Mesh(sph, redM); core.position.set(r.x, r.y + 0.12, 0.02);
    const halo = new THREE.Mesh(sph, glow); halo.position.copy(core.position); halo.scale.setScalar(2.4);
    world.add(core, halo); beacons.push(halo);
  }
  // playhead
  const headG = track(new THREE.PlaneGeometry(0.03, L.AIR_H * 1.25));
  const head = new THREE.Mesh(headG, track(new THREE.MeshBasicMaterial({ color: 0xfbf5e9, transparent: true, opacity: 0.85, side: THREE.DoubleSide })));
  head.position.y = L.AIR_H * 0.62; head.visible = false;
  world.add(head);

  // camera: orbit by dragging, slow drift when idle
  let yaw = -0.35, pitch = 0.32, dist = 11.5, dragging = false, lastX = 0, lastY = 0, idle = 0;
  const place = () => {
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, 0.9 + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(0, 0.8, 0);
  };
  const el = renderer.domElement;
  const down = (e: PointerEvent) => { dragging = true; lastX = e.clientX; lastY = e.clientY; el.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => {
    if (!dragging) return;
    yaw -= (e.clientX - lastX) * 0.006; pitch = Math.max(0.05, Math.min(1.2, pitch + (e.clientY - lastY) * 0.004));
    lastX = e.clientX; lastY = e.clientY; idle = 0;
  };
  const up = () => { dragging = false; };
  const wheel = (e: WheelEvent) => { e.preventDefault(); dist = Math.max(6, Math.min(20, dist + e.deltaY * 0.01)); idle = 0; };
  el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', wheel, { passive: false });

  const resize = () => {
    const r = host.getBoundingClientRect();
    renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false);
    el.style.width = '100%'; el.style.height = '100%';
    camera.aspect = Math.max(1, r.width) / Math.max(1, r.height);
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize); ro.observe(host);

  const clock = new THREE.Clock();
  let raf = 0;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    if (failed || document.hidden) return;
    const dt = clock.getDelta(), t = clock.elapsedTime;
    idle += dt;
    if (!dragging && idle > 2.5) yaw += dt * 0.06;
    place();
    for (const b of beacons) { const s = 2.2 + Math.sin(t * 3) * 0.5; b.scale.setScalar(s); }
    renderer.render(scene, camera);
  };
  frame();

  return {
    setNow(t) { head.visible = t != null; if (t != null) head.position.x = g.xOf(t); },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect();
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel);
      for (const d of disposables) d.dispose();
      renderer.dispose(); el.remove();
    },
  };
}
