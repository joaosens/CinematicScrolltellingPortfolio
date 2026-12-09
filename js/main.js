/**
 * Bootstrap da Aplicação — Scrolltelling HQ Cinematográfico
 * Orquestra o RiveManager, os 3 sistemas de partículas (Canvas A, B, C)
 * e a coreografia GSAP + ScrollTrigger.
 */

import { RiveManager } from './riveManager.js';
import { EarthParticles } from './particles/earthParticles.js';
import { FireParticles } from './particles/fireParticles.js';
import { WindSketchParticles } from './particles/windSketchParticles.js';
import { initScrollChoreography } from './scrollChoreography.js';

function bootstrap() {
  // 1. Inicializa todas as animações .riv (characters + overlays do shot-3 e shot-5)
  const riveManager = new RiveManager();
  riveManager.init();

  // 2. Inicializa os 3 sistemas de partículas HTML5 <canvas> separadamente
  const earthCanvas = document.getElementById('canvas-earth');
  const fireCanvas = document.getElementById('canvas-fire');
  const windCanvas = document.getElementById('canvas-wind');

  const earthParticles = earthCanvas ? new EarthParticles(earthCanvas) : null;
  const fireParticles = fireCanvas ? new FireParticles(fireCanvas) : null;
  const windParticles = windCanvas ? new WindSketchParticles(windCanvas) : null;

  earthParticles?.start();
  fireParticles?.start();
  windParticles?.start();

  // 3. Inicializa a coreografia de ScrollTrigger
  initScrollChoreography({
    earthParticles,
    fireParticles,
    windParticles,
  });

  // Garante recálculo de pinagens após carregamento completo de imagens e fontes
  window.addEventListener('load', () => {
    riveManager.resizeAll();
    if (window.ScrollTrigger) {
      window.ScrollTrigger.refresh();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
