/**
 * Canvas C — Fase 3 Clímax (Shot-6): Vento 2D Estilo Anime (12fps)
 * Atrás do personagem, desenha linhas curvas ("rabiscos") brancas/translúcidas
 * que aparecem e somem rapidamente em cadência fixa de 12fps (hand-drawn sakuga).
 */

export class WindSketchParticles {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.strokes = [];
    this.rafId = null;
    this.active = true;

    // Trava intencional em 12fps (estilo anime desenhado à mão)
    this.frameInterval = 1000 / 12;
    this.lastFrameTime = 0;

    this.resize();
    this.seed(9);
    this.bindObservers();
  }

  bindObservers() {
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(this.canvas);

    const io = new IntersectionObserver(
      (entries) => {
        this.active = entries[0]?.isIntersecting ?? true;
      },
      { rootMargin: '180px 0px' }
    );
    io.observe(this.canvas);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  createStroke(stagger = false) {
    const startX = this.width * (0.52 + Math.random() * 0.52);
    const startY = this.height * (0.08 + Math.random() * 0.82);
    const length = this.width * (0.28 + Math.random() * 0.42);
    const curveAmp = (Math.random() - 0.5) * this.height * 0.24;
    const hasCurl = Math.random() < 0.36;

    // Gera pontos de curva orgânica da direita para a esquerda
    const segments = 14;
    const points = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      let px = startX - t * length;
      let py =
        startY +
        Math.sin(t * Math.PI * (1.2 + Math.random() * 0.2)) * curveAmp +
        t * curveAmp * 0.32;

      // Pequeno redemoinho / gancho de traço de anime no final
      if (hasCurl && t > 0.72) {
        const ct = (t - 0.72) / 0.28;
        const spiralAngle = ct * Math.PI * 1.9;
        const spiralR = (1 - ct * 0.45) * 26;
        px += Math.cos(spiralAngle) * spiralR;
        py -= Math.sin(spiralAngle) * spiralR;
      }

      points.push({ x: px, y: py });
    }

    const totalFrames = 6 + Math.floor(Math.random() * 7); // 0.5s a 1.0s em 12fps

    return {
      points,
      frame: stagger ? Math.floor(Math.random() * totalFrames) : 0,
      totalFrames,
      lineWidth: 1.1 + Math.random() * 2.1,
      maxAlpha: 0.22 + Math.random() * 0.36,
      driftX: -(12 + Math.random() * 22),
      driftY: (Math.random() - 0.5) * 4,
      jitterScale: 1.4 + Math.random() * 2.2,
    };
  }

  seed(count) {
    this.strokes = Array.from({ length: count }, () => this.createStroke(true));
  }

  step12fps() {
    for (let i = 0; i < this.strokes.length; i++) {
      const s = this.strokes[i];
      s.frame += 1;

      if (s.frame >= s.totalFrames) {
        this.strokes[i] = this.createStroke(false);
      } else {
        for (let j = 0; j < s.points.length; j++) {
          s.points[j].x += s.driftX;
          s.points[j].y += s.driftY;
        }
      }
    }
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < this.strokes.length; i++) {
      const s = this.strokes[i];
      const progress = s.frame / s.totalFrames;

      // Janela de traço: desenha rapidamente a cabeça e apaga a cauda (efeito "rabisco" passageiro)
      const head = Math.min(1, progress * 1.9);
      const tail = Math.max(0, (progress - 0.32) * 1.5);
      if (head <= tail) continue;

      const pts = s.points;
      const startIdx = Math.floor(tail * (pts.length - 1));
      const endIdx = Math.max(startIdx + 1, Math.ceil(head * (pts.length - 1)));

      const fade = Math.sin(progress * Math.PI);
      const alpha = s.maxAlpha * fade;

      ctx.save();
      ctx.strokeStyle = `rgba(244, 242, 236, ${alpha.toFixed(3)})`;
      ctx.lineWidth = s.lineWidth;

      ctx.beginPath();
      for (let j = startIdx; j <= endIdx && j < pts.length; j++) {
        // Jitter desenhado à mão diferente a cada frame de 12fps
        const jx = (Math.random() - 0.5) * s.jitterScale;
        const jy = (Math.random() - 0.5) * s.jitterScale;
        const x = pts[j].x + jx;
        const y = pts[j].y + jy;

        if (j === startIdx) {
          ctx.moveTo(x, y);
        } else {
          const prev = pts[j - 1];
          const midX = (prev.x + x) * 0.5;
          const midY = (prev.y + y) * 0.5;
          ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
        }
      }
      ctx.stroke();

      // Segundo traço fantasma ultrafino para textura de grafite/nanquim anime
      ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.38).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.6, s.lineWidth * 0.45);
      ctx.translate(0, 3.5);
      ctx.stroke();

      ctx.restore();
    }
  }

  start() {
    const loop = (timestamp) => {
      if (this.active && timestamp - this.lastFrameTime >= this.frameInterval) {
        this.lastFrameTime = timestamp;
        this.step12fps();
        this.draw();
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}
