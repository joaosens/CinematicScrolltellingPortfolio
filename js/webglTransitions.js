/**
 * WebGLTransitions — Único <canvas id="webgl-transition"> WebGL sobreposto a tudo
 * - Sandblast (Ato I -> Ato II dourado / Ato II -> Ato III cinza) com frost baixo
 *   para desintegrar diretamente o shot real sem véu cinza sólido.
 * - HeatShrink (Ato III -> Clímax Shot-6)
 * - Ink Bleed 100% Procedural (inspirado em refs/texture/ink.mp4):
 *   gotas grossas no canto superior esquerdo com fibras capilares orgânicas
 *   contaminando toda a cena até o #0A0B0E.
 */

import createTransition from 'https://esm.sh/gl-transition';
import transitions from 'https://esm.sh/gl-transitions';

const INK_VERT = `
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
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 6; i++) {
    v += a * noise(p);
    p = rot * p * 2.04 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return v;
}

float dropMask(vec2 uvAsp, vec2 centerAsp, float radius, float thresholdBias, float warpNoise, float fiberNoise) {
  vec2 delta = uvAsp - centerAsp;
  float dist = length(delta);
  float angle = atan(delta.y, delta.x);
  // Estrias capilares radiais simulando infiltração da tinta em fibras de papel
  float radialTendrils = sin(angle * 14.0 + warpNoise * 6.5) * 0.032 +
                         sin(angle * 29.0 - fiberNoise * 9.0) * 0.016;
  float edge = dist - (warpNoise * 0.24 + fiberNoise * 0.09 + radialTendrils) + thresholdBias;
  return smoothstep(radius, radius - 0.022, edge);
}

void main() {
  vec4 sceneCol = texture2D(u_from, v_uv);

  float p = clamp(u_progress, 0.0, 1.0);
  vec2 uvAsp = vec2(v_uv.x * u_aspect, v_uv.y);

  // Domain-warping multi-oitava para manchas orgânicas de nanquim
  vec2 q = vec2(fbm(uvAsp * 3.2), fbm(uvAsp * 3.2 + vec2(5.2, 1.3)));
  float warpNoise = fbm(uvAsp * 4.4 + q * 2.1);
  float fiberNoise = fbm(uvAsp * 14.0 - q * 1.4);

  // Gotas grossas caindo/espalhando a partir do canto superior esquerdo (WebGL UV y=1 é topo)
  float t1 = smoothstep(0.0, 0.92, p);
  float t2 = smoothstep(0.08, 0.95, p);
  float t3 = smoothstep(0.14, 0.98, p);
  float t4 = smoothstep(0.22, 1.00, p);

  float maxReach = max(u_aspect, 1.0) * 1.68;

  float m1 = dropMask(uvAsp, vec2(0.08 * u_aspect, 0.90), t1 * maxReach, 0.02, warpNoise, fiberNoise);
  float m2 = dropMask(uvAsp, vec2(0.21 * u_aspect, 0.84), t2 * maxReach * 0.92, 0.03, warpNoise, fiberNoise);
  float m3 = dropMask(uvAsp, vec2(0.05 * u_aspect, 0.72), t2 * maxReach * 0.88, 0.04, warpNoise, fiberNoise);
  float m4 = dropMask(uvAsp, vec2(0.30 * u_aspect, 0.93), t3 * maxReach * 0.86, 0.03, warpNoise, fiberNoise);
  float m5 = dropMask(uvAsp, vec2(0.16 * u_aspect, 0.64), t4 * maxReach * 0.96, 0.02, warpNoise, fiberNoise);

  // Respingos satélites que estouram perto das bordas das gotas maiores
  float splatter = smoothstep(0.68, 0.75, fiberNoise + p * 0.34) *
                   smoothstep(t1 * maxReach + 0.16, t1 * maxReach - 0.08, length(uvAsp - vec2(0.14 * u_aspect, 0.84)));

  float inkMask = max(max(max(m1, m2), max(m3, m4)), max(m5, splatter));
  inkMask *= smoothstep(0.0, 0.03, p);
  inkMask = mix(inkMask, 1.0, smoothstep(0.92, 0.995, p));

  // Leve escurecimento úmido na fronteira da gota antes da tinta sólida #0A0B0E
  float wetRim = smoothstep(0.15, 0.55, inkMask) * (1.0 - smoothstep(0.60, 0.95, inkMask));
  vec3 tintedScene = mix(sceneCol.rgb, sceneCol.rgb * 0.35, wetRim * 0.75);
  vec3 outRgb = mix(tintedScene, u_voidColor, smoothstep(0.18, 0.78, inkMask));

  gl_FragColor = vec4(outRgb, 1.0);
}
`;

