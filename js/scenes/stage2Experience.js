// @ts-check
/**
 * Stage2Experience — Etapa 2 Chiaroscuro em Three.js (Trilho Triplo + Frustum + Parallel Transport + Blood Ink)
 * - Único WebGLRenderer compartilhado (Pass 1: Névoa GLSL Obsidiana/Carmesim; Pass 2: Corrente InstancedMesh [1 draw call] + Adaga 3D; Pass 3: Blood Ink GLSL).
 * - Studio Environment escuro customizado via PMREMGenerator (sem RoomEnvironment claro).
 * - Trilho triplo coordenado (chainCurve, cameraPosCurve, cameraTargetCurve) calibrado pelo Frustum (FOV 42° base, Z=12.5).
 * - Orientação da corrente via Parallel Transport (Quaternion.setFromUnitVectors, zero gimbal flip), passo uniforme 0.65 * linkScale e torção alternada 90°.
 * - Banking sutil (±2.5°), respiração de FOV (42° -> 45°), micro-parallax de mouse, easing fluido nos 4 últimos elos e oscilação amortecida de peso.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DEFAULT_ENV } from '../config/envConfig.js?v=20261213-10';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const clamp01 = (v) => clamp(v, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (edge0, edge1, x) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};
const easeOutPower3 = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(t)));
const easeInOutPower2 = (t) => {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) * 0.5;
};

const INK_QUAD_PAD = 1.75;

const FRAME_Y = Object.freeze({
  1: 0,
  2: -18,
  3: -36,
  4: -54,
  5: -72,
});

const CAM_BASE_Z = 12.5;
const BASE_FOV_DEG = 42;
const FLIGHT_FOV_DEG = 45;
const REF_ASPECT = 16 / 9;
const TAN_HALF_BASE_FOV = Math.tan(THREE.MathUtils.degToRad(BASE_FOV_DEG * 0.5));
const MAX_BANK_RAD = THREE.MathUtils.degToRad(2.5);

const CHAIN_LINK_SCALE = 2.05;
const CHAIN_LINK_STEP = 0.65 * CHAIN_LINK_SCALE;
const TONE_MAPPING_EXPOSURE = 0.94;

/**
 * Converte coordenadas normalizadas de tela (NDC -1..+1) em posição 3D exata à distância dz da câmera base.
 * @param {number} stationY
 * @param {number} ndcX
 * @param {number} ndcY
 * @param {number} dz
 */
function ndcToWorld(stationY, ndcX, ndcY, dz) {
  const halfH = dz * TAN_HALF_BASE_FOV;
  const halfW = halfH * REF_ASPECT;
  return new THREE.Vector3(ndcX * halfW, stationY + ndcY * halfH, CAM_BASE_Z - dz);
}

