/**
 * WebGLTransitions — Único <canvas id="webgl-transition"> WebGL sobreposto a tudo
 * Utiliza gl-transition + gl-transitions via ESM CDN para:
 * - Sandblast (Ato I -> Ato II dourado / Ato II -> Ato III cinza)
 * - HeatShrink (Ato III -> Clímax Shot-6)
 * E um shader WebGL auxiliar de Ink Bleed acoplado a refs/texture/ink.mp4
 * para o Clímax -> Portfólio (#0A0B0E).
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
uniform sampler2D u_ink;
uniform float u_progress;
uniform float u_hasVideo;
uniform vec3 u_voidColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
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
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec4 sceneCol = texture2D(u_from, v_uv);

  // Origem da contaminação no canto superior esquerdo (WebGL UV: x=0, y=1)
  vec2 topLeft = vec2(0.0, 1.0);
  float dist = length((v_uv - topLeft) * vec2(1.15, 1.0));
  float orgNoise = fbm(v_uv * 7.5) * 0.24 + fbm(v_uv * 18.0) * 0.08;
  float radialWave = smoothstep(u_progress * 1.92, u_progress * 1.92 - 0.14, dist - orgNoise);

  float inkMask = radialWave;

  if (u_hasVideo > 0.5) {
    vec3 inkSample = texture2D(u_ink, v_uv).rgb;
    float luma = dot(inkSample, vec3(0.299, 0.587, 0.114));
    float ink = 1.0 - luma;
    // Threshold nítido de nanquim preto sobre branco sem véu cinza intermediário
    float videoMask = smoothstep(0.28, 0.60, ink + smoothstep(0.62, 1.0, u_progress) * 0.95);
    inkMask = clamp(max(videoMask * step(0.02, u_progress), radialWave * smoothstep(0.55, 0.96, u_progress)), 0.0, 1.0);
  }

  inkMask *= smoothstep(0.0, 0.04, u_progress);
  inkMask = mix(inkMask, 1.0, smoothstep(0.92, 0.99, u_progress));

  vec3 outRgb = mix(sceneCol.rgb, u_voidColor, inkMask);
  gl_FragColor = vec4(outRgb, 1.0);
}
`;

export class WebGLTransitions {
  constructor(canvas, inkVideo) {
    this.canvas = canvas;
    this.inkVideo = inkVideo;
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
    this.inkTex = null;

    this.capturedFromKey = null;
    this.capturedToKey = null;
    this.lastSeekTime = -1;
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

    // Buffer de triângulo fullscreen exigido pelo gl-transition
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
    this.inkTex = this.createTextureWrapper(gl);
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
      uInk: gl.getUniformLocation(prog, 'u_ink'),
      uProgress: gl.getUniformLocation(prog, 'u_progress'),
      uHasVideo: gl.getUniformLocation(prog, 'u_hasVideo'),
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

    const wrapper = {
      tex,
      shape: [1, 1],
      bind(unit) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        return unit;
      },
    };
    return wrapper;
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

    // Buffers offscreen em resolução CSS 1x (rápido para drawImage e texturas WebGL nítidas)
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

  /**
   * Compositor 2D Offscreen: captura a cena respeitando transforms,
   * filtros CSS (Focus Pull / Rack Focus), object-fit e Frame Break.
   */
  captureScene(sceneEl, targetCanvas, targetCtx, riveController) {
    if (!sceneEl || !targetCtx) return;

    if (riveController) {
      riveController.renderSceneNow(sceneEl);
    }

    const w = targetCanvas.width;
    const h = targetCanvas.height;
    targetCtx.clearRect(0, 0, w, h);

    // Cor de fundo da cena (#FFFFFF no Shot-6, #0A0B0E ou tom base nas demais)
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

    // Impact Panel visível (Shot-2 ou Shot-4) com moldura, sombra e Frame Break 3D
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

    // Desenha todas as mídias do container respeitando z-index das camadas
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
      if (el.classList.contains('rive-stage__fallback')) {
        const parent = el.closest('.rive-stage');
        if (!parent || !parent.classList.contains('is-fallback')) continue;
      }
      const style = getComputedStyle(el);
      if (style.display === 'none' || parseFloat(style.opacity || '1') <= 0.01) continue;

      const parentLayer = el.closest('.wheat-wind-layer, .seed-cluster, .leaf-group, .shot1-dandelion');
      const layerOpacity = parentLayer ? parseFloat(getComputedStyle(parentLayer).opacity || '1') : 1;
      if (layerOpacity <= 0.01) continue;

      drawCtx.save();
      drawCtx.globalAlpha = parseFloat(style.opacity || '1') * layerOpacity;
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

    // 1. Sombra dura de HQ + fundo preto da moldura
    ctx.save();
    ctx.fillStyle = '#000000';
    ctx.shadowColor = 'rgba(0,0,0,0.95)';
    ctx.shadowBlur = 32;
    ctx.fillRect(fRect.left + 16, fRect.top + 18, fRect.width, fRect.height);
    ctx.restore();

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

    // Sementes do Shot-2 dentro da moldura, atrás do character
    const seeds = frameEl.querySelectorAll('.seed-sprite img');
    for (const sImg of seeds) {
      const sStyle = getComputedStyle(sImg);
      this.drawMediaElement(ctx, sImg, sStyle);
    }
    ctx.restore();

    // 3. Borda grossa escura (desenhada antes do character para permitir Frame Break no topo)
    ctx.strokeStyle = '#040507';
    ctx.lineWidth = border;
    ctx.strokeRect(
      fRect.left + border * 0.5,
      fRect.top + border * 0.5,
      fRect.width - border,
      fRect.height - border
    );

    // 4. Character com Frame Break 3D (laterais/base cortadas, topo livre para o cabelo sair!)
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

      const charMedia = charWrap.querySelector('.rive-stage.is-fallback')
        ? charWrap.querySelector('.rive-stage__fallback')
        : charWrap.querySelector('canvas');

      if (charMedia) {
        this.drawMediaElement(ctx, charMedia, getComputedStyle(charMedia));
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

  renderGlTransition(kind, key, fromScene, toScene, progress, params, riveController) {
    const gl = this.gl;
    const runner = kind === 'heatShrink' ? this.heatShrink : this.sandblast;
    if (!gl || !runner) return;

    this.show();

    const fromKey = `${key}-from`;
    const toKey = `${key}-to`;

    if (this.capturedFromKey !== fromKey) {
      this.captureScene(fromScene, this.fromCanvas, this.fromCtx, riveController);
      this.uploadTexture(this.fromTex, this.fromCanvas, this.fromCanvas.width, this.fromCanvas.height);
      this.capturedFromKey = fromKey;
    }

    if (this.capturedToKey !== toKey) {
      this.captureScene(toScene, this.toCanvas, this.toCtx, riveController);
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

  renderInkBleed(fromScene, progress, riveController) {
    const gl = this.gl;
    const prog = this.inkProgram;
    if (!gl || !prog) return;

    this.show();

    const fromKey = 'climax-ink-from';
    if (this.capturedFromKey !== fromKey) {
      this.captureScene(fromScene, this.fromCanvas, this.fromCtx, riveController);
      this.uploadTexture(this.fromTex, this.fromCanvas, this.fromCanvas.width, this.fromCanvas.height);
      this.capturedFromKey = fromKey;
    }

    const vid = this.inkVideo;
    let hasVideo = 0.0;
    if (vid && vid.readyState >= 2 && Number.isFinite(vid.duration) && vid.duration > 0) {
      const targetTime = Math.min(vid.duration - 0.04, Math.max(0, progress * (vid.duration - 0.04)));
      if (Math.abs(targetTime - this.lastSeekTime) > 0.03) {
        vid.currentTime = targetTime;
        this.lastSeekTime = targetTime;
      }
      this.uploadTexture(this.inkTex, vid, vid.videoWidth || 736, vid.videoHeight || 414);
      hasVideo = 1.0;
    }

    this.bindVertexAttrib();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(prog.program);
    gl.uniform1i(prog.uFrom, this.fromTex.bind(0));
    gl.uniform1i(prog.uInk, this.inkTex.bind(1));
    gl.uniform1f(prog.uProgress, Math.max(0, Math.min(1, progress)));
    gl.uniform1f(prog.uHasVideo, hasVideo);
    gl.uniform3f(prog.uVoidColor, 10 / 255, 11 / 255, 14 / 255);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
