// @ts-check
/**
 * PortalVisuals — 5 composições visuais procedurais distintas para os discos dos portais 01–05.
 * Substitui as imagens estáticas repetidas com estética dark/alto contraste que ganha
 * nitidez, contraste e acento carmesim/ouro no hover, mantendo 0 custo de CPU fora da tela.
 */

const clamp01 = (v) => Math.min(1, Math.max(0, v));

export class PortalVisuals {
  constructor() {
    /** @type {Array<{
     * canvas: HTMLCanvasElement,
     * ctx: CanvasRenderingContext2D,
     * theme: string,
     * showcaseEl: HTMLElement | null,
     * frameEl: HTMLElement | null,
     * hover: number,
     * hoverTarget: number,
     * onEnter: () => void,
     * onLeave: () => void,
     * }>} */
    this.items = [];
    this.elapsed = 0;
    this.disposed = false;

    const canvases = Array.from(document.querySelectorAll('.rotary-showcase__canvas'));
    for (let i = 0; i < canvases.length; i++) {
      const canvas = /** @type {HTMLCanvasElement} */ (canvases[i]);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      const theme = canvas.getAttribute('data-portal-theme') || 'doccerto';
      const showcaseEl = canvas.closest('.rotary-showcase');
      const frameEl = canvas.closest('.stage2-frame');

      const entry = {
        canvas,
        ctx,
        theme,
        showcaseEl: /** @type {HTMLElement | null} */ (showcaseEl),
        frameEl: /** @type {HTMLElement | null} */ (frameEl),
        hover: 0,
        hoverTarget: 0,
        onEnter: () => {
          entry.hoverTarget = 1;
        },
        onLeave: () => {
          entry.hoverTarget = 0;
        },
      };

      showcaseEl?.addEventListener('pointerenter', entry.onEnter);
      showcaseEl?.addEventListener('pointerleave', entry.onLeave);
      this.items.push(entry);
    }
  }

