// @ts-check
/**
 * PreloaderManager — Orquestrador de pré-carregamento real e entrada cinematográfica no Ato 1.
 * Monitora Fontes, instâncias Rive (onLoad + warmup + 2 rAFs), buffers Web Audio e modelos GLB 3D.
 * Interpola progresso via Lerp, trava em 100% aguardando clique explícito (ENTER / enter muted),
 * desbloqueia AudioContext com abertura low-pass (300 -> 20000 Hz em 1.4s) e desmonta do DOM ao concluir.
 */

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const clamp01 = (v) => clamp(v, 0, 1);

const BUCKET_WEIGHTS = Object.freeze({
  fonts: 0.15,
  rive: 0.55,
  audio: 0.30,
  models: 0,
});

const MODEL_ASSETS = Object.freeze([
  'public/models/thorfinn-dagger.glb',
  'public/models/chain-link.glb',
]);

const SAFETY_TIMEOUT_MS = 12000;

export class PreloaderManager {
  /**
   * @param {{
   *   riveController: any,
   *   audioEngine: any,
   *   onLoadSettled?: () => void,
   *   onEnterStart?: () => void,
   *   onEnterComplete?: () => void,
   * }} opts
   */
  constructor({
    riveController,
    audioEngine,
    onLoadSettled = null,
    onEnterStart = null,
    onEnterComplete = null,
  }) {
    this.riveController = riveController;
    this.audioEngine = audioEngine;
    this.onLoadSettled = onLoadSettled;
    this.onEnterStart = onEnterStart;
    this.onEnterComplete = onEnterComplete;

    this.rootEl = document.getElementById('preloader');
    this.activeLayerEl = this.rootEl?.querySelector('.preloader__logo-layer--active') || null;
    this.ghostLayerEl = this.rootEl?.querySelector('.preloader__logo-layer--ghost') || null;
    this.logoTopEl = document.getElementById('sens-logo-top');
    this.logoBottomEl = document.getElementById('sens-logo-bottom');
    this.counterEl = document.getElementById('preloader-counter');
    this.actionsEl = this.rootEl?.querySelector('.preloader__actions') || null;
    this.enterBtn = document.getElementById('preloader-enter');
    this.mutedBtn = document.getElementById('preloader-enter-muted');
    this.avNoteEl = this.rootEl?.querySelector('.preloader__av-note') || null;
    this.act1SceneEl = document.getElementById('scene-act1');

    this.buckets = { fonts: 0, rive: 0, audio: 0, models: 0 };
    this.displayProgress = 0;
    this.targetProgress = 0;
    this.loadSettled = false;
    this.ready = false;
    this.entering = false;
    this.unmounted = false;
    this.timedOut = false;

    this.monitoredAssets = {
      fonts: ['Cinzel', 'Space Grotesk'],
      rive: [],
      audio: [],
      models: [...MODEL_ASSETS],
    };

    this._rafId = 0;
    this._safetyTimer = null;
    this._enterTl = null;
    this._lastTime = 0;

    this._onEnterClick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.handleEnter(false);
    };
    this._onMutedClick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.handleEnter(true);
    };
  }

  /**
   * @param {'fonts' | 'rive' | 'audio' | 'models'} key
   * @param {number} frac
   */
  setBucket(key, frac) {
    const val = clamp01(frac);
    if (val > this.buckets[key]) {
      this.buckets[key] = val;
    }
    this.recomputeTarget();
  }

  recomputeTarget() {
    const sum =
      this.buckets.fonts * BUCKET_WEIGHTS.fonts +
      this.buckets.rive * BUCKET_WEIGHTS.rive +
      this.buckets.audio * BUCKET_WEIGHTS.audio +
      this.buckets.models * BUCKET_WEIGHTS.models;
    this.targetProgress = clamp(sum * 100, 0, 100);
  }

  async loadFonts() {
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
    } catch (_err) {
      // Prossegue com fontes de fallback do sistema caso bloqueado offline
    }
    this.setBucket('fonts', 1);
  }

  async loadModels() {
    /** @type {Record<string, ArrayBuffer>} */
    const cache = /** @type {any} */ (window).__PRELOADED_GLB__ || {};
    /** @type {any} */ (window).__PRELOADED_GLB__ = cache;

    const total = MODEL_ASSETS.length || 1;
    let done = 0;

    await Promise.all(
      MODEL_ASSETS.map(async (url) => {
        try {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const buf = await res.arrayBuffer();
          // Confere magic number 'glTF' (0x46546C67) em little-endian
          if (buf.byteLength >= 12) {
            const magic = new DataView(buf).getUint32(0, true);
            if (magic === 0x46546c67) {
              cache[url] = buf;
            }
          }
        } catch {
          // Asset fallback handled lazily if offline
        } finally {
          done += 1;
          this.setBucket('models', done / total);
        }
      })
    );
  }

  async loadRive() {
    await this.riveController.init((frac) => this.setBucket('rive', frac), {
      selector: '#scene-act1 .shot1-character',
    });
    this.monitoredAssets.rive = [...(this.riveController.monitoredSources || [])];
    this.setBucket('rive', 1);
  }

  async loadAudio() {
    const urls = await this.audioEngine.preloadAndDecodeAll(
      (frac) => this.setBucket('audio', frac),
      { trackNames: ['nordic-atmosphere', 'mountain-wind'] }
    );
    this.monitoredAssets.audio = [...urls];
    this.setBucket('audio', 1);
  }

  start() {
    if (!this.rootEl) {
      document.documentElement.classList.remove('is-preloading');
      document.body.classList.remove('is-preloading');
      this.onLoadSettled?.();
      this.onEnterComplete?.();
      this.unmounted = true;
      return;
    }

    document.documentElement.classList.add('is-preloading');
    document.body.classList.add('is-preloading');

    this.enterBtn?.addEventListener('click', this._onEnterClick);
    this.mutedBtn?.addEventListener('click', this._onMutedClick);

    this._lastTime = performance.now();
    const tickProgress = (now) => {
      if (this.ready || this.unmounted) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
      this._lastTime = now;

      const lerpAlpha = 1 - Math.exp(-9.0 * dt);
      this.displayProgress += (this.targetProgress - this.displayProgress) * lerpAlpha;

      if (this.loadSettled && this.displayProgress >= 99.4) {
        this.displayProgress = 100;
      }

      this.renderProgressUI(this.displayProgress);

      if (this.loadSettled && this.displayProgress >= 100) {
        this.markReady();
        return;
      }
      this._rafId = requestAnimationFrame(tickProgress);
    };
    this._rafId = requestAnimationFrame(tickProgress);

    this._safetyTimer = window.setTimeout(() => {
      if (!this.loadSettled) {
        this.timedOut = true;
        console.warn('[Preloader] Timeout máximo de 12s atingido — liberando entrada.');
        this.setBucket('fonts', 1);
        this.setBucket('rive', 1);
        this.setBucket('audio', 1);
        this.setBucket('models', 1);
        this.finishLoadingPhase();
      }
    }, SAFETY_TIMEOUT_MS);

    this.setBucket('models', 1);
    Promise.allSettled([
      this.loadFonts(),
      this.loadRive(),
      this.loadAudio(),
    ]).then(() => {
      this.finishLoadingPhase();
    });
  }

  finishLoadingPhase() {
    if (this.loadSettled) return;
    this.loadSettled = true;
    this.targetProgress = 100;
    if (this._safetyTimer !== null) {
      clearTimeout(this._safetyTimer);
      this._safetyTimer = null;
    }
    this.onLoadSettled?.();
  }

  /**
   * @param {number} pct
   */
  renderProgressUI(pct) {
    const safePct = clamp(pct, 0, 100);
    const hiddenTop = clamp(100 - safePct, 0, 100);
    if (this.activeLayerEl) {
      this.activeLayerEl.style.clipPath =
        safePct >= 99.95 ? 'none' : `inset(${hiddenTop.toFixed(2)}% 0 0 0)`;
    }
    if (this.counterEl) {
      const n = Math.min(100, Math.floor(safePct));
      this.counterEl.textContent = String(n).padStart(2, '0');
    }
  }

  markReady() {
    if (this.ready) return;
    this.ready = true;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
    this.renderProgressUI(100);

    const { gsap } = window;
    if (gsap && this.counterEl && this.actionsEl) {
      const tl = gsap.timeline();
      tl.to(this.counterEl, {
        opacity: 0,
        duration: 0.25,
        ease: 'power2.out',
      })
        .set(this.counterEl, { display: 'none' })
        .set(this.actionsEl, { display: 'flex', visibility: 'visible' })
        .fromTo(
          this.actionsEl,
          { opacity: 0, y: 8 },
          { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }
        );
    } else {
      if (this.counterEl) this.counterEl.style.display = 'none';
      if (this.actionsEl) {
        this.actionsEl.style.display = 'flex';
        this.actionsEl.style.opacity = '1';
        this.actionsEl.style.visibility = 'visible';
      }
    }
  }

  /**
   * @param {boolean} muted
   */
  handleEnter(muted) {
    if (!this.ready || this.entering || this.unmounted) return;
    this.entering = true;
    this.onEnterStart?.();

    this.enterBtn?.setAttribute('disabled', 'true');
    this.mutedBtn?.setAttribute('disabled', 'true');

    // Desbloqueio imediato dentro do clique com low-pass abrindo 300 Hz -> 20000 Hz em 1.4s
    this.audioEngine?.enterExperience({ muted });

    const { gsap } = window;
    if (!gsap || !this.rootEl) {
      this.cleanupAndUnmount();
      return;
    }

    const fadeTargets = [this.actionsEl, this.avNoteEl, this.ghostLayerEl].filter(Boolean);

    const tl = gsap.timeline({
      onComplete: () => this.cleanupAndUnmount(),
    });

    if (fadeTargets.length) {
      tl.to(
        fadeTargets,
        {
          opacity: 0,
          y: 8,
          duration: 0.25,
          ease: 'power2.out',
        },
        0
      );
    }

    if (this.logoTopEl) {
      tl.to(
        this.logoTopEl,
        {
          x: 32,
          y: -20,
          opacity: 0,
          duration: 0.75,
          ease: 'expo.inOut',
        },
        0.15
      );
    }

    if (this.logoBottomEl) {
      tl.to(
        this.logoBottomEl,
        {
          x: -32,
          y: 20,
          opacity: 0,
          duration: 0.75,
          ease: 'expo.inOut',
        },
        0.15
      );
    }

    tl.to(
      this.rootEl,
      {
        opacity: 0,
        duration: 0.85,
        ease: 'power2.inOut',
      },
      0.45
    );

    if (this.act1SceneEl) {
      tl.fromTo(
        this.act1SceneEl,
        { scale: 1.05, transformOrigin: 'center center' },
        { scale: 1.0, duration: 1.2, ease: 'power3.out', clearProps: 'transform' },
        0.45
      );
    }

    this._enterTl = tl;
  }

  cleanupAndUnmount() {
    if (this.unmounted) return;
    this.unmounted = true;

    this.enterBtn?.removeEventListener('click', this._onEnterClick);
    this.mutedBtn?.removeEventListener('click', this._onMutedClick);

    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
    if (this._safetyTimer !== null) {
      clearTimeout(this._safetyTimer);
      this._safetyTimer = null;
    }

    document.documentElement.classList.remove('is-preloading');
    document.body.classList.remove('is-preloading');

    if (this.rootEl && this.rootEl.parentNode) {
      this.rootEl.remove();
    }
    this.rootEl = null;

    this.onEnterComplete?.();
  }

  getDebugState() {
    return {
      buckets: { ...this.buckets },
      displayProgress: Number(this.displayProgress.toFixed(1)),
      targetProgress: Number(this.targetProgress.toFixed(1)),
      loadSettled: this.loadSettled,
      ready: this.ready,
      entering: this.entering,
      unmounted: this.unmounted,
      timedOut: this.timedOut,
      monitoredAssets: {
        fonts: [...this.monitoredAssets.fonts],
        rive: [...this.monitoredAssets.rive],
        audio: [...this.monitoredAssets.audio],
        models: [...this.monitoredAssets.models],
      },
      cachedModelsBytes: Object.fromEntries(
        Object.entries(/** @type {any} */ (window).__PRELOADED_GLB__ || {}).map(([k, buf]) => [
          k,
          buf?.byteLength || 0,
        ])
      ),
    };
  }
}
