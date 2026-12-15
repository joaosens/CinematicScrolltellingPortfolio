/**
 * WebGLTransitions — Único <canvas id="webgl-transition"> WebGL sobreposto a tudo
 * - CloudDive (Ato I -> Ato II) com captura segura de origem e destino ao vivo em tempo real
 * - DarkInkWipe (Ato II -> Ato III): varredura seca e orgânica de tinta escura / fumaça obsidiana (zero fogo laranja)
 * - HeatShrink (Ato III -> Clímax Shot-6)
 * - Ink Bleed 100% Orgânico via Texturelabs (blood-masks-a.webp / blood-masks-b.webp + domain-warped fBm dissolve):
 *   contamina do canto superior esquerdo para todo o quadro até o fundo obsidiana #040406 -> Etapa 2.
 */

import createTransition from 'https://esm.sh/gl-transition';
import transitions from 'https://esm.sh/gl-transitions';
import { DEFAULT_ENV, getEffectiveDpr } from '../config/envConfig.js?v=20261213-9';

const FULLSCREEN_VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
  v_uv = 0.5 * (a_pos + vec2(1.0));
}
`;

const INK_FRAG = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_from;
uniform sampler2D u_masksA;
uniform sampler2D u_masksB;
uniform float u_masksReady;
uniform float u_progress;
uniform float u_aspect;
uniform vec3 u_voidColor;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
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
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.04 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return v;
}

vec2 rotateUv(vec2 uv, vec2 pivot, float ang) {
  float cs = cos(ang);
  float sn = sin(ang);
  vec2 d = uv - pivot;
  return vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs) + pivot;
}

float sampleTextureMask(vec2 uv, float ch, vec4 mA, vec4 mB) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
  if (ch < 0.5) return mA.r;
  if (ch < 1.5) return mA.g;
  if (ch < 2.5) return mA.b;
  if (ch < 3.5) return mA.a;
  return mB.r;
}

void main() {
  vec4 sceneCol = texture2D(u_from, v_uv);
  float p = clamp(u_progress, 0.0, 1.0);
  if (p <= 0.002) {
    gl_FragColor = vec4(sceneCol.rgb, 1.0);
    return;
  }

  vec2 uvAsp = vec2(v_uv.x * u_aspect, v_uv.y);

  // Domain-warped fBm UV distortion para bordas fibrosas/capilares orgânicas (sem círculos geométricos)
  vec2 q = vec2(fbm(uvAsp * 3.1 + vec2(1.7, 9.2)), fbm(uvAsp * 3.1 + vec2(8.3, 2.8)));
  vec2 r = vec2(
    fbm(uvAsp * 6.2 + 2.2 * q + vec2(4.1, 3.6)),
    fbm(uvAsp * 6.2 + 2.2 * q + vec2(11.4, 5.2))
  );
  float capNoise = fbm(uvAsp * 8.5 + r * 2.1);
  float fineFibers = fbm(uvAsp * 22.0 - r * 1.4);

  // Origem no canto superior esquerdo (v_uv = (0, 1)) contaminando organicamente até o extremo oposto
  vec2 warpedUv = v_uv + (q - 0.5) * 0.16 + (r - 0.5) * 0.09;
  float distTopLeft = length(vec2(warpedUv.x * u_aspect, (1.0 - warpedUv.y)) - vec2(0.06 * u_aspect, 0.08));
  float maxReach = length(vec2(u_aspect, 1.0)) * 1.12;
  float normDist = distTopLeft / max(0.001, maxReach);

  // Múltiplas amostragens das texturas Texturelabs empacotadas (R/G/B/A de masksA + R de masksB)
  vec2 uv1 = clamp(rotateUv(v_uv, vec2(0.24, 0.78), -0.22) * vec2(1.05, 1.05) + (r - 0.5) * 0.08, 0.0, 1.0);
  vec2 uv2 = clamp(rotateUv(v_uv, vec2(0.55, 0.52), 0.48) * vec2(0.95, 0.95) - (q - 0.5) * 0.09, 0.0, 1.0);
  vec2 uv3 = clamp(rotateUv(v_uv, vec2(0.76, 0.28), -0.74) * vec2(1.12, 1.12) + (r - 0.5) * 0.07, 0.0, 1.0);

  vec4 mA1 = texture2D(u_masksA, uv1);
  vec4 mB1 = texture2D(u_masksB, uv1);
  vec4 mA2 = texture2D(u_masksA, uv2);
  vec4 mA3 = texture2D(u_masksA, uv3);

  float rawMask = 0.0;
  if (u_masksReady > 0.5) {
    float splashA = sampleTextureMask(uv1, 0.0, mA1, mB1);
    float splashB = sampleTextureMask(uv2, 2.0, mA2, mB1);
    float splashC = sampleTextureMask(uv3, 4.0, mA3, mB1);
    float splashD = sampleTextureMask(uv1, 1.0, mA1, mB1);
    rawMask = max(max(splashA * 0.92, splashB * 0.88), max(splashC * 0.85, splashD * 0.80));
  } else {
    rawMask = smoothstep(0.25, 0.78, capNoise * 0.75 + fineFibers * 0.25);
  }

  // Avanço orgânico com pontas capilares da textura Texturelabs + fBm domain warp
  float waveFront = pow(p, 0.92) * 1.48;
  float inkReach = normDist - (rawMask * 0.44 + capNoise * 0.26 + fineFibers * 0.11 - 0.22);
  float inkMask = smoothstep(waveFront + 0.06, waveFront - 0.08, inkReach);

  // Respingos orgânicos secundários surgindo próximos à frente de tinta
  float splatter = smoothstep(0.42, 0.76, rawMask) * smoothstep(normDist - 0.32, normDist + 0.04, waveFront);
  inkMask = max(inkMask, splatter * 0.96);

  inkMask *= smoothstep(0.0, 0.03, p);
  inkMask = mix(inkMask, 1.0, smoothstep(0.91, 0.995, p));

  // Aura úmida carmesim escura (#260306) na fronteira capilar antes do nanquim sólido (#040406)
  float wetRim = smoothstep(0.08, 0.44, inkMask) * (1.0 - smoothstep(0.54, 0.92, inkMask));
  vec3 wetCrimson = vec3(0.149, 0.012, 0.024); // #260306
  vec3 stained = mix(sceneCol.rgb, mix(sceneCol.rgb * 0.35, wetCrimson, 0.55), wetRim * 0.82);

  vec3 inkVoid = mix(vec3(0.016, 0.016, 0.024), u_voidColor, smoothstep(0.65, 1.0, p));
  vec3 outRgb = mix(stained, inkVoid, smoothstep(0.24, 0.78, inkMask));

  gl_FragColor = vec4(outRgb, 1.0);
}
`;

