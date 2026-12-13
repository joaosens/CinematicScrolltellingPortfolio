// @ts-check
/**
 * Stage2Experience — Etapa 2 Dimensional em Three.js + GLSL Viscous Blood Ink
 * - Um único WebGLRenderer compartilhado (3D Chain InstancedMesh [1 draw call] + Adaga 3D + Blood Ink GLSL).
 * - Corrente física alinhada por transporte paralelo (+Z tangente, passo 0.65, torção alternada 90°).
 * - Estações 2 e 3 travadas (Pin / Dwell) com composições alternadas, Vitrine Rotatória e Adaga interativa.
 * - Shader GLSL puro de sangue viscoso usando máscaras empacotadas lossless (blood-masks-a/b.webp).
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DEFAULT_ENV } from './envConfig.js?v=20261213-5';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const clamp01 = (v) => clamp(v, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (edge0, edge1, x) => {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
};
const easeOutPower3 = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutPower2 = (t) => {
  const c = clamp01(t);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
};

const FRAME_Y = Object.freeze({
  1: 0,
  2: -11,
  3: -23,
  4: -35,
  5: -47,
});

const CHAIN_LINK_STEP = 0.65;

const BLOOD_INK_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BLOOD_INK_FRAG = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uMasksA;
  uniform sampler2D uMasksB;
  uniform float uMaskIndex;
  uniform float uTime;
  uniform float uProgress;
  uniform vec2 uMouse;
  uniform float uHover;
  uniform float uRotation;
  uniform float uScale;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.53);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = rot * p * 2.02 + vec2(11.3, 6.7);
      a *= 0.5;
    }
    return v;
  }

  // Campo de altura contínuo de líquido viscoso pesado (ref viscous-liquid.mp4)
  float fluidHeight(vec2 uv) {
    float t = uTime * 0.24;
    vec2 p = uv * 3.1;
    vec2 q = vec2(
      fbm(p + vec2(t * 0.65, -t * 0.4)),
      fbm(p + vec2(-t * 0.45, t * 0.55) + vec2(5.2, 1.3))
    );
    float h = fbm(p + q * 1.9 + vec2(t * 0.25, t * 0.18));
    // Ondulação suave reativa ao ponteiro
    float distM = length(uv - uMouse);
    float ripple = sin(distM * 26.0 - uTime * 4.2) * exp(-distM * 7.5) * uHover * 0.14;
    return h + ripple;
  }

  float sampleMask(vec2 uv) {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
    vec4 mA = texture2D(uMasksA, uv);
    if (uMaskIndex < 0.5) return mA.r;
    if (uMaskIndex < 1.5) return mA.g;
    if (uMaskIndex < 2.5) return mA.b;
    if (uMaskIndex < 3.5) return mA.a;
    return texture2D(uMasksB, uv).r;
  }

  void main() {
    float p = clamp(uProgress, 0.0, 1.0);
    if (p <= 0.002) discard;

    // Rotação e escala em torno do centro do retângulo alvo
    vec2 centered = (vUv - 0.5) / max(0.25, uScale);
    float cs = cos(uRotation);
    float sn = sin(uRotation);
    vec2 rotUv = vec2(centered.x * cs - centered.y * sn, centered.x * sn + centered.y * cs) + 0.5;

    // Normais do fluido via diferenças finitas suaves
    float h = fluidHeight(vUv);
    vec2 eps = vec2(0.0045, 0.0);
    float hx = fluidHeight(vUv + eps.xy);
    float hy = fluidHeight(vUv + eps.yx);
    vec3 N = normalize(vec3((h - hx) * 7.5, (h - hy) * 7.5, 0.22));

    // Micro-distorção orgânica na UV da máscara para bordas vivas de tinta molhada
    vec2 warpedMaskUv = rotUv + N.xy * 0.008;
    float maskVal = sampleMask(warpedMaskUv);
    if (maskVal <= 0.015) discard;

    // Revelação orgânica (nasce no impacto central -> escorre aos respingos externos)
    float radial = length(rotUv - 0.5) * 1.45;
    float organicSpread = mix(0.0, 1.35, smoothstep(0.0, 0.85, p));
    float dissolveNoise = (h - 0.5) * 0.28 + maskVal * 0.45;
    float reveal = smoothstep(radial - 0.28, radial + 0.06, organicSpread + dissolveNoise) *
                   smoothstep(0.0, 0.22, p);

    float alpha = smoothstep(0.18, 0.72, maskVal) * reveal * 0.78;
    if (alpha <= 0.01) discard;

    // Paleta arterial realista (proibido neon): vales #160204 -> corpo #6E070F / #991B1B
    vec3 colValley = vec3(0.086, 0.008, 0.016);
    vec3 colMid = vec3(0.431, 0.027, 0.059);
    vec3 colRich = vec3(0.600, 0.106, 0.106);
    vec3 colHighlight = vec3(1.000, 0.894, 0.902);

    vec3 bodyCol = mix(colValley, colMid, smoothstep(0.18, 0.62, h));
    bodyCol = mix(bodyCol, colRich, smoothstep(0.55, 0.92, h));

    // Especular úmido estreito (pow 32) + leve Fresnel nas cristas das ondas
    vec3 L = normalize(vec3(-0.35, 0.62, 0.7));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 32.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.32;

    vec3 finalRgb = bodyCol + colHighlight * (spec * 0.62 + fresnel * smoothstep(0.45, 0.85, h));
    gl_FragColor = vec4(finalRgb, alpha);
  }
`;

export class Stage2Experience {
  /**
   * @param {{ env?: Record<string, any> }} [opts]
   */
  constructor({ env = DEFAULT_ENV } = {}) {
    this.env = env;

    this.sectionEl = document.getElementById('stage2-section');
    this.canvasEl = /** @type {HTMLCanvasElement | null} */ (document.getElementById('stage2-webgl'));
    this.hitboxEl = document.getElementById('stage2-dagger-hitbox');
    this.frameEls = {
      1: document.getElementById('stage2-f1'),
      2: document.getElementById('stage2-f2'),
      3: document.getElementById('stage2-f3'),
      4: document.getElementById('stage2-f4'),
      5: document.getElementById('stage2-f5'),
    };

    this.inkAnchors = Array.from(document.querySelectorAll('.blood-ink-anchor')).map((el) => ({
      el,
      frame: Number(el.getAttribute('data-ink-frame') || '2'),
      maskIndex: Number(el.getAttribute('data-ink-mask') || '0'),
      rotation: Number(el.getAttribute('data-ink-rot') || '0'),
      scale: Number(el.getAttribute('data-ink-scale') || '1'),
      progress: 0,
      hover: 0,
      hoverTarget: 0,
      mouseUv: new THREE.Vector2(0.5, 0.5),
      mesh: null,
      material: null,
    }));

    this.visible = false;
    this.initialized = false;
    this.disposed = false;

    this.width = window.innerWidth || 1;
    this.height = window.innerHeight || 1;

    /** @type {THREE.WebGLRenderer | null} */
    this.renderer = null;
    /** @type {THREE.Scene | null} */
    this.scene3d = null;
    /** @type {THREE.PerspectiveCamera | null} */
    this.camera3d = null;
    /** @type {THREE.Scene | null} */
    this.inkScene = null;
    /** @type {THREE.OrthographicCamera | null} */
    this.inkCamera = null;
    /** @type {THREE.Texture | null} */
    this.envMapTex = null;
    /** @type {THREE.PMREMGenerator | null} */
    this.pmremGen = null;

    /** @type {THREE.InstancedMesh | null} */
    this.chainMesh = null;
    this.chainMatrices = [];
    this.totalLinks = 0;
    this.revealedLinks = 0;
    this.lastScaledTipIdx = -1;

    /** @type {THREE.Group | null} */
    this.daggerPivot = null;
    this.daggerLoaded = false;
    this.daggerSide = 'left';
    this.daggerTargetOpacity = 0;
    this.daggerProgress = 0;
    this.daggerInteraction = {
      dragging: false,
      lastX: 0,
      lastY: 0,
      rotY: 0.42,
      rotX: 0.08,
      velY: 0,
      velX: 0,
    };

    /** @type {THREE.Texture | null} */
    this.masksTexA = null;
    /** @type {THREE.Texture | null} */
    this.masksTexB = null;
    this.texturesLoaded = false;

    this.currentProgress = 0;
    this.activeFrame = 1;
    this.pinned = false;
    this.elapsedTime = 0;
    this.mouseX = 0;
    this.mouseY = 0;
    this.inkProgressByFrame = { 2: 0, 3: 0, 4: 0, 5: 0 };

    this._dummyMatrix = new THREE.Matrix4();
    this._dummyQuat = new THREE.Quaternion();
    this._dummyPos = new THREE.Vector3();
    this._dummyScale = new THREE.Vector3();

    this.boundOnResize = () => this.resize();
    this.boundOnPointerDown = (e) => this.onPointerDown(e);
    this.boundOnPointerMove = (e) => this.onPointerMove(e);
    this.boundOnPointerUp = () => this.onPointerUp();
  }

  async init() {
    if (this.initialized || this.disposed || !this.canvasEl) return;
    this.initialized = true;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvasEl,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(dpr);
    renderer.setSize(this.width, this.height, false);
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    this.renderer = renderer;

    // Cena 3D principal (Corrente + Adaga)
    const scene3d = new THREE.Scene();
    const camera3d = new THREE.PerspectiveCamera(42, this.width / Math.max(1, this.height), 0.1, 140);
    camera3d.position.set(0, FRAME_Y[1], 11.5);
    this.scene3d = scene3d;
    this.camera3d = camera3d;

    // Ambiente PBR leve via PMREMGenerator + RoomEnvironment (descartando RoomEnvironment após bake)
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const pmremRT = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    this.pmremGen = pmrem;
    this.envMapTex = pmremRT.texture;
    scene3d.environment = this.envMapTex;
    scene3d.environmentIntensity = 0.85;

    // Iluminação de estúdio escuro: 1 Key suave + 2 Rim Lights (aço frio + carmesim quente)
    const keyLight = new THREE.DirectionalLight(0xdbe4f0, 0.85);
    keyLight.position.set(2.5, 6.0, 8.0);
    scene3d.add(keyLight);

    const rimSteel = new THREE.DirectionalLight(0xe2ecff, 2.7);
    rimSteel.position.set(-7.5, 4.5, -4.5);
    scene3d.add(rimSteel);

    const rimCrimson = new THREE.DirectionalLight(0xb91c1c, 2.3);
    rimCrimson.position.set(7.5, -2.5, -4.0);
    scene3d.add(rimCrimson);

    // Cena ortográfica de overlay para os planos GLSL de Blood Ink
    this.inkScene = new THREE.Scene();
    this.inkCamera = new THREE.OrthographicCamera(0, this.width, this.height, 0, -10, 10);

    this.registerListeners();

    await Promise.all([
      this.buildChainAndDagger(),
      this.buildBloodInkPlanes(),
    ]);

    this.resize();
    this.updateProgress(this.currentProgress);
  }

  registerListeners() {
    window.addEventListener('resize', this.boundOnResize, { passive: true });
    window.addEventListener('pointermove', this.boundOnPointerMove, { passive: true });
    window.addEventListener('pointerup', this.boundOnPointerUp, { passive: true });
    window.addEventListener('pointercancel', this.boundOnPointerUp, { passive: true });
    this.hitboxEl?.addEventListener('pointerdown', this.boundOnPointerDown);

    for (let i = 0; i < this.inkAnchors.length; i++) {
      const anchor = this.inkAnchors[i];
      anchor._onEnter = () => {
        anchor.hoverTarget = 1;
      };
      anchor._onLeave = () => {
        anchor.hoverTarget = 0;
      };
      anchor._onMove = (e) => {
        const r = anchor.el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          anchor.mouseUv.set(
            clamp01((e.clientX - r.left) / r.width),
            clamp01(1 - (e.clientY - r.top) / r.height)
          );
        }
      };
      anchor.el.addEventListener('pointerenter', anchor._onEnter, { passive: true });
      anchor.el.addEventListener('pointerleave', anchor._onLeave, { passive: true });
      anchor.el.addEventListener('pointermove', anchor._onMove, { passive: true });
    }
  }

  /**
   * @param {string} url
   * @param {GLTFLoader} loader
   */
  async loadGlb(url, loader) {
    const cache = /** @type {any} */ (window).__PRELOADED_GLB__;
    if (cache && cache[url]) {
      return new Promise((resolve, reject) => {
        loader.parse(cache[url], '', resolve, reject);
      });
    }
    return loader.loadAsync(url);
  }

  async buildChainAndDagger() {
    if (!this.scene3d || this.disposed) return;
    const loader = new GLTFLoader();

    const [chainGltf, daggerGltf] = await Promise.all([
      this.loadGlb('assets/3D/chain-link.glb', loader),
      this.loadGlb('assets/3D/thorfinn-dagger.glb', loader),
    ]);

    if (this.disposed) return;

    // 1. Extrai geometria/material do elo para InstancedMesh único (1 draw call)
    /** @type {THREE.Mesh | null} */
    let linkSourceMesh = null;
    chainGltf.scene.traverse((obj) => {
      if (!linkSourceMesh && /** @type {any} */ (obj).isMesh) {
        linkSourceMesh = /** @type {THREE.Mesh} */ (obj);
      }
    });

    if (linkSourceMesh) {
      const geo = linkSourceMesh.geometry;
      const mat = Array.isArray(linkSourceMesh.material)
        ? linkSourceMesh.material[0]
        : linkSourceMesh.material;
      if (mat && 'envMapIntensity' in mat) {
        /** @type {THREE.MeshStandardMaterial} */ (mat).envMapIntensity = 1.25;
      }

      // Curva 3D contínua atravessando Frames 1 -> 5
      const curve = new THREE.CatmullRomCurve3(
        [
          // Frame 1 (Abertura dimensional)
          new THREE.Vector3(-5.2, 4.2, -1.6),
          new THREE.Vector3(-0.9, 0.8, 0.35),
          new THREE.Vector3(4.2, -2.8, 0.1),
          // Viagem -> Frame 2 (abraça borda direita extrema e desce abaixo do painel)
          new THREE.Vector3(6.5, -7.2, -0.35),
          new THREE.Vector3(6.7, -11.2, 0.3),
          new THREE.Vector3(5.4, -14.8, 0.15),
          new THREE.Vector3(-2.4, -15.8, -0.2),
          // Viagem -> Frame 3 (entra pela borda esquerda extrema e curva abaixo do painel para a direita)
          new THREE.Vector3(-6.7, -19.8, -0.3),
          new THREE.Vector3(-6.6, -24.5, 0.25),
          new THREE.Vector3(-2.6, -27.0, 0.25),
          new THREE.Vector3(4.8, -27.5, -0.15),
          // Viagem -> Frame 4 (abraça direita e mergulha diagonal esquerda-inferior)
          new THREE.Vector3(6.2, -31.8, -0.25),
          new THREE.Vector3(5.8, -35.4, 0.35),
          new THREE.Vector3(-1.4, -38.6, 0.2),
          new THREE.Vector3(-5.6, -40.4, -0.2),
          // Frame 5 (corta diagonalmente topo-direito -> base-esquerda)
          new THREE.Vector3(6.6, -42.4, -0.1),
          new THREE.Vector3(0.0, -47.0, 0.4),
          new THREE.Vector3(-6.6, -51.8, -0.2),
        ],
        false,
        'catmullrom',
        0.45
      );

      const totalLength = curve.getLength();
      const count = Math.max(1, Math.floor(totalLength / CHAIN_LINK_STEP));
      const instMesh = new THREE.InstancedMesh(geo, mat, count);
      instMesh.castShadow = false;
      instMesh.receiveShadow = false;
      instMesh.frustumCulled = false;

      // Transporte paralelo para alinhar +Z local à tangente e alternar 90° por elo
      const localZ = new THREE.Vector3(0, 0, 1);
      const qAlign = new THREE.Quaternion();
      const qTwist = new THREE.Quaternion();
      const mat4 = new THREE.Matrix4();
      const pos = new THREE.Vector3();
      const tangent = new THREE.Vector3();
      const oneScale = new THREE.Vector3(1, 1, 1);

      let prevNormal = new THREE.Vector3(0, 1, 0);
      const orthoBinormal = new THREE.Vector3();
      const basisMat = new THREE.Matrix4();
      const rotXVec = new THREE.Vector3();

      this.chainMatrices = [];
      for (let i = 0; i < count; i++) {
        const u = clamp01((i * CHAIN_LINK_STEP) / totalLength);
        curve.getPointAt(u, pos);
        curve.getTangentAt(u, tangent).normalize();

        // Projeta prevNormal perpendicular à tangente para evitar giros bruscos (Bishop frame)
        rotXVec.copy(prevNormal).addScaledVector(tangent, -prevNormal.dot(tangent));
        if (rotXVec.lengthSq() < 1e-6) {
          rotXVec.set(1, 0, 0).cross(tangent);
        }
        rotXVec.normalize();
        orthoBinormal.crossVectors(tangent, rotXVec).normalize();
        prevNormal.copy(rotXVec);

        basisMat.makeBasis(rotXVec, orthoBinormal, tangent);
        qAlign.setFromRotationMatrix(basisMat);

        qTwist.setFromAxisAngle(localZ, i % 2 === 0 ? 0 : Math.PI * 0.5);
        qAlign.multiply(qTwist);

        mat4.compose(pos, qAlign, oneScale);
        this.chainMatrices.push(mat4.clone());
        instMesh.setMatrixAt(i, mat4);
      }

      instMesh.count = 0;
      instMesh.instanceMatrix.needsUpdate = true;
      this.chainMesh = instMesh;
      this.totalLinks = count;
      this.scene3d.add(instMesh);
    }

    // 2. Monta Adaga 3D no pivô nativo (0,0,0) da guarda
    const daggerPivot = new THREE.Group();
    daggerPivot.visible = false;

    const daggerRoot = daggerGltf.scene;
    daggerRoot.scale.setScalar(4.45);
    daggerRoot.traverse((obj) => {
      if (/** @type {any} */ (obj).isMesh) {
        const mesh = /** @type {THREE.Mesh} */ (obj);
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (m && 'envMapIntensity' in m) {
          /** @type {THREE.MeshStandardMaterial} */ (m).envMapIntensity = 1.35;
        }
      }
    });

    daggerPivot.add(daggerRoot);
    this.daggerPivot = daggerPivot;
    this.daggerLoaded = true;
    this.scene3d.add(daggerPivot);
  }

  async buildBloodInkPlanes() {
    if (!this.inkScene || this.disposed) return;
    const loader = new THREE.TextureLoader();

    const loadTex = (url) =>
      new Promise((resolve, reject) => {
        loader.load(
          url,
          (tex) => {
            tex.premultiplyAlpha = false;
            tex.colorSpace = THREE.NoColorSpace;
            tex.wrapS = THREE.ClampToEdgeWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.needsUpdate = true;
            resolve(tex);
          },
          undefined,
          reject
        );
      });

    const [texA, texB] = await Promise.all([
      loadTex('public/textures/blood-masks-a.webp'),
      loadTex('public/textures/blood-masks-b.webp'),
    ]);

    if (this.disposed) {
      texA.dispose();
      texB.dispose();
      return;
    }

    this.masksTexA = texA;
    this.masksTexB = texB;
    this.texturesLoaded = true;

    const sharedGeo = new THREE.PlaneGeometry(1, 1);
    this._inkSharedGeo = sharedGeo;

    for (let i = 0; i < this.inkAnchors.length; i++) {
      const anchor = this.inkAnchors[i];
      const mat = new THREE.ShaderMaterial({
        vertexShader: BLOOD_INK_VERT,
        fragmentShader: BLOOD_INK_FRAG,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uMasksA: { value: texA },
          uMasksB: { value: texB },
          uMaskIndex: { value: anchor.maskIndex },
          uTime: { value: 0 },
          uProgress: { value: 0 },
          uMouse: { value: anchor.mouseUv },
          uHover: { value: 0 },
          uRotation: { value: anchor.rotation },
          uScale: { value: anchor.scale },
        },
      });
      const mesh = new THREE.Mesh(sharedGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      anchor.material = mat;
      anchor.mesh = mesh;
      this.inkScene.add(mesh);
    }
  }

  /**
   * @param {boolean} isVis
   */
  setVisible(isVis) {
    const next = Boolean(isVis);
    if (this.visible === next) return;
    this.visible = next;

    if (this.sectionEl) {
      this.sectionEl.style.visibility = next ? 'visible' : 'hidden';
      this.sectionEl.style.opacity = next ? '1' : '0';
      this.sectionEl.classList.toggle('is-visible', next);
    }
    if (!next && this.hitboxEl) {
      this.hitboxEl.classList.remove('is-active', 'is-dragging');
    }
  }

  /**
   * Orquestra progressão dimensional determinística e reversível (Frames 1..5).
   * @param {number} pStage2
   */
  updateProgress(pStage2) {
    const p = clamp01(pStage2);
    this.currentProgress = p;
    this.pinned = false;

    let camY = FRAME_Y[1];
    let chainFrac = 0;
    let frameOpacities = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let showDagger = false;
    let daggerSide = 'left';
    let daggerReveal = 0;
    let f2Stage = { showcase: 0, editorial: 0, ink: 0 };
    let f3Stage = { showcase: 0, editorial: 0, ink: 0 };
    let f4Stage = { showcase: 0, editorial: 0, ink: 0 };
    let f5Stage = { showcase: 0, editorial: 0, ink: 0 };

    if (p < 0.14) {
      // Frame 1: Abertura Dimensional (0.00 -> 0.14)
      const t = clamp01(p / 0.14);
      this.activeFrame = 1;
      camY = FRAME_Y[1];
      chainFrac = lerp(0.02, 0.22, easeOutPower3(t));
      frameOpacities[1] = smoothstep(0.04, 0.25, t) * (1 - smoothstep(0.8, 1.0, t));
    } else if (p < 0.22) {
      // Viagem 1 -> 2
      const t = (p - 0.14) / 0.08;
      this.activeFrame = 2;
      camY = lerp(FRAME_Y[1], FRAME_Y[2], easeInOutPower2(t));
      chainFrac = lerp(0.22, 0.38, t);
      frameOpacities[2] = smoothstep(0.65, 1.0, t);
    } else if (p < 0.44) {
      // Frame 2 (Estação Travada — Projeto 1): Adaga Esquerda | Vitrine + Blood Ink Direita
      const s = clamp01((p - 0.22) / 0.22);
      this.activeFrame = 2;
      this.pinned = true;
      camY = FRAME_Y[2];
      chainFrac = lerp(0.38, 0.5, s);
      frameOpacities[2] = 1 - smoothstep(0.9, 1.0, s);

      showDagger = true;
      daggerSide = 'left';
      daggerReveal = smoothstep(0.0, 0.32, s) * (1 - smoothstep(0.88, 1.0, s));
      f2Stage.showcase = smoothstep(0.2, 0.54, s);
      f2Stage.editorial = smoothstep(0.42, 0.72, s);
      f2Stage.ink = smoothstep(0.48, 0.86, s);
    } else if (p < 0.52) {
      // Viagem 2 -> 3
      const t = (p - 0.44) / 0.08;
      this.activeFrame = 3;
      camY = lerp(FRAME_Y[2], FRAME_Y[3], easeInOutPower2(t));
      chainFrac = lerp(0.5, 0.64, t);
      frameOpacities[3] = smoothstep(0.65, 1.0, t);
    } else if (p < 0.74) {
      // Frame 3 (Estação Travada — Projeto 2): Vitrine + Blood Ink Esquerda | Adaga Direita
      const s = clamp01((p - 0.52) / 0.22);
      this.activeFrame = 3;
      this.pinned = true;
      camY = FRAME_Y[3];
      chainFrac = lerp(0.64, 0.76, s);
      frameOpacities[3] = 1 - smoothstep(0.9, 1.0, s);

      showDagger = true;
      daggerSide = 'right';
      daggerReveal = smoothstep(0.0, 0.32, s) * (1 - smoothstep(0.88, 1.0, s));
      f3Stage.showcase = smoothstep(0.2, 0.54, s);
      f3Stage.editorial = smoothstep(0.42, 0.72, s);
      f3Stage.ink = smoothstep(0.48, 0.86, s);
    } else if (p < 0.88) {
      // Viagem 3 -> 4 + Frame 4 (Estação 3)
      const t = clamp01((p - 0.74) / 0.14);
      this.activeFrame = 4;
      const moveFrac = smoothstep(0.0, 0.45, t);
      camY = lerp(FRAME_Y[3], FRAME_Y[4], easeInOutPower2(moveFrac));
      chainFrac = lerp(0.76, 0.9, t);
      frameOpacities[4] = smoothstep(0.28, 0.52, t) * (1 - smoothstep(0.86, 1.0, t));
      f4Stage.showcase = smoothstep(0.28, 0.62, t);
      f4Stage.editorial = smoothstep(0.4, 0.72, t);
      f4Stage.ink = smoothstep(0.46, 0.82, t);
    } else {
      // Viagem 4 -> 5 + Frame 5 (Encerramento Diagonal)
      const t = clamp01((p - 0.88) / 0.12);
      this.activeFrame = 5;
      const moveFrac = smoothstep(0.0, 0.48, t);
      camY = lerp(FRAME_Y[4], FRAME_Y[5], easeInOutPower2(moveFrac));
      chainFrac = lerp(0.9, 1.0, easeOutPower3(t));
      frameOpacities[5] = smoothstep(0.25, 0.52, t);
      f5Stage.showcase = smoothstep(0.25, 0.65, t);
      f5Stage.editorial = smoothstep(0.35, 0.75, t);
      f5Stage.ink = smoothstep(0.42, 0.88, t);
    }

    if (this.camera3d) {
      this.camera3d.position.y = camY;
    }

    this.updateChainReveal(chainFrac);

    this.daggerSide = daggerSide;
    this.daggerProgress = showDagger ? daggerReveal : 0;
    this.updateDaggerPlacement(camY);

    if (this.hitboxEl) {
      const canDrag = this.visible && showDagger && daggerReveal > 0.35;
      this.hitboxEl.classList.toggle('is-active', canDrag);
      this.hitboxEl.classList.toggle('stage2-dagger-hitbox--left', daggerSide === 'left');
      this.hitboxEl.classList.toggle('stage2-dagger-hitbox--right', daggerSide === 'right');
    }

    this.inkProgressByFrame[2] = f2Stage.ink;
    this.inkProgressByFrame[3] = f3Stage.ink;
    this.inkProgressByFrame[4] = f4Stage.ink;
    this.inkProgressByFrame[5] = f5Stage.ink;

    this.applyFrameDomState(1, frameOpacities[1], null);
    this.applyFrameDomState(2, frameOpacities[2], f2Stage);
    this.applyFrameDomState(3, frameOpacities[3], f3Stage);
    this.applyFrameDomState(4, frameOpacities[4], f4Stage);
    this.applyFrameDomState(5, frameOpacities[5], f5Stage);
  }

  /**
   * @param {number} frac
   */
  updateChainReveal(frac) {
    if (!this.chainMesh || !this.totalLinks) return;
    const exact = clamp(frac, 0, 1) * this.totalLinks;
    const revealed = Math.min(this.totalLinks, Math.ceil(exact));
    const tipFrac = exact - Math.floor(exact);

    if (
      this.lastScaledTipIdx >= 0 &&
      this.lastScaledTipIdx !== revealed - 1 &&
      this.chainMatrices[this.lastScaledTipIdx]
    ) {
      this.chainMesh.setMatrixAt(this.lastScaledTipIdx, this.chainMatrices[this.lastScaledTipIdx]);
      this.lastScaledTipIdx = -1;
    }

    if (revealed > 0) {
      const tipIdx = revealed - 1;
      const baseMat = this.chainMatrices[tipIdx];
      if (baseMat) {
        const s =
          tipIdx === this.totalLinks - 1 && exact >= this.totalLinks - 0.05
            ? 1.0
            : lerp(0.35, 1.0, tipFrac || 1.0);
        baseMat.decompose(this._dummyPos, this._dummyQuat, this._dummyScale);
        this._dummyScale.multiplyScalar(s);
        this._dummyMatrix.compose(this._dummyPos, this._dummyQuat, this._dummyScale);
        this.chainMesh.setMatrixAt(tipIdx, this._dummyMatrix);
        this.lastScaledTipIdx = tipIdx;
      }
    }

    this.chainMesh.count = revealed;
    this.chainMesh.instanceMatrix.needsUpdate = true;
    this.revealedLinks = revealed;
  }

  /**
   * @param {number} camY
   */
  updateDaggerPlacement(camY) {
    if (!this.daggerPivot || !this.daggerLoaded) return;
    const rev = this.daggerProgress;
    if (rev <= 0.01) {
      this.daggerPivot.visible = false;
      return;
    }

    this.daggerPivot.visible = true;
    const isPortrait = window.innerWidth <= 768 || window.innerHeight > window.innerWidth;
    const targetX = isPortrait ? 0 : this.daggerSide === 'left' ? -2.75 : 2.75;
    const targetY = (isPortrait ? camY + 1.55 : camY - 0.25) - (1 - rev) * 1.4;
    const targetZ = lerp(-2.5, 0.9, rev);
    this.daggerPivot.position.set(targetX, targetY, targetZ);
    const s = (isPortrait ? 0.72 : 1.0) * lerp(0.75, 1.0, rev);
    this.daggerPivot.scale.setScalar(s);
  }

  /**
   * @param {1 | 2 | 3 | 4 | 5} idx
   * @param {number} opacity
   * @param {{ showcase: number, editorial: number, ink: number } | null} sub
   */
  applyFrameDomState(idx, opacity, sub) {
    const el = this.frameEls[idx];
    if (!el) return;

    const vis = opacity > 0.01;
    el.style.visibility = vis ? 'visible' : 'hidden';
    el.style.opacity = opacity.toFixed(3);
    el.classList.toggle('is-active', opacity > 0.35);

    if (!sub || !vis) return;

    const showcases = el.querySelectorAll('.rotary-showcase');
    showcases.forEach((sc) => {
      const s = sub.showcase;
      /** @type {HTMLElement} */ (sc).style.opacity = s.toFixed(3);
      /** @type {HTMLElement} */ (sc).style.transform = `translate3d(0, ${((1 - s) * 28).toFixed(1)}px, 0) scale(${lerp(0.86, 1.0, s).toFixed(4)})`;
    });

    const eds = el.querySelectorAll('.stage2-editorial');
    eds.forEach((ed) => {
      const e = sub.editorial;
      /** @type {HTMLElement} */ (ed).style.opacity = e.toFixed(3);
      /** @type {HTMLElement} */ (ed).style.transform = `translate3d(0, ${((1 - e) * 32).toFixed(1)}px, 0)`;
    });
  }

  onPointerDown(e) {
    if (!this.visible) return;
    this.daggerInteraction.dragging = true;
    this.daggerInteraction.lastX = e.clientX;
    this.daggerInteraction.lastY = e.clientY;
    this.hitboxEl?.classList.add('is-dragging');
  }

  onPointerMove(e) {
    if (!this.daggerInteraction.dragging) return;
    const dx = e.clientX - this.daggerInteraction.lastX;
    const dy = e.clientY - this.daggerInteraction.lastY;
    this.daggerInteraction.lastX = e.clientX;
    this.daggerInteraction.lastY = e.clientY;

    this.daggerInteraction.velY = dx * 0.055;
    this.daggerInteraction.velX = dy * 0.032;
    this.daggerInteraction.rotY += dx * 0.0085;
    this.daggerInteraction.rotX = clamp(this.daggerInteraction.rotX + dy * 0.005, -0.55, 0.55);
  }

  onPointerUp() {
    if (!this.daggerInteraction.dragging) return;
    this.daggerInteraction.dragging = false;
    this.hitboxEl?.classList.remove('is-dragging');
  }

  syncInkPlanes(dt) {
    if (!this.inkScene || !this.texturesLoaded) return;

    for (let i = 0; i < this.inkAnchors.length; i++) {
      const a = this.inkAnchors[i];
      if (!a.mesh || !a.material) continue;

      const frameEl = this.frameEls[a.frame];
      const frameAlpha = frameEl ? parseFloat(getComputedStyle(frameEl).opacity || '0') : 0;
      const targetProgress = (this.inkProgressByFrame[a.frame] || 0) * frameAlpha;

      a.hover += (a.hoverTarget - a.hover) * (1 - Math.exp(-8.0 * dt));
      a.progress = targetProgress;

      if (targetProgress <= 0.01) {
        a.mesh.visible = false;
        continue;
      }

      const rect = a.el.getBoundingClientRect();
      if (rect.width <= 2 || rect.height <= 2) {
        a.mesh.visible = false;
        continue;
      }

      a.mesh.visible = true;
      a.mesh.position.set(rect.left + rect.width * 0.5, this.height - (rect.top + rect.height * 0.5), 0);
      a.mesh.scale.set(rect.width, rect.height, 1);

      const u = a.material.uniforms;
      u.uTime.value = this.elapsedTime;
      u.uProgress.value = targetProgress;
      u.uHover.value = a.hover;
    }
  }

  /**
   * Atualiza física da adaga (inércia/damping + idle breathing), shader de sangue e renderiza em 1 passo.
   * Quando Stage 2 está oculta, não consome GPU.
   * @param {number} dt
   * @param {number} [mouseX=0]
   * @param {number} [mouseY=0]
   */
  tick(dt, mouseX = 0, mouseY = 0) {
    if (this.disposed || !this.visible || !this.renderer || !this.scene3d || !this.camera3d) return;

    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    this.elapsedTime += safeDt;
    this.mouseX = mouseX;
    this.mouseY = mouseY;

    if (this.daggerPivot && this.daggerPivot.visible) {
      const d = this.daggerInteraction;
      if (!d.dragging) {
        d.rotY += d.velY * safeDt * 12.0;
        d.rotX = clamp(d.rotX + d.velX * safeDt * 10.0, -0.55, 0.55);
        const damp = Math.exp(-4.2 * safeDt);
        d.velY *= damp;
        d.velX *= damp;
      }

      const idleBreathY = Math.sin(this.elapsedTime * 1.1) * 0.06;
      const idleTiltZ = Math.sin(this.elapsedTime * 0.75) * 0.035;
      this.daggerPivot.rotation.set(
        d.rotX + mouseY * 0.14,
        d.rotY + mouseX * 0.22 + idleBreathY,
        idleTiltZ
      );
    }

    this.syncInkPlanes(safeDt);

    this.renderer.info.reset();
    this.renderer.clear();
    this.renderer.render(this.scene3d, this.camera3d);
    if (this.inkScene && this.inkCamera) {
      this.renderer.clearDepth();
      this.renderer.render(this.inkScene, this.inkCamera);
    }
  }

  resize() {
    this.width = window.innerWidth || 1;
    this.height = window.innerHeight || 1;

    if (this.renderer) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.setSize(this.width, this.height, false);
    }
    if (this.camera3d) {
      this.camera3d.aspect = this.width / Math.max(1, this.height);
      this.camera3d.updateProjectionMatrix();
    }
    if (this.inkCamera) {
      this.inkCamera.left = 0;
      this.inkCamera.right = this.width;
      this.inkCamera.top = this.height;
      this.inkCamera.bottom = 0;
      this.inkCamera.updateProjectionMatrix();
    }
    if (this.daggerLoaded && this.camera3d) {
      this.updateDaggerPlacement(this.camera3d.position.y);
    }
  }

  getDebugState() {
    let activeInkPlanes = 0;
    for (let i = 0; i < this.inkAnchors.length; i++) {
      if (this.inkAnchors[i].mesh?.visible) activeInkPlanes += 1;
    }

    return {
      initialized: this.initialized,
      visible: this.visible,
      activeFrame: this.activeFrame,
      pinned: this.pinned,
      cameraY: this.camera3d ? Number(this.camera3d.position.y.toFixed(2)) : null,
      revealedLinks: this.revealedLinks,
      totalLinks: this.totalLinks,
      daggerLoaded: this.daggerLoaded,
      daggerVisible: Boolean(this.daggerPivot?.visible),
      daggerSide: this.daggerSide,
      daggerRotY: Number(this.daggerInteraction.rotY.toFixed(3)),
      activeInkPlanes,
      texturesLoaded: this.texturesLoaded,
      drawCalls: this.renderer ? this.renderer.info.render.calls : 0,
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;

    window.removeEventListener('resize', this.boundOnResize);
    window.removeEventListener('pointermove', this.boundOnPointerMove);
    window.removeEventListener('pointerup', this.boundOnPointerUp);
    window.removeEventListener('pointercancel', this.boundOnPointerUp);
    this.hitboxEl?.removeEventListener('pointerdown', this.boundOnPointerDown);

    for (let i = 0; i < this.inkAnchors.length; i++) {
      const a = this.inkAnchors[i];
      if (a._onEnter) a.el.removeEventListener('pointerenter', a._onEnter);
      if (a._onLeave) a.el.removeEventListener('pointerleave', a._onLeave);
      if (a._onMove) a.el.removeEventListener('pointermove', a._onMove);
      a.material?.dispose();
    }

    this._inkSharedGeo?.dispose();
    this.masksTexA?.dispose();
    this.masksTexB?.dispose();
    this.envMapTex?.dispose();
    this.pmremGen?.dispose();

    this.scene3d?.traverse((obj) => {
      if (/** @type {any} */ (obj).isMesh) {
        const mesh = /** @type {THREE.Mesh} */ (obj);
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m?.dispose());
      }
    });

    this.renderer?.dispose();
    this.renderer = null;
    this.scene3d = null;
    this.inkScene = null;
  }
}