  /**
   * Atualiza apenas os portais cujo frame está visível no viewport.
   * @param {number} dt
   * @param {boolean} stage2Visible
   */
  tick(dt, stage2Visible) {
    if (this.disposed || !stage2Visible || this.items.length === 0) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    this.elapsed += safeDt;

    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      if (item.frameEl) {
        const st = getComputedStyle(item.frameEl);
        if (st.visibility === 'hidden' || parseFloat(st.opacity || '0') <= 0.03) {
          continue;
        }
      }
      item.hover += (item.hoverTarget - item.hover) * (1 - Math.exp(-8.5 * safeDt));
      this.renderItem(item);
    }
  }

  /**
   * @param {typeof this.items[number]} item
   */
  renderItem(item) {
    const { ctx, canvas, theme, hover } = item;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const t = this.elapsed;
    const lift = 0.65 + 0.35 * hover;

    ctx.clearRect(0, 0, w, h);

    // Fundo radial obsidiana base
    const grad = ctx.createRadialGradient(cx, cy * 0.9, w * 0.04, cx, cy, w * 0.52);
    if (theme === 'orcaexato') {
      grad.addColorStop(0, `rgba(${Math.round(36 + hover * 26)}, 24, 14, 1)`);
      grad.addColorStop(0.65, '#0c0b0e');
      grad.addColorStop(1, '#040406');
    } else if (theme === 'glosazero') {
      grad.addColorStop(0, `rgba(${Math.round(44 + hover * 34)}, 10, 14, 1)`);
      grad.addColorStop(0.62, '#0a070a');
      grad.addColorStop(1, '#040406');
    } else if (theme === 'webgllab') {
      grad.addColorStop(0, `rgba(22, 26, ${Math.round(40 + hover * 26)}, 1)`);
      grad.addColorStop(0.64, '#08090d');
      grad.addColorStop(1, '#040406');
    } else if (theme === 'initiate') {
      grad.addColorStop(0, `rgba(${Math.round(58 + hover * 48)}, 8, 14, 1)`);
      grad.addColorStop(0.6, '#09070a');
      grad.addColorStop(1, '#040406');
    } else {
      grad.addColorStop(0, `rgba(26, 28, ${Math.round(34 + hover * 18)}, 1)`);
      grad.addColorStop(0.65, '#09090d');
      grad.addColorStop(1, '#040406');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (theme === 'doccerto') {
      // Folha documental estruturada + feixe laser de extração carmesim
      ctx.save();
      ctx.strokeStyle = `rgba(226, 236, 255, ${(0.18 + hover * 0.24).toFixed(3)})`;
      ctx.lineWidth = 1;
      for (let r = -2; r <= 2; r++) {
        const y = cy + r * 22;
        const barW = r === 0 ? 108 : r % 2 === 0 ? 84 : 62;
        ctx.strokeRect(cx - 56, y - 6, barW, 12);
        ctx.fillStyle = `rgba(245, 243, 239, ${(0.08 + hover * 0.14).toFixed(3)})`;
        ctx.fillRect(cx - 52, y - 2, barW * 0.58, 4);
      }
      const scanY = cy + Math.sin(t * 1.45) * 58;
      const scanGrad = ctx.createLinearGradient(0, scanY - 18, 0, scanY + 18);
      scanGrad.addColorStop(0, 'rgba(185, 28, 28, 0)');
      scanGrad.addColorStop(0.5, `rgba(185, 28, 28, ${(0.55 + hover * 0.35).toFixed(3)})`);
      scanGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
      ctx.fillStyle = scanGrad;
      ctx.fillRect(cx - 82, scanY - 18, 164, 36);
      ctx.strokeStyle = `rgba(255, 228, 230, ${(0.55 + hover * 0.35).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(cx - 78, scanY);
      ctx.lineTo(cx + 78, scanY);
      ctx.stroke();
      ctx.restore();
    } else if (theme === 'orcaexato') {
      // Matriz paramétrica + curva exponencial de margem dourada/prata
      ctx.save();
      ctx.strokeStyle = `rgba(222, 198, 156, ${(0.14 + hover * 0.2).toFixed(3)})`;
      ctx.lineWidth = 1;
      for (let k = -3; k <= 3; k++) {
        ctx.beginPath();
        ctx.moveTo(cx + k * 24, cy - 76);
        ctx.lineTo(cx + k * 24, cy + 76);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 76, cy + k * 24);
        ctx.lineTo(cx + 76, cy + k * 24);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(222, 198, 156, ${(0.62 + hover * 0.34).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let x = -72; x <= 72; x += 6) {
        const nx = x / 72;
        const y = -Math.sin(nx * 2.4 + t * 0.8) * 26 - nx * 24;
        if (x === -72) ctx.moveTo(cx + x, cy + y);
        else ctx.lineTo(cx + x, cy + y);
      }
      ctx.stroke();
      const px = Math.sin(t * 0.9) * 52;
      const py = -Math.sin((px / 72) * 2.4 + t * 0.8) * 26 - (px / 72) * 24;
      ctx.fillStyle = '#B91C1C';
      ctx.fillRect(cx + px - 3, cy + py - 3, 6, 6);
      ctx.restore();
    } else if (theme === 'glosazero') {
      // Varredura de auditoria fiscal radial + nós de contenção
      ctx.save();
      for (let r = 26; r <= 78; r += 26) {
        ctx.strokeStyle = `rgba(245, 243, 239, ${(0.12 + hover * 0.16).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      const sweep = t * 0.85;
      ctx.strokeStyle = `rgba(185, 28, 28, ${(0.65 + hover * 0.3).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 52, sweep, sweep + 1.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(sweep + 1.15) * 76, cy + Math.sin(sweep + 1.15) * 76);
      ctx.stroke();
      for (let n = 0; n < 5; n++) {
        const ang = n * 1.25 + 0.4;
        const rad = 32 + (n % 3) * 20;
        const nx = cx + Math.cos(ang) * rad;
        const ny = cy + Math.sin(ang) * rad;
        ctx.fillStyle = n % 2 === 0 ? `rgba(185, 28, 28, ${lift.toFixed(2)})` : 'rgba(245, 243, 239, 0.72)';
        ctx.fillRect(nx - 2.5, ny - 2.5, 5, 5);
      }
      ctx.restore();
    } else if (theme === 'webgllab') {
      // Espectro harmônico Web Audio + anel orbital projetado
      ctx.save();
      ctx.strokeStyle = `rgba(220, 230, 242, ${(0.45 + hover * 0.4).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      for (let layer = 0; layer < 3; layer++) {
        ctx.beginPath();
        const amp = (14 + layer * 9) * (0.7 + hover * 0.45);
        for (let x = -80; x <= 80; x += 4) {
          const env = 1 - Math.abs(x / 84);
          const y = Math.sin(x * 0.09 + t * (1.8 + layer * 0.5) + layer) * amp * env;
          if (x === -80) ctx.moveTo(cx + x, cy + y);
          else ctx.lineTo(cx + x, cy + y);
        }
        ctx.strokeStyle =
          layer === 1
            ? `rgba(185, 28, 28, ${(0.55 + hover * 0.38).toFixed(3)})`
            : `rgba(220, 230, 242, ${(0.28 + hover * 0.34).toFixed(3)})`;
        ctx.stroke();
      }
      ctx.restore();
    } else {
      // Initiate: Monograma geométrico diagonal + pulso concêntrico carmesim
      ctx.save();
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.1);
      ctx.strokeStyle = `rgba(185, 28, 28, ${(0.28 + pulse * 0.35 + hover * 0.25).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 42 + pulse * 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.translate(cx - 25, cy - 30);
      ctx.scale(0.25, 0.25);
      ctx.fillStyle = `rgba(245, 243, 239, ${(0.72 + hover * 0.28).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(100, 0);
      ctx.lineTo(200, 62);
      ctx.lineTo(149.5, 90.7);
      ctx.lineTo(100, 60.4);
      ctx.lineTo(52, 89.9);
      ctx.lineTo(100, 118);
      ctx.lineTo(57.1, 143.5);
      ctx.lineTo(0, 110.9);
      ctx.lineTo(0, 62);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgba(185, 28, 28, ${(0.75 + hover * 0.25).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(100, 240);
      ctx.lineTo(0, 177.5);
      ctx.lineTo(48.2, 148.5);
      ctx.lineTo(100, 180.4);
      ctx.lineTo(152.2, 148.2);
      ctx.lineTo(100, 118);
      ctx.lineTo(143.3, 92.6);
      ctx.lineTo(200, 126);
      ctx.lineTo(200, 177.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Contraste geral suave quando não está em hover (fica mais escuro/sóbrio sem hover)
    const vignette = clamp01(0.28 - hover * 0.22);
    if (vignette > 0.01) {
      ctx.fillStyle = `rgba(4, 4, 6, ${vignette.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      item.showcaseEl?.removeEventListener('pointerenter', item.onEnter);
      item.showcaseEl?.removeEventListener('pointerleave', item.onLeave);
    }
    this.items = [];
  }
}
