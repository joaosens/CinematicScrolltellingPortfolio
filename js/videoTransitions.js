import { DEFAULT_ENV } from './envConfig.js';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/**
 * Gerencia as transições em vídeo (`refs/transition/ato1.mp4` e `ato2.mp4`)
 * com `mix-blend-mode: screen`, áudio sincronizado após primeira interação,
 * avanço acelerado (>= 3x no scroll) e expulsão GSAP nos últimos 300ms do ato1.
 */
export class VideoTransitions {
  constructor(env = DEFAULT_ENV) {
    this.env = env;
    this.audioUnlocked = false;
    this.activeKey = null;

    this.items = {
      ato1: {
        layer: document.getElementById('transition-layer-ato1'),
        video: document.getElementById('transition-video-ato1'),
        pushedOff: false,
        lastT: 0,
      },
      ato2: {
        layer: document.getElementById('transition-layer-ato2'),
        video: document.getElementById('transition-video-ato2'),
        pushedOff: false,
        lastT: 0,
      },
    };

    this.bindAudioUnlock();
  }

  bindAudioUnlock() {
    const unlock = () => {
      if (this.audioUnlocked) return;
      this.audioUnlocked = true;
      Object.values(this.items).forEach(({ video }) => {
        if (video) {
          video.muted = false;
          video.volume = 0.85;
        }
      });
    };

    const opts = { passive: true };
    window.addEventListener('wheel', unlock, opts);
    window.addEventListener('pointerdown', unlock, opts);
    window.addEventListener('touchstart', unlock, opts);
    window.addEventListener('keydown', unlock, opts);
  }

  resetTransform(item) {
    if (!item || !item.layer || !item.video) return;
    if (window.gsap) {
      window.gsap.killTweensOf(item.video);
      window.gsap.set(item.video, { xPercent: 0, yPercent: 0, scale: 1 });
    } else {
      item.video.style.transform = 'none';
    }
    item.pushedOff = false;
  }

  hide(key) {
    const item = this.items[key];
    if (!item || !item.layer || !item.video) return;

    if (!item.video.paused) {
      item.video.pause();
    }
    this.resetTransform(item);
    item.layer.style.opacity = '0';
    item.layer.style.visibility = 'hidden';
    if (this.activeKey === key) this.activeKey = null;
  }

  hideAll() {
    this.hide('ato1');
    this.hide('ato2');
  }

  update(key, progress, kineticTimeScale = 1.0) {
    const otherKey = key === 'ato1' ? 'ato2' : 'ato1';
    this.hide(otherKey);

    const item = this.items[key];
    if (!item || !item.layer || !item.video) return;

    const { layer, video } = item;
    const p = clamp(progress, 0, 1);

    this.activeKey = key;
    layer.style.visibility = 'visible';

    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : key === 'ato1' ? 4.79 : 8.0;
    const speedMult = Number(this.env.TRANSITION_SPEED_MULTIPLIER) || 3.0;
    const targetRate = clamp(speedMult + Math.max(0, kineticTimeScale - 1.0) * 0.25, 3.0, 4.0);

    video.muted = !this.audioUnlocked;
    video.volume = 0.85;
    if ('preservesPitch' in video) {
      video.preservesPitch = false;
    }
    if (Math.abs(video.playbackRate - targetRate) > 0.05) {
      video.playbackRate = targetRate;
    }

    const targetTime = p * Math.max(0.1, dur - 0.02);
    const scrollingActive = Math.abs(p - item.lastT) > 0.0005;
    item.lastT = p;

    // Mantém o vídeo sincronizado com o ScrollTrigger (3x mais rápido quando rolando)
    if (Math.abs((video.currentTime || 0) - targetTime) > 0.22 || !scrollingActive) {
      try {
        video.currentTime = targetTime;
      } catch (_) {
        // Ignora seek antes de HAVE_METADATA
      }
    }

    if (scrollingActive && p > 0.002 && p < 0.992) {
      if (video.paused) {
        video.play().catch(() => {
          // Fallback silencioso caso o navegador ainda bloqueie áudio antes da interação
          if (!video.muted) {
            video.muted = true;
            video.play().catch(() => {});
          }
        });
      }
    } else if (!scrollingActive && !video.paused) {
      video.pause();
    }

    // Regra crítica do ato1.mp4: nos últimos 300ms, empurra com tudo pelo GSAP para fora e zera opacidade
    if (key === 'ato1') {
      const pushMs = Number(this.env.TRANSITION_ATO1_PUSH_MS) || 300;
      const pushFrac = clamp((pushMs / 1000) / dur, 0.05, 0.18);
      const remainingMs = (dur - targetTime) * 1000;

      if (remainingMs <= pushMs || p >= 1 - pushFrac) {
        if (!item.pushedOff) {
          item.pushedOff = true;
          if (window.gsap) {
            window.gsap.to(video, {
              xPercent: 120,
              yPercent: 12,
              scale: 1.08,
              duration: Math.max(0.16, pushMs / 1000),
              ease: 'power4.in',
              overwrite: 'auto',
              onComplete: () => {
                if (item.pushedOff && this.activeKey === 'ato1') {
                  layer.style.opacity = '0';
                  layer.style.visibility = 'hidden';
                }
              },
            });
          } else {
            layer.style.opacity = '0';
          }
        }
        return;
      } else if (item.pushedOff) {
        // Usuário retornou o scroll para antes dos últimos 300ms
        this.resetTransform(item);
      }
    }

    const fadeIn = clamp(p / 0.06, 0, 1);
    const fadeOut = key === 'ato2' ? clamp((1 - p) / 0.08, 0, 1) : 1;
    layer.style.opacity = Math.min(fadeIn, fadeOut).toFixed(3);
  }
}