// Pass 1: Quad atmosférico em GLSL puro (Obsidiana + Névoa fBm Carmesim + Silhueta Horizonte + Grão 35mm)
const ATMOSPHERE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const ATMOSPHERE_FRAG = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uCrimsonFocus;
  uniform vec2 uSecondaryFocus;
  uniform float uHorizonStrength;
  uniform float uAtmosphereIntensity;
  uniform float uBgReveal;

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
      p = rot * p * 2.02 + vec2(7.3, 4.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float aspect = uResolution.x / max(1.0, uResolution.y);
    vec2 aspectUv = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);

    // Base obsidiana (#040406 -> #070609)
    vec3 colObsidianTop = vec3(0.016, 0.016, 0.024);
    vec3 colObsidianLow = vec3(0.028, 0.024, 0.035);
    vec3 col = mix(colObsidianLow, colObsidianTop, smoothstep(0.0, 0.88, vUv.y));

    // Fumaça volumétrica lenta tingida por carmesim escuro (#3B0408 -> #7F0D14)
    float t = uTime * 0.045;
    vec2 q = vec2(
      fbm(aspectUv * 1.45 + vec2(t, -t * 0.6)),
      fbm(aspectUv * 1.35 + vec2(-t * 0.5, t * 0.8) + vec2(3.7, 2.1))
    );
    float mist = fbm(aspectUv * 1.85 + q * 1.35 + vec2(t * 0.4, 0.0));
    mist = smoothstep(0.22, 0.84, mist);

    float horizonBand = exp(-max(0.0, vUv.y - 0.04) * 4.2) * uHorizonStrength;
    float horizonSide = smoothstep(-0.3, 0.95, vUv.x) * 0.42 + 0.58;

    vec2 d1 = (vUv - uCrimsonFocus) * vec2(aspect, 1.0);
    float bloom1 = exp(-dot(d1, d1) * 3.0);

    vec2 d2 = (vUv - uSecondaryFocus) * vec2(aspect, 1.0);
    float bloom2 = exp(-dot(d2, d2) * 3.6) * 0.72;

    vec3 crimsonDark = vec3(0.231, 0.016, 0.031);   // #3B0408
    vec3 crimsonGlow = vec3(0.498, 0.051, 0.078);   // #7F0D14
    vec3 crimsonEdge = vec3(0.659, 0.075, 0.106);   // #A8131B

    float cloudEnergy = mist * (0.20 + horizonBand * horizonSide * 1.15 + bloom1 * 0.94 + bloom2 * 0.80);
    vec3 fogTint = mix(crimsonDark, crimsonGlow, smoothstep(0.15, 0.75, cloudEnergy));
    fogTint = mix(fogTint, crimsonEdge, smoothstep(0.68, 1.25, cloudEnergy) * 0.55);

    col += fogTint * cloudEnergy * 0.78 * uAtmosphereIntensity;

    // Silhueta escura orgânica na borda inferior com rim carmesim
    float ridgeN = noise(vec2(vUv.x * 5.5 + 1.2, 0.35)) * 0.052 +
                   noise(vec2(vUv.x * 16.0, 2.8)) * 0.016;
    float ridgeY = 0.055 + ridgeN;
    float terrainMask = 1.0 - smoothstep(ridgeY - 0.012, ridgeY + 0.012, vUv.y);
    float ridgeRim = exp(-abs(vUv.y - ridgeY) * 95.0) * (0.4 + 0.6 * uHorizonStrength);
    col = mix(col, vec3(0.012, 0.008, 0.010), terrainMask * 0.92 * min(1.0, uAtmosphereIntensity * 1.3));
    col += crimsonEdge * ridgeRim * 0.36 * uAtmosphereIntensity;

    // Vinheta cinematográfica + grão 35mm (~0.025)
    float vigDist = length((vUv - 0.5) * vec2(1.08, 1.16));
    float vig = 1.0 - smoothstep(0.36, 0.95, vigDist) * 0.62;
    col *= vig;

    float grain = (hash21(gl_FragCoord.xy + fract(uTime * 19.3) * 100.0) - 0.5) * 0.025;
    col = max(vec3(0.0), col + grain);
    col = mix(vec3(0.0), col, clamp(uBgReveal, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Pass 3: Blood Ink Viscous Liquid Shader (GLSL puro nas 5 máscaras lossless)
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

  float fluidHeight(vec2 uv) {
    float t = uTime * 0.22;
    vec2 p = uv * 3.0;
    vec2 q = vec2(
      fbm(p + vec2(t * 0.62, -t * 0.38)),
      fbm(p + vec2(-t * 0.42, t * 0.52) + vec2(5.2, 1.3))
    );
    float h = fbm(p + q * 1.95 + vec2(t * 0.22, t * 0.16));
    float distM = length(uv - uMouse);
    float ripple = sin(distM * 26.0 - uTime * 4.2) * exp(-distM * 7.0) * uHover * 0.16;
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

    // Compensa a expansão do quad (INK_QUAD_PAD = 1.75) para eliminar cortes retos de pixels nas bordas
    vec2 centered = (vUv - 0.5) * 1.75 / max(0.25, uScale);
    float cs = cos(uRotation);
    float sn = sin(uRotation);
    vec2 rotUv = vec2(centered.x * cs - centered.y * sn, centered.x * sn + centered.y * cs) + 0.5;

    float h = fluidHeight(vUv);
    vec2 eps = vec2(0.0045, 0.0);
    float hx = fluidHeight(vUv + eps.xy);
    float hy = fluidHeight(vUv + eps.yx);
    vec3 N = normalize(vec3((h - hx) * 8.2, (h - hy) * 8.2, 0.21));

    // Micro-distorção orgânica na UV da máscara
    vec2 warpedMaskUv = rotUv + N.xy * 0.008;
    float maskVal = sampleMask(warpedMaskUv);
    if (maskVal <= 0.012) discard;

    // Dissolve orgânico do núcleo do impacto para os respingos externos
    float radial = length(rotUv - 0.5) * 1.42;
    float organicSpread = mix(0.0, 1.38, smoothstep(0.0, 0.84, p));
    float dissolveNoise = (h - 0.5) * 0.28 + maskVal * 0.48;
    float reveal = smoothstep(radial - 0.28, radial + 0.06, organicSpread + dissolveNoise) *
                   smoothstep(0.0, 0.2, p);

    float alpha = smoothstep(0.14, 0.62, maskVal) * reveal * 0.94;
    if (alpha <= 0.01) discard;

    // Paleta arterial: vales #160204 -> corpo #7A0810 / #A8131B -> cristas úmidas #FFE4E6
    vec3 colValley = vec3(0.086, 0.008, 0.016);    // #160204
    vec3 colMid = vec3(0.478, 0.031, 0.063);       // #7A0810
    vec3 colRich = vec3(0.659, 0.075, 0.106);      // #A8131B
    vec3 colHighlight = vec3(1.000, 0.894, 0.902); // #FFE4E6

    vec3 bodyCol = mix(colValley, colMid, smoothstep(0.14, 0.56, h));
    bodyCol = mix(bodyCol, colRich, smoothstep(0.50, 0.88, h));

    // Especular estreito (pow 32.0) + leve Fresnel nas cristas das ondas
    vec3 L = normalize(vec3(-0.35, 0.65, 0.72));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 32.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4) * 0.18;

    vec3 finalRgb = bodyCol + colHighlight * (spec * 0.48 + fresnel * smoothstep(0.48, 0.88, h));
    gl_FragColor = vec4(finalRgb, alpha);
  }
`;

export class Stage2Experience {
  /**
   * @param {{ env?: Record<string, any>, audioEngine?: any }} [opts]
   */
  constructor({ env = DEFAULT_ENV, audioEngine = null } = {}) {
    this.env = env;
    this.audio = audioEngine;

    this.sectionEl = document.getElementById('stage2-section');
    this.canvasEl = /** @type {HTMLCanvasElement | null} */ (document.getElementById('stage2-webgl'));
    this.hitboxEl = document.getElementById('stage2-dagger-hitbox');
    this.footerEl = document.getElementById('stage2-footer');
    this.headerBrandEl = document.querySelector('.stage2-header__brand');
    this.headerRuleEl = document.querySelector('.stage2-header__rule');
    this.headerAuthorEl = document.querySelector('.stage2-header__author');
    this.headerNavEl = document.querySelector('.stage2-nav');
    this.headerRevealed = false;
    this.headerRevealTl = null;
    this.chapterBtns = Array.from(document.querySelectorAll('#stage2-chapter-nav [data-chapter]'));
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
    this.bgScene = null;
    /** @type {THREE.OrthographicCamera | null} */
    this.bgCamera = null;
    /** @type {THREE.ShaderMaterial | null} */
    this.bgMat = null;
    /** @type {THREE.Mesh | null} */
    this.bgMesh = null;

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

    /** @type {THREE.Group | null} */
    this.lightRig = null;
    /** @type {THREE.PointLight | null} */
    this.crimsonAccentLight = null;
    this.crimsonAccentTargetX = 0;
    /** @type {THREE.SpotLight | null} */
    this.daggerRimLight = null;
    /** @type {THREE.Object3D | null} */
    this.daggerRimTarget = null;
    /** @type {THREE.PointLight | null} */
    this.daggerGripFill = null;

    // Trilho triplo coordenado
    /** @type {THREE.CatmullRomCurve3 | null} */
    this.chainCurve = null;
    /** @type {THREE.CatmullRomCurve3 | null} */
    this.cameraPosCurve = null;
    /** @type {THREE.CatmullRomCurve3 | null} */
    this.cameraTargetCurve = null;

    this.camTargetRailU = 0;
    this.camTargetFov = BASE_FOV_DEG;
    this.camTargetBank = 0;
    this.camPosDamped = new THREE.Vector3(0, FRAME_Y[1], CAM_BASE_Z);
    this.camLookDamped = new THREE.Vector3(0, FRAME_Y[1], 0);
    this.camFovDamped = BASE_FOV_DEG;
    this.camBankDamped = 0;
    this._desiredCamPos = new THREE.Vector3();
    this._desiredCamLook = new THREE.Vector3();

    // Corrente & Física
    /** @type {THREE.InstancedMesh | null} */
    this.chainMesh = null;
    /** @type {Array<{ pos: THREE.Vector3, quat: THREE.Quaternion, normal: THREE.Vector3, baseMatrix: THREE.Matrix4 }>} */
    this.chainLinksData = [];
    this.totalLinks = 0;
    this.exactLinks = 0;
    this.revealedLinks = 0;
    /** @type {Set<number>} */
    this.dirtyLinkIndices = new Set();
    this.frameChainEnds = { 1: 0.18, 2: 0.42, 3: 0.64, 4: 0.86, 5: 1.0 };
    this.frameDzStats = {};
    this.prevScrollProgress = 0;
    this.chainSwayPos = 0;
    this.chainSwayVel = 0;

    // Adaga 3D
    /** @type {THREE.Group | null} */
    this.daggerPivot = null;
    this.daggerLoaded = false;
    this.daggerSide = 'left';
    this.daggerBaseRotZ = 2.58;
    this.daggerBaseRotY = 0.36;
    this.daggerProgress = 0;
    this.daggerInteraction = {
      dragging: false,
      pointerId: null,
      isTouch: false,
      touchGestureLocked: false,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      rotY: 0.22,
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
    this.footerProgress = 0;
    this.elapsedTime = 0;
    this.mouseX = 0;
    this.mouseY = 0;
    this.inkProgressByFrame = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    this._crimsonFocus = new THREE.Vector2(0.56, 0.28);
    this._secondaryFocus = new THREE.Vector2(0.50, 0.14);
    this._horizonStrength = 1.25;
    this._atmosphereIntensity = 1.0;
    this._bgReveal = 0.0;

    this._dummyMatrix = new THREE.Matrix4();
    this._dummyPos = new THREE.Vector3();
    this._dummyScale = new THREE.Vector3();

    this.resizeTimer = null;
    this.boundOnResize = () => this.scheduleResize();
    this.boundOnPointerDown = (e) => this.onPointerDown(e);
    this.boundOnPointerMove = (e) => this.onPointerMove(e);
    this.boundOnPointerUp = () => this.onPointerUp();
  }

  getResponsiveView() {
    const isPortrait = this.width <= 768 || this.height > this.width;
    return isPortrait
      ? { isPortrait: true, fovBase: 54, fovFlight: 57, camZ: 15.0 }
      : { isPortrait: false, fovBase: BASE_FOV_DEG, fovFlight: FLIGHT_FOV_DEG, camZ: CAM_BASE_Z };
  }

  scheduleResize() {
    this.resize();
    if (this.resizeTimer !== null) {
      clearTimeout(this.resizeTimer);
    }
    this.resizeTimer = window.setTimeout(() => {
      this.resizeTimer = null;
      this.resize();
      if (this.visible) {
        this.syncInkPlanes(0.016);
      }
      if (window.ScrollTrigger) {
        window.ScrollTrigger.refresh();
      }
    }, 120);
  }

  /**
   * Studio Environment escuro customizado via PMREMGenerator (sem RoomEnvironment lavado).
   * @param {THREE.WebGLRenderer} renderer
   */
  buildDarkStudioEnv(renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const studioScene = new THREE.Scene();
    studioScene.background = new THREE.Color(0x020204);

    /** @type {THREE.BufferGeometry[]} */
    const tempGeos = [];
    /** @type {THREE.Material[]} */
    const tempMats = [];

    const addStrip = (w, h, pos, colorHex, intensity) => {
      const geo = new THREE.PlaneGeometry(w, h);
      const col = new THREE.Color(colorHex).multiplyScalar(intensity);
      const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.lookAt(0, 0, 0);
      studioScene.add(mesh);
      tempGeos.push(geo);
      tempMats.push(mat);
    };

    // 2 faixas finas frias prata-branca (#DCE6F2) no topo/laterais superiores
    addStrip(15.0, 1.8, [-4.8, 9.8, 5.2], 0xdce6f2, 9.2);
    addStrip(11.5, 1.3, [8.6, 6.8, -4.2], 0xdce6f2, 6.8);

    // 2 faixas amplas carmesim arterial profundo (#7A080E / #B91C1C) por baixo e atrás
    addStrip(17.0, 4.6, [0.0, -9.4, -2.5], 0xb91c1c, 3.8);
    addStrip(15.0, 4.2, [4.0, -6.4, -9.5], 0x7a080e, 3.4);

    const pmremRT = pmrem.fromScene(studioScene, 0.03);

    tempGeos.forEach((g) => g.dispose());
    tempMats.forEach((m) => m.dispose());

    this.pmremGen = pmrem;
    this.envMapTex = pmremRT.texture;
    return this.envMapTex;
  }

  /**
   * Constrói o trilho triplo coordenado: cameraPosCurve, cameraTargetCurve e chainCurve calibrada pelo Frustum.
   */
  buildTripleRailCurves() {
    // 1. Trilhos da câmera (9 pontos = estações exatas em t = 0, 0.25, 0.50, 0.75, 1.0)
    const camPosPoints = [
      new THREE.Vector3(0.0, FRAME_Y[1], CAM_BASE_Z),
      new THREE.Vector3(1.15, (FRAME_Y[1] + FRAME_Y[2]) * 0.5, CAM_BASE_Z + 1.8),
      new THREE.Vector3(0.0, FRAME_Y[2], CAM_BASE_Z),
      new THREE.Vector3(-0.95, (FRAME_Y[2] + FRAME_Y[3]) * 0.5, CAM_BASE_Z + 1.7),
      new THREE.Vector3(0.0, FRAME_Y[3], CAM_BASE_Z),
      new THREE.Vector3(1.25, (FRAME_Y[3] + FRAME_Y[4]) * 0.5, CAM_BASE_Z + 2.0),
      new THREE.Vector3(0.0, FRAME_Y[4], CAM_BASE_Z),
      new THREE.Vector3(0.85, (FRAME_Y[4] + FRAME_Y[5]) * 0.5, CAM_BASE_Z + 2.2),
      new THREE.Vector3(0.0, FRAME_Y[5], CAM_BASE_Z),
    ];

    const camTargetPoints = [
      new THREE.Vector3(0.0, FRAME_Y[1], 0.0),
      new THREE.Vector3(0.65, (FRAME_Y[1] + FRAME_Y[2]) * 0.5, -2.5),
      new THREE.Vector3(0.0, FRAME_Y[2], 0.0),
      new THREE.Vector3(-0.55, (FRAME_Y[2] + FRAME_Y[3]) * 0.5, -2.0),
      new THREE.Vector3(0.0, FRAME_Y[3], 0.0),
      new THREE.Vector3(0.60, (FRAME_Y[3] + FRAME_Y[4]) * 0.5, -2.5),
      new THREE.Vector3(0.0, FRAME_Y[4], 0.0),
      new THREE.Vector3(0.45, (FRAME_Y[4] + FRAME_Y[5]) * 0.5, -2.5),
      new THREE.Vector3(0.0, FRAME_Y[5], 0.0),
    ];

    this.cameraPosCurve = new THREE.CatmullRomCurve3(camPosPoints, false, 'centripetal', 0.5);
    this.cameraTargetCurve = new THREE.CatmullRomCurve3(camTargetPoints, false, 'centripetal', 0.5);

    // 2. Corrente calibrada pelo Frustum em cada estação (s2-trajectory-map.webp + s2-frame-1..5.png)
    const chainPoints = [
      // 0..4 — Frame 1 (Y = 0): Close inferior-esquerdo -> arco superior -> névoa fundo direito
      ndcToWorld(FRAME_Y[1], -1.20, -1.08, 3.8),
      ndcToWorld(FRAME_Y[1], -0.82, -0.78, 4.2),
      ndcToWorld(FRAME_Y[1], -0.10, 0.35, 6.5),
      ndcToWorld(FRAME_Y[1], 0.52, 0.24, 13.0),
      ndcToWorld(FRAME_Y[1], 1.12, 0.15, 21.0),

      // 5..6 — Transição 1 -> 2: Arco visível em aço forjado varrendo o mergulho (zero frame preto)
      ndcToWorld(-5.5, 0.56, 0.12, 10.6),
      ndcToWorld((FRAME_Y[1] + FRAME_Y[2]) * 0.5, 0.42, 0.08, 11.2),

      // 7..11 — Frame 2 (Y = -18): Topo-centro-esq -> cima Portal 01 -> borda direita -> sai além base-dir
      ndcToWorld(FRAME_Y[2], -0.18, 0.92, 14.0),
      ndcToWorld(FRAME_Y[2], 0.45, 0.86, 8.8),
      ndcToWorld(FRAME_Y[2], 0.88, 0.14, 5.6),
      ndcToWorld(FRAME_Y[2], 0.78, -0.75, 4.5),
      ndcToWorld(FRAME_Y[2], 0.30, -1.16, 5.4),

      // 12 — Transição 2 -> 3 (Under-Dive)
      ndcToWorld((FRAME_Y[2] + FRAME_Y[3]) * 0.5, -0.18, 0.0, 16.5),

      // 13..18 — Frame 3 (Y = -36): Abraça margem extrema esquerda e rodapé sem cruzar o texto ORCAEXATO
      ndcToWorld(FRAME_Y[3], -0.34, 0.96, 15.0),
      ndcToWorld(FRAME_Y[3], -0.92, 0.64, 7.8),
      ndcToWorld(FRAME_Y[3], -0.98, -0.08, 6.2),
      ndcToWorld(FRAME_Y[3], -0.86, -0.88, 5.2),
      ndcToWorld(FRAME_Y[3], 0.22, -0.92, 5.0),
      ndcToWorld(FRAME_Y[3], 1.14, -1.14, 7.2),

      // 19 — Transição 3 -> 4 (Corkscrew na névoa)
      ndcToWorld((FRAME_Y[3] + FRAME_Y[4]) * 0.5, 0.55, 0.0, 19.0),

      // 20..25 — Frame 4 (Y = -54): Arco monumental direita -> base-direita -> mergulho visível fundo esq
      ndcToWorld(FRAME_Y[4], -0.14, 0.94, 14.0),
      ndcToWorld(FRAME_Y[4], 0.58, 0.76, 7.4),
      ndcToWorld(FRAME_Y[4], 0.80, -0.25, 4.6),
      ndcToWorld(FRAME_Y[4], 0.35, -0.85, 4.3),
      ndcToWorld(FRAME_Y[4], -0.65, -0.72, 18.0),
      ndcToWorld(FRAME_Y[4], -1.14, -0.88, 20.5),

      // 26 — Transição 4 -> 5: Cauda profunda arqueia acima do Frame 5 na névoa até o topo-direito
      ndcToWorld(-60.5, 0.55, 0.0, 22.0),

      // 27..31 — Frame 5 (Y = -72): Entra na névoa topo-direita -> rasga diagonal até explode além base-esquerda
      ndcToWorld(FRAME_Y[5], 1.04, 0.88, 21.5),
      ndcToWorld(FRAME_Y[5], 0.42, 0.34, 12.5),
      ndcToWorld(FRAME_Y[5], -0.08, -0.10, 7.2),
      ndcToWorld(FRAME_Y[5], -0.78, -0.78, 4.2),
      ndcToWorld(FRAME_Y[5], -1.36, -1.26, 3.6),
    ];

    this.chainCurve = new THREE.CatmullRomCurve3(chainPoints, false, 'centripetal', 0.5);

    const cumChord = [0];
    for (let i = 1; i < chainPoints.length; i++) {
      cumChord.push(cumChord[i - 1] + chainPoints[i].distanceTo(chainPoints[i - 1]));
    }
    const totalChord = Math.max(1e-4, cumChord[cumChord.length - 1]);
    this.frameChainEnds = {
      1: cumChord[4] / totalChord,
      2: cumChord[11] / totalChord,
      3: cumChord[18] / totalChord,
      4: cumChord[25] / totalChord,
      5: 1.0,
    };
  }

  async init() {
    if (this.initialized || this.disposed || !this.canvasEl) return;
    this.initialized = true;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvasEl,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(dpr);
    renderer.setSize(this.width, this.height, false);
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = TONE_MAPPING_EXPOSURE;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    this.renderer = renderer;

    // Pass 1: Quad de fundo atmosférico GLSL (1 draw call)
    const bgScene = new THREE.Scene();
    const bgCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const bgGeo = new THREE.PlaneGeometry(2, 2);
    const bgMat = new THREE.ShaderMaterial({
      vertexShader: ATMOSPHERE_VERT,
      fragmentShader: ATMOSPHERE_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: new THREE.Vector2(this.width * dpr, this.height * dpr) },
        uCrimsonFocus: { value: this._crimsonFocus.clone() },
        uSecondaryFocus: { value: this._secondaryFocus.clone() },
        uHorizonStrength: { value: this._horizonStrength },
        uAtmosphereIntensity: { value: this._atmosphereIntensity },
        uBgReveal: { value: this._bgReveal },
      },
    });
    const bgMesh = new THREE.Mesh(bgGeo, bgMat);
    bgMesh.frustumCulled = false;
    bgScene.add(bgMesh);
    this.bgScene = bgScene;
    this.bgCamera = bgCamera;
    this.bgMat = bgMat;
    this.bgMesh = bgMesh;

    // Pass 2: Cena 3D principal (Corrente Massiva + Adaga Heroica + FogExp2)
    const scene3d = new THREE.Scene();
    scene3d.fog = new THREE.FogExp2(0x050304, 0.036);
    const camera3d = new THREE.PerspectiveCamera(
      BASE_FOV_DEG,
      this.width / Math.max(1, this.height),
      0.1,
      160
    );
    camera3d.position.set(0, FRAME_Y[1], CAM_BASE_Z);
    camera3d.lookAt(0, FRAME_Y[1], 0);
    this.scene3d = scene3d;
    this.camera3d = camera3d;

    scene3d.environment = this.buildDarkStudioEnv(renderer);
    scene3d.environmentIntensity = 1.0;

    // Rig de luzes chiaroscuro acompanhando a câmera
    const lightRig = new THREE.Group();
    scene3d.add(lightRig);
    this.lightRig = lightRig;

    // Rim/Key light fria (#E2ECFF) superior-traseira para fio prata nos chanfros e lâmina
    const keyRimSilver = new THREE.DirectionalLight(0xe2ecff, 4.3);
    keyRimSilver.position.set(-7.5, 10.2, 5.8);
    keyRimSilver.target.position.set(0, 0, 0);
    lightRig.add(keyRimSilver);
    lightRig.add(keyRimSilver.target);

    const sideRimSilver = new THREE.DirectionalLight(0xdce6f2, 2.35);
    sideRimSilver.position.set(8.5, 5.5, -6.5);
    sideRimSilver.target.position.set(0, 0, 0);
    lightRig.add(sideRimSilver);
    lightRig.add(sideRimSilver.target);

    const bevelFillSilver = new THREE.DirectionalLight(0xd0dcf0, 1.3);
    bevelFillSilver.position.set(2.4, 4.8, 9.2);
    bevelFillSilver.target.position.set(0, 0, 0);
    lightRig.add(bevelFillSilver);
    lightRig.add(bevelFillSilver.target);

    // 2 PointLights carmesim (#991118) por baixo/trás recortando elos inferiores e aquecendo o cabo de couro
    const crimsonUnderLight = new THREE.PointLight(0x991118, 44, 34, 1.5);
    crimsonUnderLight.position.set(0, -6.2, -2.8);
    lightRig.add(crimsonUnderLight);

    const crimsonAccentLight = new THREE.PointLight(0x991118, 32, 26, 1.45);
    crimsonAccentLight.position.set(-4.0, -3.0, -3.5);
    lightRig.add(crimsonAccentLight);
    this.crimsonAccentLight = crimsonAccentLight;

    // Rim Light dedicada da Adaga (#E8F1FF foco fechado no chanfro) + preenchimento carmesim no cabo de couro
    const daggerRimTarget = new THREE.Object3D();
    scene3d.add(daggerRimTarget);
    const daggerRimLight = new THREE.SpotLight(0xe8f1ff, 68, 28, Math.PI / 7, 0.42, 1.3);
    daggerRimLight.target = daggerRimTarget;
    daggerRimLight.visible = false;
    scene3d.add(daggerRimLight);
    this.daggerRimTarget = daggerRimTarget;
    this.daggerRimLight = daggerRimLight;

    const daggerGripFill = new THREE.PointLight(0xa8131b, 20, 14, 1.4);
    daggerGripFill.visible = false;
    scene3d.add(daggerGripFill);
    this.daggerGripFill = daggerGripFill;

    // Pass 3: Cena ortográfica para planos GLSL Blood Ink
    this.inkScene = new THREE.Scene();
    this.inkCamera = new THREE.OrthographicCamera(0, this.width, this.height, 0, -10, 10);

    this.buildTripleRailCurves();
    this.registerListeners();

    await Promise.all([
      this.buildChainAndDagger(),
      this.buildBloodInkPlanes(),
    ]);

    this.resetHeaderReveal();
    this.resize();
    this.updateProgress(this.currentProgress);
  }

  resetHeaderReveal() {
    if (this.headerRevealTl) {
      this.headerRevealTl.kill();
      this.headerRevealTl = null;
    }
    this.headerRevealed = false;
    const { gsap } = window;
    if (!gsap) return;
    if (this.headerBrandEl) {
      gsap.set(this.headerBrandEl, { x: -22, opacity: 0, clipPath: 'inset(0 100% 0 0)' });
    }
    if (this.headerRuleEl) {
      gsap.set(this.headerRuleEl, { scaleX: 0, opacity: 0, transformOrigin: 'left center' });
    }
    if (this.headerAuthorEl) {
      gsap.set(this.headerAuthorEl, { x: -20, opacity: 0, clipPath: 'inset(0 100% 0 0)' });
    }
    if (this.headerNavEl) {
      gsap.set(this.headerNavEl, { x: -14, opacity: 0 });
    }
  }

  triggerHeaderReveal() {
    if (this.headerRevealed) return;
    const { gsap } = window;
    if (!gsap || !this.headerBrandEl) return;
    this.headerRevealed = true;

    if (this.headerRevealTl) {
      this.headerRevealTl.kill();
    }

    const tl = gsap.timeline();
    tl.fromTo(
      this.headerBrandEl,
      { x: -22, opacity: 0, clipPath: 'inset(0 100% 0 0)' },
      { x: 0, opacity: 1, clipPath: 'inset(0 0% 0 0)', duration: 0.52, ease: 'expo.out' },
      0.04
    );
    if (this.headerRuleEl) {
      tl.fromTo(
        this.headerRuleEl,
        { scaleX: 0, opacity: 0 },
        { scaleX: 1, opacity: 1, duration: 0.36, ease: 'power3.out' },
        0.18
      );
    }
    if (this.headerAuthorEl) {
      tl.fromTo(
        this.headerAuthorEl,
        { x: -20, opacity: 0, clipPath: 'inset(0 100% 0 0)' },
        { x: 0, opacity: 1, clipPath: 'inset(0 0% 0 0)', duration: 0.5, ease: 'power3.out' },
        0.24
      );
    }
    if (this.headerNavEl) {
      tl.fromTo(
        this.headerNavEl,
        { x: -14, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.45, ease: 'power3.out' },
        0.32
      );
    }
    this.headerRevealTl = tl;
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
            clamp01(0.5 + ((e.clientX - r.left) / r.width - 0.5) / INK_QUAD_PAD),
            clamp01(0.5 + (0.5 - (e.clientY - r.top) / r.height) / INK_QUAD_PAD)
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
  loadGlb(url, loader) {
    const cache = /** @type {any} */ (window).__PRELOADED_GLB__;
    const cached = cache ? cache[url] : null;
    if (cached instanceof ArrayBuffer) {
      return loader.parseAsync(cached.slice(0), '');
    }
    if (cached && cached.scene) {
      return Promise.resolve(cached);
    }
    return loader.loadAsync(url);
  }

  async buildChainAndDagger() {
    if (!this.scene3d || !this.chainCurve || this.disposed) return;
    const loader = new GLTFLoader();

    const [chainGltf, daggerGltf] = await Promise.all([
      this.loadGlb('public/models/chain-link.glb', loader),
      this.loadGlb('public/models/thorfinn-dagger.glb', loader),
    ]);

    if (this.disposed) return;

    // 1. Corrente InstancedMesh única com Parallel Transport anti-torção (Quaternion.setFromUnitVectors)
    /** @type {THREE.Mesh | null} */
    let linkSourceMesh = null;
    chainGltf.scene.traverse((obj) => {
      if (!linkSourceMesh && /** @type {any} */ (obj).isMesh) {
        linkSourceMesh = /** @type {THREE.Mesh} */ (obj);
      }
    });

    if (linkSourceMesh) {
      const geo = linkSourceMesh.geometry;
      const mat = /** @type {THREE.MeshStandardMaterial} */ (
        Array.isArray(linkSourceMesh.material)
          ? linkSourceMesh.material[0]
          : linkSourceMesh.material
      );
      if (mat) {
        if ('color' in mat && mat.color) {
          mat.color.set('#484e57');
        }
        if ('metalness' in mat) mat.metalness = 0.9;
        if ('roughness' in mat) mat.roughness = 0.46;
        if ('envMapIntensity' in mat) mat.envMapIntensity = 1.25;
        if ('normalMap' in mat && mat.normalMap && mat.normalScale) {
          mat.normalScale.set(1.8, 1.8);
        }
        mat.needsUpdate = true;
      }

      const curve = this.chainCurve;
      const totalLength = curve.getLength();
      const count = Math.max(1, Math.ceil(totalLength / CHAIN_LINK_STEP));
      const instMesh = new THREE.InstancedMesh(geo, mat, count);
      instMesh.castShadow = false;
      instMesh.receiveShadow = false;
      instMesh.frustumCulled = false;

      const localZ = new THREE.Vector3(0, 0, 1);
      const qDelta = new THREE.Quaternion();
      const qAlign = new THREE.Quaternion();
      const qTwist = new THREE.Quaternion();
      const pos = new THREE.Vector3();
      const tangent = new THREE.Vector3();
      const prevTangent = new THREE.Vector3();
      const normal = new THREE.Vector3(0, 1, 0);
      const binormal = new THREE.Vector3();
      const basisMat = new THREE.Matrix4();
      const baseMatrix = new THREE.Matrix4();
      const scaleVec = new THREE.Vector3(CHAIN_LINK_SCALE, CHAIN_LINK_SCALE, CHAIN_LINK_SCALE);

      this.chainLinksData = [];
      for (let i = 0; i < count; i++) {
        const u = clamp01((i * CHAIN_LINK_STEP) / totalLength);
        curve.getPointAt(u, pos);
        curve.getTangentAt(u, tangent).normalize();

        if (i === 0) {
          // Ortonormaliza normal inicial em relação à tangente 0
          normal.set(0, 1, 0);
          if (Math.abs(normal.dot(tangent)) > 0.95) {
            normal.set(1, 0, 0);
          }
          normal.addScaledVector(tangent, -normal.dot(tangent)).normalize();
          prevTangent.copy(tangent);
        } else {
          // Parallel Transport passo a passo via rotação mínima entre tangentes consecutivas
          qDelta.setFromUnitVectors(prevTangent, tangent);
          normal.applyQuaternion(qDelta);
          normal.addScaledVector(tangent, -normal.dot(tangent)).normalize();
          prevTangent.copy(tangent);
        }

        binormal.crossVectors(tangent, normal).normalize();
        basisMat.makeBasis(normal, binormal, tangent);
        qAlign.setFromRotationMatrix(basisMat);

        qTwist.setFromAxisAngle(localZ, i % 2 === 0 ? 0 : Math.PI * 0.5);
        qAlign.multiply(qTwist);

        baseMatrix.compose(pos, qAlign, scaleVec);
        instMesh.setMatrixAt(i, baseMatrix);

        this.chainLinksData.push({
          pos: pos.clone(),
          quat: qAlign.clone(),
          normal: normal.clone(),
          baseMatrix: baseMatrix.clone(),
        });
      }

      instMesh.count = 0;
      instMesh.instanceMatrix.needsUpdate = true;
      this.chainMesh = instMesh;
      this.totalLinks = count;
      this.scene3d.add(instMesh);
      this.computeFrameDzStats();
    }

    // 2. Adaga 3D no pivô nativo (0, 0, 0) da guarda
    const daggerPivot = new THREE.Group();
    daggerPivot.visible = false;

    const daggerRoot = daggerGltf.scene;
    daggerRoot.scale.setScalar(5.85);
    daggerRoot.traverse((obj) => {
      if (/** @type {any} */ (obj).isMesh) {
        const mesh = /** @type {THREE.Mesh} */ (obj);
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        const m = /** @type {THREE.MeshStandardMaterial} */ (
          Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
        );
        if (m && 'envMapIntensity' in m) {
          m.envMapIntensity = 1.6;
        }
      }
    });

    daggerPivot.add(daggerRoot);
    this.daggerPivot = daggerPivot;
    this.daggerLoaded = true;
    this.scene3d.add(daggerPivot);
  }

  /**
   * Pré-calcula min/max dz dos elos dentro do frustum de cada estação para telemetria exata.
   */
  computeFrameDzStats() {
    /** @type {Record<number, { minDz: number, maxDz: number, visibleCount: number }>} */
    const stats = {};
    for (let f = 1; f <= 5; f++) {
      const cy = FRAME_Y[f];
      let minDz = Infinity;
      let maxDz = -Infinity;
      let visibleCount = 0;

      for (let i = 0; i < this.chainLinksData.length; i++) {
        const p = this.chainLinksData[i].pos;
        const dz = CAM_BASE_Z - p.z;
        if (dz <= 0.5 || dz > 26.0) continue;
        const halfH = dz * TAN_HALF_BASE_FOV;
        const halfW = halfH * REF_ASPECT;
        if (Math.abs(p.y - cy) <= halfH * 1.15 && Math.abs(p.x) <= halfW * 1.15) {
          if (dz < minDz) minDz = dz;
          if (dz > maxDz) maxDz = dz;
          visibleCount += 1;
        }
      }

      stats[f] = {
        minDz: minDz === Infinity ? 0 : Number(minDz.toFixed(2)),
        maxDz: maxDz === -Infinity ? 0 : Number(maxDz.toFixed(2)),
        visibleCount,
      };
    }
    this.frameDzStats = stats;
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

  renderCurrentFrame() {
    if (this.disposed || !this.renderer || !this.scene3d || !this.camera3d) return;
    this.renderer.info.reset();
    this.renderer.clear();
    if (this.bgScene && this.bgCamera) {
      this.renderer.render(this.bgScene, this.bgCamera);
      this.renderer.clearDepth();
    }
    if (this.footerProgress < 0.96) {
      this.renderer.render(this.scene3d, this.camera3d);
      if (this.inkScene && this.inkCamera) {
        this.renderer.clearDepth();
        this.renderer.render(this.inkScene, this.inkCamera);
      }
    }
  }

  /**
   * @param {boolean} isVis
   */
  setVisible(isVis) {
    if (this.visible === isVis) return;
    this.visible = isVis;
    if (this.sectionEl) {
      this.sectionEl.classList.toggle('is-visible', isVis);
      this.sectionEl.style.visibility = isVis ? 'visible' : 'hidden';
      this.sectionEl.style.opacity = isVis ? '1' : '0';
    }
    if (!isVis) {
      this.audio?.updateDaggerDragFoley?.(0);
      this.resetHeaderReveal();
      if (this.hitboxEl) {
        this.hitboxEl.classList.remove('is-active');
      }
      return;
    }

    // Sincroniza câmera imediatamente ao abrir e renderiza frame 0 síncrono (elimina blackout de entrada)
    if (this.cameraPosCurve && this.cameraTargetCurve && this.camera3d) {
      const view = this.getResponsiveView();
      this.cameraPosCurve.getPoint(this.camTargetRailU, this.camPosDamped);
      this.cameraTargetCurve.getPoint(this.camTargetRailU, this.camLookDamped);
      this.camPosDamped.z += view.camZ - CAM_BASE_Z;
      this.camFovDamped = view.fovBase;
      this.camBankDamped = 0;
      this.camera3d.position.copy(this.camPosDamped);
      this.camera3d.lookAt(this.camLookDamped);
      this.camera3d.fov = this.camFovDamped;
      this.camera3d.updateProjectionMatrix();
      if (this.lightRig) {
        this.lightRig.position.y = this.camera3d.position.y;
      }
    }
    this.renderCurrentFrame();
  }

  /**
   * Orquestra progressão dimensional determinística e reversível (Frames 1..5).
   * @param {number} pStage2
   */
  updateProgress(pStage2) {
    const p = Number.isFinite(pStage2) ? clamp01(pStage2) : 0;
    const deltaP = p - this.prevScrollProgress;
    this.prevScrollProgress = p;
    this.currentProgress = p;
    this.pinned = false;

    // Injeta impulso amortecido de peso na corrente proporcional ao movimento do scroll
    if (Math.abs(deltaP) > 1e-5) {
      this.chainSwayVel = clamp(this.chainSwayVel + deltaP * 18.0, -0.75, 0.75);
    }

    let camRailU = 0;
    let flightFactor = 0;
    let bankSign = 0;
    let chainFrac = 0;
    let frameOpacities = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let showDagger = false;
    let daggerSide = 'left';
    let daggerReveal = 0;
    let f1Ink = 0;
    let f2Stage = { showcase: 0, editorial: 0, ink: 0 };
    let f3Stage = { showcase: 0, editorial: 0, ink: 0 };
    let f4Stage = { showcase: 0, editorial: 0, ink: 0 };
    let f5Stage = { showcase: 0, editorial: 0, ink: 0 };

    let fX = 0.56;
    let fY = 0.28;
    let sX = 0.50;
    let sY = 0.14;
    let horizonStrength = 1.25;
    let accentX = -1.2;

    const U = this.frameChainEnds;
    const f5Out = smoothstep(0.855, 0.905, p);
    const footerP = smoothstep(0.922, 0.978, p);
    const bgReveal = smoothstep(0.0, 0.095, p);
    this.footerProgress = footerP;
    this._atmosphereIntensity = lerp(1.0, 0.32, footerP);
    this._bgReveal = bgReveal;

    if (p <= 0.004) {
      this.resetHeaderReveal();
    } else if (this.visible && p > 0.015) {
      this.triggerHeaderReveal();
    }

    if (p < 0.145) {
      // Frame 1: Entrance (0.00 -> 0.145) — fundo preto -> névoa fluido, corrente parte de 0 elos visíveis
      const t = clamp01(p / 0.145);
      this.activeFrame = 1;
      camRailU = 0.0;
      chainFrac = t <= 0.04 ? 0.0 : U[1] * easeOutPower3(clamp01((t - 0.04) / 0.88));
      frameOpacities[1] = smoothstep(0.02, 0.14, t) * (1 - smoothstep(0.86, 1.0, t));
      f1Ink = smoothstep(0.03, 0.16, t) * (1 - smoothstep(0.86, 1.0, t));
      fX = 0.56;
      fY = 0.28;
      sX = 0.50;
      sY = 0.14;
      horizonStrength = 1.25;
      accentX = -1.2;
    } else if (p < 0.215) {
      // Voo 1 -> 2 (corrente forjada próxima + horizonte luminoso contínuo: zero blackout)
      const t = (p - 0.145) / 0.07;
      const e = easeInOutPower2(t);
      this.activeFrame = 2;
      camRailU = lerp(0.0, 0.25, e);
      flightFactor = Math.sin(t * Math.PI);
      bankSign = 1;
      chainFrac = lerp(U[1], U[2], t);
      frameOpacities[2] = smoothstep(0.28, 0.82, t);
      fX = lerp(0.56, 0.62, e);
      fY = lerp(0.28, 0.44, e);
      sX = lerp(0.50, 0.24, e);
      sY = lerp(0.14, 0.46, e);
      horizonStrength = lerp(1.25, 0.98, e);
      accentX = lerp(-1.2, -3.9, e);
    } else if (p < 0.415) {
      // Frame 2 (Estação 01 Travada — GLOSAZERO): Adaga Esq (entrada seca) | Portal 01 + Blood Ink Dir
      const s = clamp01((p - 0.215) / 0.20);
      this.activeFrame = 2;
      this.pinned = true;
      camRailU = 0.25;
      chainFrac = lerp(U[2], Math.min(U[3], U[2] + 0.03), s);
      frameOpacities[2] = 1 - smoothstep(0.90, 1.0, s);

      showDagger = true;
      daggerSide = 'left';
      daggerReveal = easeOutExpo(clamp01(s / 0.08)) * (1 - smoothstep(0.92, 1.0, s));
      f2Stage.showcase = smoothstep(0.04, 0.20, s);
      f2Stage.editorial = smoothstep(0.06, 0.22, s);
      f2Stage.ink = smoothstep(0.08, 0.26, s);

      fX = 0.62;
      fY = 0.44;
      sX = 0.24;
      sY = 0.46;
      horizonStrength = 0.92;
      accentX = -3.9;
    } else if (p < 0.485) {
      // Voo 2 -> 3 (Under-Dive)
      const t = (p - 0.415) / 0.07;
      const e = easeInOutPower2(t);
      this.activeFrame = 3;
      camRailU = lerp(0.25, 0.50, e);
      flightFactor = Math.sin(t * Math.PI);
      bankSign = -1;
      chainFrac = lerp(Math.min(U[3], U[2] + 0.03), U[3], t);
      frameOpacities[3] = smoothstep(0.45, 0.95, t);
      fX = 0.36;
      fY = 0.44;
      sX = lerp(0.24, 0.76, e);
      sY = lerp(0.46, 0.48, e);
      horizonStrength = 0.9;
      accentX = lerp(-3.9, 3.9, e);
    } else if (p < 0.685) {
      // Frame 3 (Estação 02 Travada — ORCAEXATO): Portal 02 + Blood Ink Esq | Adaga Dir (entrada seca +10% Y)
      const s = clamp01((p - 0.485) / 0.20);
      this.activeFrame = 3;
      this.pinned = true;
      camRailU = 0.50;
      chainFrac = lerp(U[3], Math.min(U[4], U[3] + 0.025), s);
      frameOpacities[3] = 1 - smoothstep(0.90, 1.0, s);

      showDagger = true;
      daggerSide = 'right';
      daggerReveal = easeOutExpo(clamp01(s / 0.08)) * (1 - smoothstep(0.92, 1.0, s));
      f3Stage.showcase = smoothstep(0.04, 0.20, s);
      f3Stage.editorial = smoothstep(0.06, 0.22, s);
      f3Stage.ink = smoothstep(0.08, 0.26, s);

      fX = 0.36;
      fY = 0.44;
      sX = 0.76;
      sY = 0.48;
      horizonStrength = 0.88;
      accentX = 3.9;
    } else if (p < 0.79) {
      // Voo 3 -> 4 (Corkscrew) + Frame 4 (Estação 03 — DATAFORGE)
      const t = clamp01((p - 0.685) / 0.105);
      this.activeFrame = 4;
      const moveFrac = smoothstep(0.0, 0.38, t);
      const e = easeInOutPower2(moveFrac);
      camRailU = lerp(0.50, 0.75, e);
      flightFactor = Math.sin(moveFrac * Math.PI);
      bankSign = 1;
      chainFrac = lerp(Math.min(U[4], U[3] + 0.025), U[4], smoothstep(0.0, 0.54, t));
      frameOpacities[4] = smoothstep(0.20, 0.42, t) * (1 - smoothstep(0.86, 1.0, t));
      f4Stage.showcase = smoothstep(0.14, 0.36, t);
      f4Stage.editorial = smoothstep(0.18, 0.40, t);
      f4Stage.ink = smoothstep(0.20, 0.44, t);

      fX = lerp(0.36, 0.32, e);
      fY = lerp(0.44, 0.56, e);
      sX = lerp(0.76, 0.66, e);
      sY = lerp(0.48, 0.34, e);
      horizonStrength = 0.9;
      accentX = lerp(3.9, 1.8, e);
    } else {
      // Voo 4 -> 5 + Frame 5 (04 CONTENT AI TECH & 05 DOCCERTO: 0.79..0.905) -> respiro limpo -> Footer (0.922..0.978)
      const t = clamp01((p - 0.79) / 0.11);
      this.activeFrame = 5;
      const moveFrac = smoothstep(0.0, 0.40, t);
      const e = easeInOutPower2(moveFrac);
      camRailU = lerp(0.75, 1.0, e);
      flightFactor = Math.sin(moveFrac * Math.PI);
      bankSign = -0.85;
      chainFrac = lerp(U[4], U[5], easeOutPower3(smoothstep(0.0, 0.68, t)));
      frameOpacities[5] = smoothstep(0.20, 0.42, t) * (1 - f5Out);
      f5Stage.showcase = smoothstep(0.14, 0.38, t) * (1 - f5Out);
      f5Stage.editorial = smoothstep(0.18, 0.42, t) * (1 - f5Out);
      f5Stage.ink = smoothstep(0.20, 0.46, t) * (1 - f5Out);

      fX = lerp(0.32, 0.64, e);
      fY = lerp(0.56, 0.28, e);
      sX = lerp(0.66, 0.28, e);
      sY = lerp(0.34, 0.64, e);
      horizonStrength = lerp(0.9, 1.15, e);
      accentX = lerp(1.8, -1.5, e);
    }

    const view = this.getResponsiveView();
    this.camTargetRailU = camRailU;
    this.camTargetFov = lerp(view.fovBase, view.fovFlight, flightFactor);
    this.camTargetBank = bankSign * flightFactor * MAX_BANK_RAD;

    this.crimsonAccentTargetX = accentX;
    if (this.crimsonAccentLight) {
      this.crimsonAccentLight.position.x = accentX;
    }

    this._crimsonFocus.set(fX, fY);
    this._secondaryFocus.set(sX, sY);
    this._horizonStrength = horizonStrength;
    if (this.bgMat) {
      this.bgMat.uniforms.uCrimsonFocus.value.copy(this._crimsonFocus);
      this.bgMat.uniforms.uSecondaryFocus.value.copy(this._secondaryFocus);
      this.bgMat.uniforms.uHorizonStrength.value = horizonStrength;
      this.bgMat.uniforms.uAtmosphereIntensity.value = this._atmosphereIntensity;
      this.bgMat.uniforms.uBgReveal.value = bgReveal;
    }

    this.exactLinks = clamp(chainFrac, 0, 1) * this.totalLinks;
    this.revealedLinks = Math.min(this.totalLinks, Math.ceil(this.exactLinks));
    if (this.chainMesh) {
      this.chainMesh.count = this.revealedLinks;
      this.chainMesh.visible = this.revealedLinks > 0 && footerP < 0.85;
    }
    this.applyDynamicChainPose();

    this.daggerSide = daggerSide;
    this.daggerProgress = showDagger ? daggerReveal : 0;

    if (this.hitboxEl) {
      const canDrag = this.visible && showDagger && daggerReveal > 0.35;
      this.hitboxEl.classList.toggle('is-active', canDrag);
      this.hitboxEl.classList.toggle('stage2-dagger-hitbox--left', daggerSide === 'left');
      this.hitboxEl.classList.toggle('stage2-dagger-hitbox--right', daggerSide === 'right');
    }

    this.inkProgressByFrame[1] = f1Ink;
    this.inkProgressByFrame[2] = f2Stage.ink;
    this.inkProgressByFrame[3] = f3Stage.ink;
    this.inkProgressByFrame[4] = f4Stage.ink;
    this.inkProgressByFrame[5] = f5Stage.ink;

    // Dispara sub-bass Foley de estação quando o Blood Ink entra atrás do título
    const activeInk = this.inkProgressByFrame[this.activeFrame] || 0;
    if (this.visible && activeInk >= 0.2 && footerP < 0.2) {
      this.audio?.playStationImpact?.(this.activeFrame);
    }

    this.applyFrameDomState(1, frameOpacities[1], null);
    this.applyFrameDomState(2, frameOpacities[2], f2Stage);
    this.applyFrameDomState(3, frameOpacities[3], f3Stage);
    this.applyFrameDomState(4, frameOpacities[4], f4Stage);
    this.applyFrameDomState(5, frameOpacities[5], f5Stage);
    if (this.frameEls[5]) {
      this.frameEls[5].style.transform = `translate3d(0, ${(-f5Out * 42).toFixed(1)}px, 0)`;
    }

    // Atualiza indicador vertical de capítulo (01..05) na lateral direita
    for (let i = 0; i < this.chapterBtns.length; i++) {
      const btn = this.chapterBtns[i];
      const ch = Number(btn.getAttribute('data-chapter'));
      btn.classList.toggle('is-active', footerP < 0.5 && ch === this.activeFrame);
    }

    if (this.footerEl) {
      const fVis = footerP > 0.01;
      this.footerEl.style.visibility = fVis ? 'visible' : 'hidden';
      this.footerEl.style.opacity = footerP.toFixed(3);
      this.footerEl.style.transform = `translate3d(0, ${((1 - footerP) * 28).toFixed(1)}px, 0)`;
      this.footerEl.classList.toggle('is-active', footerP > 0.35);
    }
  }

  /**
   * Aplica easing fluido nos últimos 4 elos revelados + oscilação física amortecida na ponta da corrente.
   */
  applyDynamicChainPose() {
    if (!this.chainMesh || !this.totalLinks) return;

    this.dirtyLinkIndices.forEach((idx) => {
      const data = this.chainLinksData[idx];
      if (data) {
        this.chainMesh?.setMatrixAt(idx, data.baseMatrix);
      }
    });
    this.dirtyLinkIndices.clear();

    const revealed = this.revealedLinks;
    if (revealed <= 0) {
      this.chainMesh.instanceMatrix.needsUpdate = true;
      return;
    }

    const swayActive = Math.abs(this.chainSwayPos) > 0.0008;
    const tipWindow = 2;
    const swayWindow = swayActive ? 10 : tipWindow;
    const startIdx = Math.max(0, revealed - swayWindow);
    const completeChain = revealed >= this.totalLinks && this.exactLinks >= this.totalLinks - 0.02;

    for (let i = startIdx; i < revealed; i++) {
      const data = this.chainLinksData[i];
      if (!data) continue;

      const distFromTip = revealed - 1 - i;
      let scaleFactor = 1.0;

      if (!completeChain && distFromTip < tipWindow) {
        const localFrac = clamp01((this.exactLinks - i) / 0.85);
        scaleFactor = lerp(0.55, 1.0, easeOutExpo(localFrac));
      }

      let swayOffset = 0;
      if (swayActive) {
        const weightFactor = 1.0 - clamp01(distFromTip / swayWindow);
        swayOffset =
          Math.sin(i * 0.48 - this.elapsedTime * 2.4) *
          this.chainSwayPos *
          0.06 *
          weightFactor;
      }

      if (scaleFactor < 0.999 || Math.abs(swayOffset) > 0.0005) {
        this._dummyPos.copy(data.pos).addScaledVector(data.normal, swayOffset);
        this._dummyScale.setScalar(CHAIN_LINK_SCALE * scaleFactor);
        this._dummyMatrix.compose(this._dummyPos, data.quat, this._dummyScale);
        this.chainMesh.setMatrixAt(i, this._dummyMatrix);
        this.dirtyLinkIndices.add(i);
      }
    }

    this.chainMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Posiciona Adaga 3D ancorada em relação à altura real da câmera (dz ≈ 10.9 no Frame 2 esquerda / Frame 3 direita).
   * @param {number} camY
   */
  updateDaggerPlacement(camY) {
    if (!this.daggerPivot || !this.daggerLoaded) return;
    const rev = this.daggerProgress;
    if (rev <= 0.01) {
      this.daggerPivot.visible = false;
      if (this.daggerRimLight) this.daggerRimLight.visible = false;
      if (this.daggerGripFill) this.daggerGripFill.visible = false;
      return;
    }

    this.daggerPivot.visible = true;
    const isPortrait = window.innerWidth <= 768 || window.innerHeight > window.innerWidth;
    const isLeft = this.daggerSide === 'left';
    const targetX = isPortrait ? 0 : isLeft ? -4.05 : 4.05;
    // No Frame 3 (Adaga à direita), eleva +10% da altura do enquadramento para folga acima da corrente inferior e [DRAG TO ROTATE]
    const frame3Lift = !isLeft ? (isPortrait ? 0.85 : 0.98) : 0;
    const targetY = (isPortrait ? camY + 2.35 : camY - 0.3) + frame3Lift - (1 - rev) * 0.65;
    const targetZ = lerp(-0.8, isPortrait ? 1.0 : 1.6, rev);
    this.daggerPivot.position.set(targetX, targetY, targetZ);

    this.daggerBaseRotZ = isLeft ? 2.58 : -2.58;
    this.daggerBaseRotY = isLeft ? 0.36 : -0.36;

    const s = (isPortrait ? 0.56 : 1.0) * lerp(0.88, 1.0, rev);
    this.daggerPivot.scale.setScalar(s);

    if (this.daggerRimLight && this.daggerRimTarget) {
      this.daggerRimLight.visible = true;
      this.daggerRimTarget.position.set(targetX, targetY - 0.2, targetZ);
      this.daggerRimLight.position.set(targetX + (isLeft ? -2.4 : 2.4), targetY + 3.8, targetZ - 3.2);
    }
    if (this.daggerGripFill) {
      this.daggerGripFill.visible = true;
      this.daggerGripFill.position.set(targetX + (isLeft ? 1.5 : -1.5), targetY - 1.8, targetZ + 1.8);
    }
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
      /** @type {HTMLElement} */ (sc).style.transform = `translate3d(0, ${((1 - s) * 24).toFixed(1)}px, 0) scale(${lerp(0.88, 1.0, s).toFixed(4)})`;
    });

    const eds = el.querySelectorAll('.stage2-editorial');
    eds.forEach((ed) => {
      const e = sub.editorial;
      /** @type {HTMLElement} */ (ed).style.opacity = e.toFixed(3);
      /** @type {HTMLElement} */ (ed).style.transform = `translate3d(0, ${((1 - e) * 26).toFixed(1)}px, 0)`;
    });
  }

  onPointerDown(e) {
    if (!this.visible || this.daggerProgress < 0.35) return;
    const isTouch = e.pointerType === 'touch';
    this.daggerInteraction.dragging = true;
    this.daggerInteraction.pointerId = e.pointerId ?? null;
    this.daggerInteraction.isTouch = isTouch;
    this.daggerInteraction.touchGestureLocked = !isTouch;
    this.daggerInteraction.startX = e.clientX;
    this.daggerInteraction.startY = e.clientY;
    this.daggerInteraction.lastX = e.clientX;
    this.daggerInteraction.lastY = e.clientY;
    this.daggerInteraction.velX = 0;
    this.daggerInteraction.velY = 0;
    if (!isTouch) {
      this.hitboxEl?.classList.add('is-dragging');
    }
  }

  onPointerMove(e) {
    const d = this.daggerInteraction;
    if (!d.dragging) return;
    if (d.pointerId !== null && e.pointerId !== undefined && e.pointerId !== d.pointerId) return;

    if (d.isTouch && !d.touchGestureLocked) {
      const totalDx = Math.abs(e.clientX - d.startX);
      const totalDy = Math.abs(e.clientY - d.startY);
      if (totalDy > 8 && totalDy > totalDx * 0.9) {
        // Libera gesto vertical para o scroll nativo no celular
        d.dragging = false;
        d.pointerId = null;
        return;
      }
      if (totalDx < 7) return;
      d.touchGestureLocked = true;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      this.hitboxEl?.classList.add('is-dragging');
    }

    const dx = e.clientX - d.lastX;
    const dy = e.clientY - d.lastY;
    d.lastX = e.clientX;
    d.lastY = e.clientY;

    d.velY = clamp(dx * 0.014, -0.35, 0.35);
    d.velX = clamp(dy * 0.01, -0.25, 0.25);
    d.rotY += dx * 0.011;
    d.rotX = clamp(d.rotX + dy * 0.008, -0.58, 0.58);
  }

  onPointerUp() {
    if (!this.daggerInteraction.dragging) return;
    this.daggerInteraction.dragging = false;
    this.daggerInteraction.pointerId = null;
    this.daggerInteraction.touchGestureLocked = false;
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
      // Expande bounding box para 1.75x mantendo tamanho visual no shader via UV * 1.75 (0 cortes nas bordas)
      a.mesh.scale.set(rect.width * INK_QUAD_PAD, rect.height * INK_QUAD_PAD, 1);

      const u = a.material.uniforms;
      u.uTime.value = this.elapsedTime;
      u.uProgress.value = targetProgress;
      u.uHover.value = a.hover;
    }
  }

  /**
   * Atualiza câmera amortecida + banking + FOV + física da corrente + Adaga + Blood Ink (0 GPU quando oculta).
   * @param {number} dt
   * @param {number} [mouseX=0]
   * @param {number} [mouseY=0]
   */
  tick(dt, mouseX = 0, mouseY = 0) {
    if (
      this.disposed ||
      !this.visible ||
      !this.renderer ||
      !this.scene3d ||
      !this.camera3d
    ) {
      return;
    }

    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    this.elapsedTime += safeDt;
    this.mouseX = mouseX;
    this.mouseY = mouseY;

    if (this.bgMat) {
      this.bgMat.uniforms.uTime.value = this.elapsedTime;
    }

    // No Footer (>= 0.96), renderiza apenas Pass 1 (névoa obsidiana/carmesim a ~32% de intensidade, zero Pass 2/3)
    if (this.footerProgress >= 0.96) {
      this.audio?.updateDaggerDragFoley?.(0);
      this.renderer.info.reset();
      this.renderer.clear();
      if (this.bgScene && this.bgCamera) {
        this.renderer.render(this.bgScene, this.bgCamera);
      }
      return;
    }

    // 1. Damping do trilho triplo da câmera + adaptação portrait + micro-parallax + banking ±2.5° + respiração de FOV
    if (this.cameraPosCurve && this.cameraTargetCurve) {
      const view = this.getResponsiveView();
      this.cameraPosCurve.getPoint(this.camTargetRailU, this._desiredCamPos);
      this.cameraTargetCurve.getPoint(this.camTargetRailU, this._desiredCamLook);

      this._desiredCamPos.z += view.camZ - CAM_BASE_Z;
      this._desiredCamPos.x += mouseX * 0.30;
      this._desiredCamPos.y -= mouseY * 0.22;

      const camDamp = 1 - Math.exp(-9.5 * safeDt);
      this.camPosDamped.lerp(this._desiredCamPos, camDamp);
      this.camLookDamped.lerp(this._desiredCamLook, camDamp);
      this.camBankDamped = lerp(this.camBankDamped, this.camTargetBank, camDamp);
      this.camFovDamped = lerp(this.camFovDamped, this.camTargetFov, camDamp);

      this.camera3d.position.copy(this.camPosDamped);
      this.camera3d.lookAt(this.camLookDamped);
      this.camera3d.rotation.z += this.camBankDamped;

      if (Math.abs(this.camera3d.fov - this.camFovDamped) > 0.01) {
        this.camera3d.fov = this.camFovDamped;
        this.camera3d.updateProjectionMatrix();
      }
    }

    if (this.lightRig) {
      this.lightRig.position.y = this.camera3d.position.y;
    }

    // 2. Mola amortecida da corrente guiada pela velocidade do scroll
    const springAcc = -48.0 * this.chainSwayPos - 8.5 * this.chainSwayVel;
    this.chainSwayVel += springAcc * safeDt;
    this.chainSwayPos += this.chainSwayVel * safeDt;
    if (Math.abs(this.chainSwayPos) < 0.0005 && Math.abs(this.chainSwayVel) < 0.001) {
      this.chainSwayPos = 0;
      this.chainSwayVel = 0;
    } else {
      this.applyDynamicChainPose();
    }

    // 3. Adaga 3D interativa com drag, inércia/damping, respiração e Foley metálico Web Audio
    this.updateDaggerPlacement(this.camera3d.position.y);
    let daggerAngularSpeed = 0;
    if (this.daggerPivot && this.daggerPivot.visible) {
      const d = this.daggerInteraction;
      if (!d.dragging) {
        d.rotY += d.velY * safeDt * 12.0;
        d.rotX = clamp(d.rotX + d.velX * safeDt * 10.0, -0.58, 0.58);
        const damp = Math.exp(-4.2 * safeDt);
        d.velY *= damp;
        d.velX *= damp;
      }
      daggerAngularSpeed = Math.hypot(d.velX, d.velY);

      const idleBreathY = Math.sin(this.elapsedTime * 1.1) * 0.06;
      const idleTiltZ = Math.sin(this.elapsedTime * 0.75) * 0.035;
      this.daggerPivot.rotation.set(
        d.rotX + mouseY * 0.14,
        this.daggerBaseRotY + d.rotY + mouseX * 0.22 + idleBreathY,
        this.daggerBaseRotZ + idleTiltZ
      );
    }
    this.audio?.updateDaggerDragFoley?.(daggerAngularSpeed);

    this.syncInkPlanes(safeDt);
    this.renderCurrentFrame();
  }

  resize() {
    this.width = window.innerWidth || 1;
    this.height = window.innerHeight || 1;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    if (this.renderer) {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(this.width, this.height, false);
    }
    if (this.bgMat) {
      this.bgMat.uniforms.uResolution.value.set(this.width * dpr, this.height * dpr);
    }
    if (this.camera3d) {
      const view = this.getResponsiveView();
      this.camera3d.aspect = this.width / Math.max(1, this.height);
      this.camTargetFov = view.fovBase;
      this.camera3d.fov = view.fovBase;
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
      footerProgress: Number(this.footerProgress.toFixed(3)),
      progress: Number(this.currentProgress.toFixed(4)),
      cameraY: this.camera3d ? Number(this.camera3d.position.y.toFixed(2)) : null,
      cameraZ: this.camera3d ? Number(this.camera3d.position.z.toFixed(2)) : null,
      fov: this.camera3d ? Number(this.camera3d.fov.toFixed(2)) : null,
      bankDeg: Number(THREE.MathUtils.radToDeg(this.camBankDamped).toFixed(2)),
      revealedLinks: this.revealedLinks,
      totalLinks: this.totalLinks,
      linkScale: CHAIN_LINK_SCALE,
      linkSpacing: Number(CHAIN_LINK_STEP.toFixed(4)),
      frameDzStats: this.frameDzStats,
      toneMappingExposure: TONE_MAPPING_EXPOSURE,
      daggerLoaded: this.daggerLoaded,
      daggerVisible: Boolean(this.daggerPivot?.visible),
      daggerSide: this.daggerSide,
      daggerRotY: Number(this.daggerInteraction.rotY.toFixed(3)),
      atmosphereIntensity: Number(this._atmosphereIntensity.toFixed(2)),
      bgReveal: Number(this._bgReveal.toFixed(3)),
      headerRevealed: this.headerRevealed,
      chainPbr: {
        color: '#484e57',
        metalness: 0.9,
        roughness: 0.46,
        normalScale: 1.8,
        envMapIntensity: 1.25,
      },
      activeInkPlanes,
      texturesLoaded: this.texturesLoaded,
      drawCalls: this.renderer ? this.renderer.info.render.calls : 0,
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;

    if (this.resizeTimer !== null) {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = null;
    }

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
    this.bgMesh?.geometry?.dispose();
    this.bgMat?.dispose();
    this.masksTexA?.dispose();
    this.masksTexB?.dispose();
    this.envMapTex?.dispose();
    this.pmremGen?.dispose();
    this.headerRevealTl?.kill?.();
    this.daggerRimLight?.dispose?.();
    this.daggerGripFill?.dispose?.();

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
    this.bgScene = null;
    this.scene3d = null;
    this.inkScene = null;
  }
}
