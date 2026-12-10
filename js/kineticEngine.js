/**
 * KineticEngine — Kinetic Time-Scaling (calibrado para 3200vh) + 2.5D Mouse Tracker
 * Converte a velocidade do ScrollTrigger em um multiplicador suave [1.0, 2.5]
 * com inércia orgânica (Lerp exponencial) para dirigir Rive, Canvas, GSAP e Vídeo.
 */

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export class KineticEngine {
  constructor() {
    this.timeScale = 1.0;
    this.targetTimeScale = 1.0;
    this.minScale = 1.0;
    this.maxScale = 2.5;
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
    const mapped = 1.0 + (speed / 2200) * 1.5;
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

    // Lerp exponencial assimétrico: sobe rápido, desacelera com inércia orgânica
    const rate = this.targetTimeScale > this.timeScale ? 8.0 : 2.8;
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

    for (let i = 0; i < this.videos.length; i++) {
      const video = this.videos[i];
      if (!video.paused && Math.abs(video.playbackRate - this.timeScale) > 0.02) {
        video.playbackRate = this.timeScale;
      }
    }

    return this.timeScale;
  }

  destroy() {
    window.removeEventListener('pointermove', this.onPointerMove);
  }
}
