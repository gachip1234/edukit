/** Cô Mai Linh 3D (three.js + three-vrm), nền trong suốt, nhẹ cho điện thoại. Tải lười bằng import(). */
import { AmbientLight, DirectionalLight, MathUtils, Object3D, PerspectiveCamera, SRGBColorSpace, Scene, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm';

export interface Avatar {
  ready: Promise<void>;
  wave(sec?: number): void;
  nod(): void;
  talk(on: boolean): void;
  level(v: number): void;
  mood(v: number): void;
  pause(on: boolean): void;
  dispose(): void;
}

export const MODEL_URL = `${import.meta.env.BASE_URL}models/co-mai-linh.glb`;

export function createAvatar(canvas: HTMLCanvasElement, onProgress?: (loaded: number, total: number) => void): Avatar {
  const lowPower = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 700;
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: !lowPower, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2));
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 0.1, 20);
  const look = new Object3D();
  scene.add(look);
  const key = new DirectionalLight(0xffffff, 2.2);
  key.position.set(0.6, 1.6, 1.4);
  scene.add(key, new AmbientLight(0xffffff, 0.9));

  let vrm: VRM | null = null;
  let disposed = false;
  let last = performance.now();
  const tick = () => {
    const n = performance.now();
    const d = (n - last) / 1000;
    last = n;
    return d;
  };
  const s = { talking: false, level: 0, target: 0, wave: 0, waveTime: 0, nod: 0, blinkAt: 1.5, blink: 0, mood: 0.15, t: 0, paused: false, hidden: false, fx: 0, fy: 0 };

  function frame() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Khung đầu và vai; khung cao thì thấy thêm thân
    const tall = h / w > 1.1;
    camera.fov = tall ? 26 : 22;
    camera.position.set(0, tall ? 1.28 : 1.36, tall ? 2.05 : 1.75);
    camera.lookAt(0, tall ? 1.2 : 1.32, 0);
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(frame);
  ro.observe(canvas);

  const loader = new GLTFLoader();
  loader.register((p) => new VRMLoaderPlugin(p));
  const ready = new Promise<void>((resolve, reject) => {
    loader.load(
      MODEL_URL,
      (gltf) => {
        if (disposed) return;
        vrm = gltf.userData.vrm as VRM;
        VRMUtils.removeUnnecessaryVertices(gltf.scene);
        VRMUtils.combineSkeletons(gltf.scene);
        vrm.scene.traverse((o) => {
          o.frustumCulled = false;
        });
        scene.add(vrm.scene);
        if (vrm.lookAt) vrm.lookAt.target = look;
        frame();
        resolve();
      },
      (e) => onProgress?.(e.loaded, e.total),
      reject,
    );
  });

  const bone = (n: Parameters<VRM['humanoid']['getNormalizedBoneNode']>[0]) => vrm?.humanoid.getNormalizedBoneNode(n) ?? null;
  const ex = (n: string, v: number) => {
    const m = vrm?.expressionManager;
    if (m?.getExpression(n)) m.setValue(n, v);
  };

  function pose() {
    const t = s.t;
    const breathe = Math.sin(t * 1.6);
    const sway = Math.sin(t * 0.5);
    bone('leftUpperArm')?.rotation.set(0.1, 0, -1.22 + breathe * 0.02);
    bone('leftLowerArm')?.rotation.set(0, -0.35, 0);
    bone('leftHand')?.rotation.set(0, 0, 0.1);
    // Tay phải: để xuôi hoặc vẫy chào
    const w = s.wave;
    bone('rightUpperArm')?.rotation.set(0.1 * (1 - w), 0, MathUtils.lerp(1.22, 0.2, w) - breathe * 0.02);
    bone('rightLowerArm')?.rotation.set(0, MathUtils.lerp(0.35, 0.1, w), MathUtils.lerp(0, -1.7 + Math.sin(t * 9) * 0.35, w));
    bone('rightHand')?.rotation.set(0, 0, MathUtils.lerp(-0.1, 0.15, w));
    bone('spine')?.rotation.set(breathe * 0.01, sway * 0.03, sway * 0.015);
    bone('chest')?.rotation.set(breathe * 0.015, 0, 0);
    const bob = s.talking ? Math.sin(t * 5.3) * 0.025 * s.level : 0;
    bone('neck')?.rotation.set(bob + s.nod * 0.18, 0, 0);
    bone('head')?.rotation.set(Math.sin(t * 0.8) * 0.02, Math.sin(t * 0.37) * 0.05, Math.sin(t * 0.6) * 0.03 + (s.talking ? 0.03 : 0));
  }

  function face(dt: number) {
    s.blinkAt -= dt;
    if (s.blinkAt <= 0) {
      s.blink = 1;
      s.blinkAt = 2.2 + Math.random() * 3.2;
    }
    const bv = s.blink > 0 ? Math.sin((1 - s.blink) * Math.PI) : 0;
    s.blink = Math.max(0, s.blink - dt * 7);
    ex('blink', bv);
    // Miệng theo âm lượng giọng nói
    s.level += (s.target - s.level) * Math.min(1, dt * 18);
    const lv = s.talking ? s.level : s.level * 0.85;
    ex('aa', MathUtils.clamp(lv * 0.9, 0, 0.85));
    ex('oh', MathUtils.clamp(lv * 0.35 * (0.5 + 0.5 * Math.sin(s.t * 7.1)), 0, 0.4));
    ex('ih', MathUtils.clamp(lv * 0.25 * (0.5 + 0.5 * Math.cos(s.t * 5.3)), 0, 0.3));
    ex('happy', MathUtils.clamp(s.mood * (1 - bv), 0, 1));
    ex('relaxed', 0.1);
  }

  let raf = 0;
  function loop() {
    raf = requestAnimationFrame(loop);
    if (s.paused || s.hidden) return;
    const dt = Math.min(tick(), 0.05);
    s.t += dt;
    if (s.waveTime > 0) {
      s.waveTime -= dt;
      s.wave = Math.min(1, s.wave + dt * 3);
    } else s.wave = Math.max(0, s.wave - dt * 2.5);
    s.nod *= Math.pow(0.02, dt);
    look.position.set(camera.position.x + s.fx * 0.4, camera.position.y + s.fy * 0.25, camera.position.z);
    if (vrm) {
      pose();
      face(dt);
      vrm.update(dt);
    }
    renderer.render(scene, camera);
  }
  loop();

  const onVis = () => {
    s.hidden = document.hidden;
    tick();
  };
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    s.fx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    s.fy = -((e.clientY - r.top) / r.height - 0.5) * 2;
  };
  document.addEventListener('visibilitychange', onVis);
  canvas.addEventListener('pointermove', onMove);

  let moodTimer = 0;
  return {
    ready,
    wave(sec = 2.2) {
      s.waveTime = sec;
      s.mood = 0.6;
      clearTimeout(moodTimer);
      moodTimer = window.setTimeout(() => (s.mood = 0.15), sec * 1000 + 400);
    },
    nod() {
      s.nod = 1;
    },
    talk(on) {
      s.talking = on;
      if (!on) s.target = 0;
    },
    level(v) {
      s.target = MathUtils.clamp(v, 0, 1);
    },
    mood(v) {
      s.mood = v;
    },
    pause(on) {
      s.paused = on;
      tick();
      if (!on) frame();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('pointermove', onMove);
      if (vrm) VRMUtils.deepDispose(vrm.scene);
      renderer.dispose();
    },
  };
}