export class WebGLTransitions {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: true,
    });

    this.width = 1;
    this.height = 1;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.fromCanvas = document.createElement('canvas');
    this.toCanvas = document.createElement('canvas');
    this.tempCanvas = document.createElement('canvas');

    this.fromCtx = this.fromCanvas.getContext('2d');
    this.toCtx = this.toCanvas.getContext('2d');
    this.tempCtx = this.tempCanvas.getContext('2d');

    this.sandblast = null;
    this.heatShrink = null;
    this.inkProgram = null;
    this.triBuffer = null;

    this.fromTex = null;
    this.toTex = null;

    this.capturedFromKey = null;
    this.capturedToKey = null;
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

    const sandblastDef = transitions.find((t) => t.name === 'Sandblast');
    const heatShrinkDef = transitions.find((t) => t.name === 'HeatShrink');

    if (sandblastDef) {
      this.sandblast = createTransition(gl, sandblastDef, { resizeMode: 'cover' });
    } else {
      console.warn('[WebGLTransitions] Shader Sandblast não encontrado em gl-transitions.');
    }

    if (heatShrinkDef) {
      this.heatShrink = createTransition(gl, heatShrinkDef, { resizeMode: 'cover' });
    } else {
      console.warn('[WebGLTransitions] Shader HeatShrink não encontrado em gl-transitions.');
    }

    this.inkProgram = this.compileInkProgram(gl);
    this.fromTex = this.createTextureWrapper(gl);
    this.toTex = this.createTextureWrapper(gl);
  }

  compileInkProgram(gl) {
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.error('[WebGLTransitions] Ink shader error:', gl.getShaderInfoLog(sh));
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, INK_VERT);
    const fs = compile(gl.FRAGMENT_SHADER, INK_FRAG);
    if (!vs || !fs) return null;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'a_pos');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('[WebGLTransitions] Ink link error:', gl.getProgramInfoLog(prog));
      return null;
    }

    return {
      program: prog,
      uFrom: gl.getUniformLocation(prog, 'u_from'),
      uProgress: gl.getUniformLocation(prog, 'u_progress'),
      uAspect: gl.getUniformLocation(prog, 'u_aspect'),
      uVoidColor: gl.getUniformLocation(prog, 'u_voidColor'),
    };
  }

  createTextureWrapper(gl) {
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
      new Uint8Array([10, 11, 14, 255])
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
    const w = window.innerWidth || 1;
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
      // Exclui folhas, trigos soltos e dente-de-leão para não congelarem nas transições WebGL
      if (el.closest('.wheat-wind-layer, .act3-leaves, .shot1-dandelion-wrap')) continue;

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

    // 4. Character com Frame Break 3D
    const charWrap = panelEl.querySelector('.impact-panel__character-wrap');
    if (charWrap) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(
        fRect.left + border,
        0,
        Math.max(1, fRect.width - border * 2),
        fRect.bottom - border
      );
      ctx.clip();

      const charCanvas = charWrap.querySelector('canvas');
      if (charCanvas) {
        this.drawMediaElement(ctx, charCanvas, getComputedStyle(charCanvas));
      }
      ctx.restore();
    }

    // 5. Vídeo ember.mp4 no Shot-4 (mix-blend-mode: screen)
    const emberVid = panelEl.querySelector('#shot4-ember-video');
    if (emberVid && emberVid.readyState >= 2) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(
        fRect.left + border,
        fRect.top,
        Math.max(1, fRect.width - border * 2),
        fRect.height - border
      );
      ctx.clip();
      ctx.globalCompositeOperation = 'screen';
      this.drawMediaElement(ctx, emberVid, getComputedStyle(emberVid));
      ctx.restore();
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
    if (this.visible) {
      this.visible = false;
      this.canvas.style.opacity = '0';
      this.canvas.style.visibility = 'hidden';
      this.invalidateCache();
    }
  }

  renderGlTransition(kind, key, fromScene, toScene, progress, params) {
    const gl = this.gl;
    const runner = kind === 'heatShrink' ? this.heatShrink : this.sandblast;
    if (!gl || !runner) return;

    this.show();

    const fromKey = `${key}-from`;
    const toKey = `${key}-to`;

    if (this.capturedFromKey !== fromKey) {
      this.captureScene(fromScene, this.fromCanvas, this.fromCtx);
      this.uploadTexture(this.fromTex, this.fromCanvas, this.fromCanvas.width, this.fromCanvas.height);
      this.capturedFromKey = fromKey;
    }

    if (this.capturedToKey !== toKey) {
      this.captureScene(toScene, this.toCanvas, this.toCtx);
      this.uploadTexture(this.toTex, this.toCanvas, this.toCanvas.width, this.toCanvas.height);
      this.capturedToKey = toKey;
    }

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

  renderInkBleed(fromScene, progress) {
    const gl = this.gl;
    const prog = this.inkProgram;
    if (!gl || !prog) return;

    this.show();

    const fromKey = 'climax-ink-from';
    if (this.capturedFromKey !== fromKey) {
      this.captureScene(fromScene, this.fromCanvas, this.fromCtx);
      this.uploadTexture(this.fromTex, this.fromCanvas, this.fromCanvas.width, this.fromCanvas.height);
      this.capturedFromKey = fromKey;
    }

    this.bindVertexAttrib();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(prog.program);
    gl.uniform1i(prog.uFrom, this.fromTex.bind(0));
    gl.uniform1f(prog.uProgress, Math.max(0, Math.min(1, progress)));
    gl.uniform1f(prog.uAspect, this.width / Math.max(1, this.height));
    gl.uniform3f(prog.uVoidColor, 10 / 255, 11 / 255, 14 / 255);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
