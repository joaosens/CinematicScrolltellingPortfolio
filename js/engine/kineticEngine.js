import { DEFAULT_ENV } from '../config/envConfig.js?v=20261213-11';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export class KineticEngine {
  constructor(env = DEFAULT_ENV) {
    this.env = env;
    this.timeScale = Number(env.KINETIC_MIN_SCALE) || 1.0;
    this.targetTimeScale = this.timeScale;
    this.minScale = Number(env.KINETIC_MIN_SCALE) || 1.0;
    this.maxScale = Number(env.KINETIC_MAX_SCALE) || 5.5;
    this.velocityDivisor = Math.max(80, Number(env.KINETIC_VELOCITY_DIVISOR) || 420);
    this.attackRate = Math.max(1, Number(env.KINETIC_ATTACK_RATE) || 12.0);
    this.decayRate = Math.max(0.5, Number(env.KINETIC_DECAY_RATE) || 3.2);
    this.lastVelocityTime = 0;

    // Mouse 2.5D normalizado [-1, 1]
    this.mouseX = 0;
    this.mouseY = 0;
    this.targetMouseX = 0;
    this.targetMouseY = 0;

    this.windTweens = [];
    this.videos = [];

    this.onPointerMove = this.onPointerMove.bind(this);
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
  }

  onPointerMove(event) {
    if (event.pointerType === 'touch') return;
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    this.targetMouseX = clamp((event.clientX / w - 0.5) * 2, -1, 1);
    this.targetMouseY = clamp((event.clientY / h - 0.5) * 2, -1, 1);
  }

  updateFromScrollVelocity(velocity) {
    const speed = Math.abs(velocity || 0);
    if (speed > 2) {
      this.lastVelocityTime = performance.now();
    }
    const ratio = speed / this.velocityDivisor;
    const mapped = this.minScale + Math.pow(ratio, 0.85) * (this.maxScale - this.minScale);
    this.targetTimeScale = clamp(mapped, this.minScale, this.maxScale);
  }

  registerWindTween(tween) {
    if (tween) this.windTweens.push(tween);
  }

  registerVideo(videoEl) {
    if (videoEl) this.videos.push(videoEl);
  }

  tick(dt) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const now = performance.now();

    if (now - this.lastVelocityTime > 120) {
      this.targetTimeScale = this.minScale;
    }

    // Lerp exponencial assimétrico: resposta rápida no scroll e retorno suave com inércia
    const rate = this.targetTimeScale > this.timeScale ? this.attackRate : this.decayRate;
    const alpha = 1 - Math.exp(-rate * safeDt);
    this.timeScale = clamp(
      this.timeScale + (this.targetTimeScale - this.timeScale) * alpha,
      this.minScale,
      this.maxScale
    );

    const mouseAlpha = 1 - Math.exp(-5.0 * safeDt);
    this.mouseX += (this.targetMouseX - this.mouseX) * mouseAlpha;
    this.mouseY += (this.targetMouseY - this.mouseY) * mouseAlpha;

    for (let i = 0; i < this.windTweens.length; i++) {
      this.windTweens[i].timeScale(this.timeScale);
    }

    const cappedVideoRate = Math.min(this.timeScale, 4.0);
    for (let i = 0; i < this.videos.length; i++) {
      const video = this.videos[i];
      if (!video.paused && Math.abs(video.playbackRate - cappedVideoRate) > 0.04) {
        video.playbackRate = cappedVideoRate;
      }
    }

    return this.timeScale;
  }

  destroy() {
    window.removeEventListener('pointermove', this.onPointerMove);
  }
}