const DARK_WIPE_FRAG = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_from;
uniform sampler2D u_to;
uniform sampler2D u_masksA;
uniform float u_masksReady;
uniform float u_progress;
uniform float u_aspect;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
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
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.02 + vec2(9.2, 5.4);
    a *= 0.5;
  }
  return v;
}

void main() {
  float p = clamp(u_progress, 0.0, 1.0);
  vec2 uvAsp = vec2(v_uv.x * u_aspect, v_uv.y);

  float smoke = fbm(uvAsp * 3.8 + vec2(p * 1.4, -p * 0.9));
  float fine = fbm(uvAsp * 11.0 - vec2(smoke * 1.3));
  float texSplash = u_masksReady > 0.5
    ? texture2D(u_masksA, clamp(v_uv + (smoke - 0.5) * 0.08, 0.0, 1.0)).g
    : smoke;

  // Varredura diagonal seca e densa em fumaça obsidiana/nanquim (da base-dir para topo-esq)
  float diag = (v_uv.x * 0.38 + (1.0 - v_uv.y) * 0.62);
  float field = diag - (smoke * 0.24 + fine * 0.12 + texSplash * 0.18 - 0.22);
  float front = mix(-0.22, 1.24, smoothstep(0.0, 1.0, p));

  float revealTo = smoothstep(front + 0.09, front - 0.10, field);
  float bandDark = smoothstep(front + 0.18, front + 0.01, field) * (1.0 - smoothstep(front - 0.02, front - 0.20, field));

  // Leve parallax anamórfico seco na saída e entrada
  vec2 fromUv = clamp(v_uv + vec2(0.0, -p * 0.025), 0.0, 1.0);
  vec2 toUv = clamp(v_uv + vec2(0.0, (1.0 - p) * 0.025), 0.0, 1.0);
  vec3 fromCol = texture2D(u_from, fromUv).rgb;
  vec3 toCol = texture2D(u_to, toUv).rgb;

  vec3 base = mix(fromCol, toCol, revealTo);
  vec3 obsidianSmoke = mix(vec3(0.016, 0.016, 0.024), vec3(0.141, 0.016, 0.027), fine * 0.45);
  vec3 outCol = mix(base, obsidianSmoke, bandDark * 0.92);

  gl_FragColor = vec4(outCol, 1.0);
}
`;

export class WebGLTransitions {
  constructor(canvas, env = DEFAULT_ENV) {
    this.canvas = canvas;
    this.env = env;
    this.gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: true,
    });

    this.width = 1;
    this.height = 1;
    this.dpr = getEffectiveDpr(env);

    this.fromCanvas = document.createElement('canvas');
    this.toCanvas = document.createElement('canvas');
    this.tempCanvas = document.createElement('canvas');

    this.fromCtx = this.fromCanvas.getContext('2d');
    this.toCtx = this.toCanvas.getContext('2d');
    this.tempCtx = this.tempCanvas.getContext('2d');

    this.cloudDive = null;
    this.darkWipeProgram = null;
    this.heatShrink = null;
    this.inkProgram = null;
    this.triBuffer = null;

    this.fromTex = null;
    this.toTex = null;
    this.inkMasksATex = null;
    this.inkMasksBTex = null;
    this.masksLoadedCount = 0;

    this.capturedFromKey = null;
    this.capturedToKey = null;
    this.activeMode = null;
    this.lastGlArgs = null;
    this.visible = false;

    this.initWebGL();
    this.resize();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(document.documentElement);
  }

  initWebGL() {
    const gl = this.gl;
    if (!gl) {
      console.error('[WebGLTransitions] Contexto WebGL indisponível.');
      return;
    }

    this.triBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.triBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 4, 4, -1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const cloudDiveDef = transitions.find((t) => t.name === 'CloudDive');
    const heatShrinkDef = transitions.find((t) => t.name === 'HeatShrink');

    if (cloudDiveDef) {
      this.cloudDive = createTransition(gl, cloudDiveDef, { resizeMode: 'cover' });
    } else {
      console.warn('[WebGLTransitions] Shader CloudDive não encontrado em gl-transitions.');
    }

    if (heatShrinkDef) {
      this.heatShrink = createTransition(gl, heatShrinkDef, { resizeMode: 'cover' });
    } else {
      console.warn('[WebGLTransitions] Shader HeatShrink não encontrado em gl-transitions.');
    }

    this.inkProgram = this.compileInkProgram(gl);
    this.darkWipeProgram = this.compileDarkWipeProgram(gl);
    this.fromTex = this.createTextureWrapper(gl);
    this.toTex = this.createTextureWrapper(gl);
    this.inkMasksATex = this.createTextureWrapper(gl, new Uint8Array([255, 255, 255, 255]));
    this.inkMasksBTex = this.createTextureWrapper(gl, new Uint8Array([255, 255, 255, 255]));
    this.loadInkMaskTextures();
  }

  compileShaderProgram(gl, vertSrc, fragSrc, label) {
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.error(`[WebGLTransitions] ${label} shader error:`, gl.getShaderInfoLog(sh));
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, vertSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
    if (!vs || !fs) return null;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'a_pos');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error(`[WebGLTransitions] ${label} link error:`, gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  compileInkProgram(gl) {
    const prog = this.compileShaderProgram(gl, FULLSCREEN_VERT, INK_FRAG, 'Ink');
    if (!prog) return null;

    return {
      program: prog,
      uFrom: gl.getUniformLocation(prog, 'u_from'),
      uMasksA: gl.getUniformLocation(prog, 'u_masksA'),
      uMasksB: gl.getUniformLocation(prog, 'u_masksB'),
      uMasksReady: gl.getUniformLocation(prog, 'u_masksReady'),
      uProgress: gl.getUniformLocation(prog, 'u_progress'),
      uAspect: gl.getUniformLocation(prog, 'u_aspect'),
      uVoidColor: gl.getUniformLocation(prog, 'u_voidColor'),
    };
  }

  compileDarkWipeProgram(gl) {
    const prog = this.compileShaderProgram(gl, FULLSCREEN_VERT, DARK_WIPE_FRAG, 'DarkWipe');
    if (!prog) return null;

    return {
      program: prog,
      uFrom: gl.getUniformLocation(prog, 'u_from'),
      uTo: gl.getUniformLocation(prog, 'u_to'),
      uMasksA: gl.getUniformLocation(prog, 'u_masksA'),
      uMasksReady: gl.getUniformLocation(prog, 'u_masksReady'),
      uProgress: gl.getUniformLocation(prog, 'u_progress'),
      uAspect: gl.getUniformLocation(prog, 'u_aspect'),
    };
  }

  loadInkMaskTextures() {
    const load = (url, targetWrapper) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (!this.gl || !targetWrapper) return;
        this.uploadTexture(targetWrapper, img, img.naturalWidth || img.width, img.naturalHeight || img.height);
        this.masksLoadedCount += 1;
      };
      img.src = url;
    };
    load('public/textures/blood-masks-a.webp', this.inkMasksATex);
    load('public/textures/blood-masks-b.webp', this.inkMasksBTex);
  }

  createTextureWrapper(gl, initialRgba = null) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      initialRgba || new Uint8Array([10, 11, 14, 255])
    );

    return {
      tex,
      shape: [1, 1],
      bind(unit) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        return unit;
      },
    };
  }

  uploadTexture(wrapper, source, w, h) {
    const gl = this.gl;
    if (!gl || !wrapper) return;
    gl.bindTexture(gl.TEXTURE_2D, wrapper.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    wrapper.shape[0] = w;
    wrapper.shape[1] = h;
  }

  resize() {
    this.dpr = Math.min(getEffectiveDpr(this.env), 1.0);
    const w = document.documentElement.clientWidth || window.innerWidth || 1;
    const h = window.innerHeight || 1;
    this.width = w;
    this.height = h;

    const pw = Math.max(1, Math.round(w * this.dpr));
    const ph = Math.max(1, Math.round(h * this.dpr));

    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }

    for (const c of [this.fromCanvas, this.toCanvas, this.tempCanvas]) {
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
    }

    if (this.gl) {
      this.gl.viewport(0, 0, pw, ph);
    }

    this.invalidateCache();
  }

  invalidateCache() {
    this.capturedFromKey = null;
    this.capturedToKey = null;
  }

  captureScene(sceneEl, targetCanvas, targetCtx) {
    if (!sceneEl || !targetCtx) return;

    const w = targetCanvas.width;
    const h = targetCanvas.height;
    targetCtx.clearRect(0, 0, w, h);

    const sceneBg = getComputedStyle(sceneEl).backgroundColor || '#0A0B0E';
    targetCtx.fillStyle = sceneBg;
    targetCtx.fillRect(0, 0, w, h);

    const focusTarget = sceneEl.querySelector('.act-focus-target');
    const act3Backdrop = sceneEl.querySelector('.act3-backdrop-group');
    const mainGroup = focusTarget || act3Backdrop || sceneEl;

    this.drawFilteredContainer(mainGroup, targetCtx, w, h);

    // Macro Trunk do Ato III (fora do act3-backdrop-group)
    const macroTrunk = sceneEl.querySelector('#act3-macro-trunk');
    if (macroTrunk) {
      const style = getComputedStyle(macroTrunk);
      targetCtx.save();
      targetCtx.filter = style.filter && style.filter !== 'none' ? style.filter : 'none';
      this.drawMediaElement(targetCtx, macroTrunk, style);
      targetCtx.restore();
    }

    // Impact Panel visível (Shot-2 ou Shot-4)
    const impactPanel = sceneEl.querySelector('.impact-panel');
    if (impactPanel) {
      const pStyle = getComputedStyle(impactPanel);
      const opacity = parseFloat(pStyle.opacity || '0');
      if (opacity > 0.02 && pStyle.display !== 'none') {
        this.drawImpactPanel(targetCtx, impactPanel, opacity);
      }
    }

    // Balão Graphic Novel visível no Shot-6 antes do Ink Bleed
    const balloon = sceneEl.querySelector('#shot6-balloon');
    if (balloon) {
      const bStyle = getComputedStyle(balloon);
      const bOpacity = parseFloat(bStyle.opacity || '0');
      if (bOpacity > 0.02 && bStyle.visibility !== 'hidden' && bStyle.display !== 'none') {
        this.drawSpeechBalloon(targetCtx, balloon, bStyle, bOpacity);
      }
    }
  }

  drawSpeechBalloon(ctx, balloonEl, bStyle, opacity) {
    const rect = balloonEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const textEl = balloonEl.querySelector('.shot6-balloon__text');
    const textOpacity = textEl ? parseFloat(getComputedStyle(textEl).opacity || '1') : 1;

    ctx.save();
    ctx.globalAlpha = opacity;

    // 1. Caixa retangular seca (#FAF9F5 + borda 1.5px #111111) com clip interno
    ctx.beginPath();
    ctx.rect(rect.left, rect.top, rect.width, rect.height);
    ctx.clip();

    ctx.fillStyle = bStyle.backgroundColor || '#FAF9F5';
    ctx.fillRect(rect.left, rect.top, rect.width, rect.height);

    // 2. Palavras alinhadas por baseline alfabética + centro exato da glyph box (zero salto vertical no Ink)
    if (textOpacity > 0.01) {
      const words = balloonEl.querySelectorAll('.shot6-balloon__word');
      if (words.length > 0) {
        const refStyle = getComputedStyle(words[0]);
        ctx.font = `${refStyle.fontWeight || 500} ${refStyle.fontSize || '14px'} ${refStyle.fontFamily || 'Space Grotesk, sans-serif'}`;
        ctx.textBaseline = 'alphabetic';
        if ('letterSpacing' in ctx) {
          ctx.letterSpacing = refStyle.letterSpacing || '0.06em';
        }
        const m = ctx.measureText('HI');
        const halfGlyphHeight = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) * 0.5;

        ctx.save();
        ctx.globalAlpha = opacity * textOpacity;
        for (let i = 0; i < words.length; i++) {
          const wordEl = words[i];
          const wRect = wordEl.getBoundingClientRect();
          const wStyle = getComputedStyle(wordEl);
          ctx.fillStyle = wordEl.classList.contains('is-crimson') ? '#B91C1C' : wStyle.color || '#111111';
          const baselineY = wRect.top + wRect.height * 0.5 + halfGlyphHeight;
          ctx.fillText(wordEl.textContent || '', wRect.left, baselineY);
        }
        ctx.restore();
      }
    }

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#111111';
    ctx.strokeRect(rect.left + 0.75, rect.top + 0.75, rect.width - 1.5, rect.height - 1.5);
    ctx.restore();
  }

  drawFilteredContainer(container, targetCtx, w, h) {
    const cStyle = getComputedStyle(container);
    const hasFilter = cStyle.filter && cStyle.filter !== 'none';

    let drawCtx = targetCtx;
    if (hasFilter) {
      this.tempCtx.clearRect(0, 0, w, h);
      drawCtx = this.tempCtx;
    }

    const items = Array.from(container.querySelectorAll('img, canvas'));
    const sorted = items
      .map((el, index) => ({
        el,
        index,
        z: this.resolveEffectiveZ(el, container),
      }))
      .sort((a, b) => (a.z !== b.z ? a.z - b.z : a.index - b.index));

    for (const item of sorted) {
      const el = item.el;
      // Exclui trigos soltos, fonte Rive oculta, folhas e dente-de-leão nas transições WebGL
      if (el.closest('.wheat-riv-canvas, .shot3-stalk-source, .act3-leaves, .shot1-dandelion-wrap')) continue;

      const style = getComputedStyle(el);
      if (style.display === 'none' || parseFloat(style.opacity || '1') <= 0.01) continue;

      drawCtx.save();
      drawCtx.globalAlpha = parseFloat(style.opacity || '1');
      if (style.filter && style.filter !== 'none') {
        drawCtx.filter = style.filter;
      }
      this.drawMediaElement(drawCtx, el, style);
      drawCtx.restore();
    }

    if (hasFilter) {
      targetCtx.save();
      targetCtx.filter = cStyle.filter;
      targetCtx.drawImage(this.tempCanvas, 0, 0, w, h);
      targetCtx.restore();
    }
  }

  resolveEffectiveZ(el, stopAt) {
    let cur = el;
    let z = 0;
    while (cur && cur !== stopAt && cur !== document.body) {
      const zi = parseInt(getComputedStyle(cur).zIndex, 10);
      if (!Number.isNaN(zi)) z += zi * 10;
      cur = cur.parentElement;
    }
    return z;
  }

  drawImpactPanel(ctx, panelEl, panelOpacity) {
    const frameEl = panelEl.querySelector('.impact-panel__frame');
    if (!frameEl) return;
    const fRect = frameEl.getBoundingClientRect();
    if (fRect.width <= 0 || fRect.height <= 0) return;

    ctx.save();
    ctx.globalAlpha = panelOpacity;

    // 1. Apenas UMA sombra dura de HQ (18px, 20px)
    ctx.fillStyle = '#000000';
    ctx.fillRect(fRect.left + 18, fRect.top + 20, fRect.width, fRect.height);

    // 2. Conteúdo interno recortado dentro da borda de 8px
    const border = 8;
    ctx.save();
    ctx.beginPath();
    ctx.rect(
      fRect.left + border,
      fRect.top + border,
      Math.max(1, fRect.width - border * 2),
      Math.max(1, fRect.height - border * 2)
    );
    ctx.clip();

    ctx.fillStyle = '#000000';
    ctx.fillRect(fRect.left, fRect.top, fRect.width, fRect.height);

    const frameBg = frameEl.querySelector('.impact-panel__bg');
    if (frameBg) {
      const bgStyle = getComputedStyle(frameBg);
      ctx.save();
      ctx.filter = bgStyle.filter && bgStyle.filter !== 'none' ? bgStyle.filter : 'none';
      this.drawMediaElement(ctx, frameBg, bgStyle);
      ctx.restore();
    }

    const seeds = frameEl.querySelectorAll('.seed-sprite img');
    for (const sImg of seeds) {
      this.drawMediaElement(ctx, sImg, getComputedStyle(sImg));
    }
    ctx.restore();

    // 3. Borda escura (antes do character para permitir Frame Break no topo)
    ctx.strokeStyle = '#040507';
    ctx.lineWidth = border;
    ctx.strokeRect(
      fRect.left + border * 0.5,
      fRect.top + border * 0.5,
      fRect.width - border,
      fRect.height - border
    );

    // 4. Character com Frame Break 3D (laterais/base cobertos abaixo pela borda de z:7)
    const charWrap = panelEl.querySelector('.impact-panel__character-wrap');
    if (charWrap) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(
        fRect.left,
        0,
        fRect.width,
        fRect.bottom
      );
      ctx.clip();

      const charCanvas = charWrap.querySelector('canvas');
      if (charCanvas) {
        this.drawMediaElement(ctx, charCanvas, getComputedStyle(charCanvas));
      }
      ctx.restore();
    }

    // 4b. Moldura esquerda/direita/base sobre o personagem (espelha .impact-panel::after contra fresta 1px)
    ctx.strokeStyle = '#040507';
    ctx.lineWidth = border;
    ctx.beginPath();
    ctx.moveTo(fRect.left + border * 0.5, fRect.top);
    ctx.lineTo(fRect.left + border * 0.5, fRect.bottom - border * 0.5);
    ctx.lineTo(fRect.right - border * 0.5, fRect.bottom - border * 0.5);
    ctx.lineTo(fRect.right - border * 0.5, fRect.top);
    ctx.stroke();

    // 5. Vídeo ember.mp4 no Shot-4 (suavizado em tempCanvas com feather idêntico ao CSS)
    const emberVid = panelEl.querySelector('#shot4-ember-video');
    if (emberVid && emberVid.readyState >= 2) {
      const eRect = emberVid.getBoundingClientRect();
      if (eRect.width > 0 && eRect.height > 0 && this.tempCtx) {
        const tw = this.tempCanvas.width;
        const th = this.tempCanvas.height;
        const tctx = this.tempCtx;
        tctx.clearRect(0, 0, tw, th);
        tctx.save();
        tctx.filter = 'brightness(0.88) contrast(1.28) saturate(1.18)';
        this.drawMediaElement(tctx, emberVid, getComputedStyle(emberVid));
        tctx.filter = 'none';
        tctx.globalCompositeOperation = 'destination-in';

        const vGrad = tctx.createLinearGradient(0, eRect.top, 0, eRect.bottom);
        vGrad.addColorStop(0, 'rgba(0,0,0,0)');
        vGrad.addColorStop(0.14, 'rgba(0,0,0,0.45)');
        vGrad.addColorStop(0.30, 'rgba(0,0,0,1)');
        vGrad.addColorStop(0.84, 'rgba(0,0,0,1)');
        vGrad.addColorStop(1, 'rgba(0,0,0,0)');
        tctx.fillStyle = vGrad;
        tctx.fillRect(eRect.left, eRect.top, eRect.width, eRect.height);

        const hGrad = tctx.createLinearGradient(eRect.left, 0, eRect.right, 0);
        hGrad.addColorStop(0, 'rgba(0,0,0,0)');
        hGrad.addColorStop(0.10, 'rgba(0,0,0,1)');
        hGrad.addColorStop(0.90, 'rgba(0,0,0,1)');
        hGrad.addColorStop(1, 'rgba(0,0,0,0)');
        tctx.fillStyle = hGrad;
        tctx.fillRect(eRect.left, eRect.top, eRect.width, eRect.height);
        tctx.restore();

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.drawImage(this.tempCanvas, 0, 0, tw, th);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  drawMediaElement(ctx, el, style) {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const isImg = el.tagName === 'IMG';
    const isVid = el.tagName === 'VIDEO';
    if (isImg && (!el.complete || el.naturalWidth === 0)) return;
    if (isVid && el.readyState < 2) return;

    const natW = isImg ? el.naturalWidth : isVid ? el.videoWidth : el.width;
    const natH = isImg ? el.naturalHeight : isVid ? el.videoHeight : el.height;
    if (!natW || !natH) return;

    const fit = style.objectFit || 'fill';
    if (fit === 'cover' || fit === 'contain') {
      const boxRatio = rect.width / rect.height;
      const mediaRatio = natW / natH;
      let drawW = rect.width;
      let drawH = rect.height;

      if ((fit === 'cover' && mediaRatio > boxRatio) || (fit === 'contain' && mediaRatio < boxRatio)) {
        drawW = rect.height * mediaRatio;
      } else {
        drawH = rect.width / mediaRatio;
      }

      const [posX, posY] = this.parseObjectPosition(style.objectPosition);
      const dx = rect.left + (rect.width - drawW) * posX;
      const dy = rect.top + (rect.height - drawH) * posY;

      ctx.save();
      ctx.beginPath();
      ctx.rect(rect.left, rect.top, rect.width, rect.height);
      ctx.clip();
      ctx.drawImage(el, dx, dy, drawW, drawH);
      ctx.restore();
      return;
    }

    ctx.drawImage(el, rect.left, rect.top, rect.width, rect.height);
  }

  parseObjectPosition(objPos) {
    if (!objPos) return [0.5, 0.5];
    const parts = objPos.trim().split(/\s+/);
    const toRatio = (token, fallback) => {
      if (!token) return fallback;
      if (token === 'left' || token === 'top') return 0;
      if (token === 'center') return 0.5;
      if (token === 'right' || token === 'bottom') return 1;
      if (token.endsWith('%')) return parseFloat(token) / 100;
      return fallback;
    };
    return [toRatio(parts[0], 0.5), toRatio(parts[1], 0.5)];
  }

  bindVertexAttrib() {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.triBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  show() {
    if (!this.visible) {
      this.visible = true;
      this.canvas.style.opacity = '1';
      this.canvas.style.visibility = 'visible';
    }
  }

  hide() {
    this.activeMode = null;
    this.lastGlArgs = null;
    if (this.visible) {
      this.visible = false;
      this.canvas.style.opacity = '0';
      this.canvas.style.visibility = 'hidden';
      this.invalidateCache();
    }
  }

  isTransitionActive() {
    return this.visible && (this.activeMode === 'gl' || this.activeMode === 'darkWipe') && this.lastGlArgs !== null;
  }

  ensureFromCaptured(key, fromScene) {
    const fromKey = `${key}-from`;
    if (this.capturedFromKey !== fromKey && fromScene) {
      this.captureScene(fromScene, this.fromCanvas, this.fromCtx);
      this.uploadTexture(this.fromTex, this.fromCanvas, this.fromCanvas.width, this.fromCanvas.height);
      this.capturedFromKey = fromKey;
    }
  }

  redrawLiveDestination() {
    if (!this.isTransitionActive() || !this.lastGlArgs) return;
    const { kind, key, fromScene, toScene, progress, params } = this.lastGlArgs;
    if (kind === 'darkWipe') {
      this.renderDarkWipe(key, fromScene, toScene, progress);
      return;
    }
    this.renderGlTransition(kind, key, fromScene, toScene, progress, params);
  }

  renderGlTransition(kind, key, fromScene, toScene, progress, params) {
    const gl = this.gl;
    let runner = null;
    if (kind === 'cloudDive') runner = this.cloudDive;
    else if (kind === 'heatShrink') runner = this.heatShrink;
    if (!gl || !runner) return;

    this.show();
    this.activeMode = 'gl';
    this.lastGlArgs = { kind, key, fromScene, toScene, progress, params };

    this.ensureFromCaptured(key, fromScene);

    // Destino captura SEMPRE o frame ao vivo atual do ATO entrante (nunca estático do frame 0)
    this.captureScene(toScene, this.toCanvas, this.toCtx);
    this.uploadTexture(this.toTex, this.toCanvas, this.toCanvas.width, this.toCanvas.height);

    this.bindVertexAttrib();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    runner.draw(
      Math.max(0, Math.min(1, progress)),
      this.fromTex,
      this.toTex,
      this.canvas.width,
      this.canvas.height,
      params
    );
  }

  renderDarkWipe(key, fromScene, toScene, progress) {
    const gl = this.gl;
    const prog = this.darkWipeProgram;
    if (!gl || !prog) return;

    this.show();
    this.activeMode = 'darkWipe';
    this.lastGlArgs = { kind: 'darkWipe', key, fromScene, toScene, progress, params: {} };

    this.ensureFromCaptured(key, fromScene);
    this.captureScene(toScene, this.toCanvas, this.toCtx);
    this.uploadTexture(this.toTex, this.toCanvas, this.toCanvas.width, this.toCanvas.height);

    this.bindVertexAttrib();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(prog.program);
    gl.uniform1i(prog.uFrom, this.fromTex.bind(0));
    gl.uniform1i(prog.uTo, this.toTex.bind(1));
    gl.uniform1i(prog.uMasksA, this.inkMasksATex.bind(2));
    gl.uniform1f(prog.uMasksReady, this.masksLoadedCount >= 1 ? 1.0 : 0.0);
    gl.uniform1f(prog.uProgress, Math.max(0, Math.min(1, progress)));
    gl.uniform1f(prog.uAspect, this.width / Math.max(1, this.height));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  renderInkBleed(fromScene, progress) {
    const gl = this.gl;
    const prog = this.inkProgram;
    if (!gl || !prog) return;

    this.show();
    this.activeMode = 'ink';
    this.lastGlArgs = null;

    this.ensureFromCaptured('climax-ink', fromScene);

    this.bindVertexAttrib();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(prog.program);
    gl.uniform1i(prog.uFrom, this.fromTex.bind(0));
    gl.uniform1i(prog.uMasksA, this.inkMasksATex.bind(1));
    gl.uniform1i(prog.uMasksB, this.inkMasksBTex.bind(2));
    gl.uniform1f(prog.uMasksReady, this.masksLoadedCount >= 2 ? 1.0 : 0.0);
    gl.uniform1f(prog.uProgress, Math.max(0, Math.min(1, progress)));
    gl.uniform1f(prog.uAspect, this.width / Math.max(1, this.height));
    gl.uniform3f(prog.uVoidColor, 4 / 255, 4 / 255, 6 / 255);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
