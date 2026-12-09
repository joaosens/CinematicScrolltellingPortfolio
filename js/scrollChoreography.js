/**
 * Coreografia Cinematográfica GSAP + ScrollTrigger
 * Fase 1 (Inocência — leve, power2.out)
 * Fase 2 (Fúria e Revolta — violenta, power4.out)
 * Fase 3 (O Vazio & Clímax — pesada, scrub longo)
 */

export function initScrollChoreography({ earthParticles, fireParticles }) {
  const { gsap, ScrollTrigger } = window;
  if (!gsap || !ScrollTrigger) {
    console.error('[ScrollChoreography] GSAP ou ScrollTrigger não carregados.');
    return;
  }

  gsap.registerPlugin(ScrollTrigger);

  initPhase1Innocence(gsap, ScrollTrigger, earthParticles);
  initPhase2Fury(gsap, ScrollTrigger, fireParticles);
  initPhase3Void(gsap, ScrollTrigger);
  initPhase3Climax(gsap, ScrollTrigger);

  // HUD e progresso criados após os pin-spacers para herdar os offsets reais
  initChapterHud(ScrollTrigger);
  initGlobalProgress(gsap, ScrollTrigger);

  // Animação constante de ventania nas folhas do Shot-5 (independente do scroll)
  initLeavesWindLoop(gsap);

  ScrollTrigger.sort();
  ScrollTrigger.refresh();
}

function initGlobalProgress(gsap, ScrollTrigger) {
  const bar = document.getElementById('scroll-progress-bar');
  if (!bar) return;

  gsap.to(bar, {
    scaleX: 1,
    ease: 'none',
    scrollTrigger: {
      trigger: document.body,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.2,
    },
  });
}

function initChapterHud(ScrollTrigger) {
  const dots = document.querySelectorAll('[data-chapter-dot]');
  const sections = document.querySelectorAll('[data-chapter]');
  if (!dots.length || !sections.length) return;

  const setActive = (idx) => {
    dots.forEach((dot) => {
      dot.classList.toggle('is-active', Number(dot.dataset.chapterDot) === idx);
    });
  };

  sections.forEach((sec) => {
    const idx = Number(sec.dataset.chapter);
    ScrollTrigger.create({
      trigger: sec,
      start: 'top center',
      end: 'bottom center',
      onEnter: () => setActive(idx),
      onEnterBack: () => setActive(idx),
    });
  });
}

/* ==========================================================================
   🎬 FASE 1: INOCÊNCIA (Amanhecer, Leveza, Velocidade — power2.out)
   ========================================================================== */
function initPhase1Innocence(gsap, ScrollTrigger, earthParticles) {
  const section = document.getElementById('phase-1');
  const shot2 = document.getElementById('shot-2');
  const shot1Bg = section.querySelector('.shot1-bg');
  const shot1Char = section.querySelector('.shot1-character');
  const dandelions = section.querySelectorAll('.dandelion');

  // Estado inicial do Quadro Secundário Shot-2 fora à esquerda
  gsap.set(shot2, {
    xPercent: -145,
    opacity: 0,
    rotate: -1.5,
  });

  // Garante centralização exata em 50% controlada pelo GSAP (evita offset duplicado)
  gsap.set(shot1Char, { xPercent: -50, x: 0 });

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      // Pouca rolagem para deslizar rápido e travar na posição
      end: '+=105%',
      pin: true,
      scrub: 0.65,
      anticipatePin: 1,
      onUpdate: (self) => {
        if (earthParticles) {
          earthParticles.setScrollVelocity(self.getVelocity());
        }
      },
    },
  });

  // 1) Shot-2 desliza da esquerda para a direita com pouca rolagem (0 -> 0.52) e trava
  tl.to(
    shot2,
    {
      xPercent: 0,
      opacity: 1,
      rotate: 0,
      duration: 0.52,
      ease: 'power2.out',
    },
    0
  );

  // 2) Parallax suave de amanhecer no background e personagem durante toda a janela (0 -> 1)
  tl.to(
    shot1Bg,
    {
      xPercent: 2.6,
      scale: 1.045,
      duration: 1,
      ease: 'power2.out',
    },
    0
  );

  tl.to(
    shot1Char,
    {
      x: 16,
      yPercent: -1.5,
      duration: 1,
      ease: 'power2.out',
    },
    0
  );

  // 3) Dandelions varrendo suavemente L->R conforme profundidade
  dandelions.forEach((item) => {
    const speed = Number(item.dataset.parallaxSpeed || 1);
    tl.to(
      item,
      {
        x: 68 * speed,
        y: -22 * speed,
        rotate: `+=${14 * speed}`,
        duration: 1,
        ease: 'power2.out',
      },
      0
    );
  });
}

/* ==========================================================================
   🎬 FASE 2: FÚRIA E REVOLTA (Parallax Violento, power4.out)
   ========================================================================== */
function initPhase2Fury(gsap, ScrollTrigger, fireParticles) {
  const section = document.getElementById('phase-2');
  const stage = section.querySelector('.panel__stage');
  const shot3Bg = section.querySelector('.shot3-bg');
  const shot3Char = section.querySelector('.shot3-character');
  const shot3RiveOverlay = section.querySelector('.shot3-overlay-rive');
  const wheatA = document.getElementById('wheat-group-a');
  const wheatB = document.getElementById('wheat-group-b');
  const wheatC = document.getElementById('wheat-group-c');
  const shot4 = document.getElementById('shot-4');

  // Posições iniciais agressivas
  gsap.set(shot3Char, { xPercent: -50, x: 0 });
  gsap.set(wheatC, { xPercent: -55, rotate: -6 });
  gsap.set(shot4, { yPercent: 175, scale: 0.9, opacity: 0 });

  let punchTriggered = false;

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      end: '+=170%',
      pin: true,
      scrub: 0.42,
      anticipatePin: 1,
      onUpdate: (self) => {
        // Rajada de brasas quando o soco do Shot-4 entra
        if (self.progress > 0.34 && !punchTriggered) {
          punchTriggered = true;
          if (fireParticles) fireParticles.burst();
        } else if (self.progress < 0.25) {
          punchTriggered = false;
        }
      },
    },
  });

  // Parallax violento nas camadas do Shot-3
  tl.to(
    shot3Bg,
    {
      xPercent: -4.2,
      scale: 1.1,
      duration: 1,
      ease: 'power4.out',
    },
    0
  );

  tl.to(
    shot3Char,
    {
      x: 22,
      yPercent: -3.5,
      scale: 1.06,
      duration: 1,
      ease: 'power4.out',
    },
    0
  );

  tl.to(
    shot3RiveOverlay,
    {
      xPercent: 3.5,
      duration: 1,
      ease: 'power4.out',
    },
    0
  );

  // Grupos A e B (fixos laterais, leve compressão de câmera)
  tl.to(wheatA, { xPercent: -6, duration: 1, ease: 'power4.out' }, 0);
  tl.to(wheatB, { xPercent: 6, duration: 1, ease: 'power4.out' }, 0);

  // Grupo C (isolado no meio em primeiro plano, altíssimo desfoque): arrastado L->R violentamente
  tl.to(
    wheatC,
    {
      xPercent: 210,
      rotate: 18,
      duration: 1,
      ease: 'power4.out',
    },
    0
  );

  // Shot-4: Surge de baixo para cima como um soco no canto superior direito
  tl.to(
    shot4,
    {
      yPercent: 0,
      scale: 1,
      opacity: 1,
      duration: 0.38,
      ease: 'power4.out',
    },
    0.26
  );

  // Micro-impacto de câmera no exato instante em que o soco trava
  tl.to(stage, { y: -7, duration: 0.04, ease: 'power4.out' }, 0.56);
  tl.to(stage, { y: 4, duration: 0.04, ease: 'power4.out' }, 0.60);
  tl.to(stage, { y: 0, duration: 0.06, ease: 'power4.out' }, 0.64);
}

/* ==========================================================================
   🎬 FASE 3A: O VAZIO (Shot-5 — Scroll Pesado, Scrub Longo, Dolly Macro Trunk)
   ========================================================================== */
function initPhase3Void(gsap, ScrollTrigger) {
  const section = document.getElementById('phase-3a');
  const shot5Bg = section.querySelector('.shot5-bg');
  const shot5Char = section.querySelector('.shot5-character');
  const shot5Overlay = section.querySelector('.shot5-overlay-rive');
  const macroTrunk = document.getElementById('shot5-macro-trunk');

  // Garante posição inicial exata: 33.3333% (2/6 da largura)
  gsap.set(macroTrunk, { left: '33.3333%' });

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      // Scroll propositalmente pesado: rola muito (340% da viewport) com scrub longo (2.2s)
      end: '+=340%',
      pin: true,
      scrub: 2.2,
      anticipatePin: 1,
    },
  });

  // Macro Trunk (Z-Index 5): arrasta de 33.3% (2/6) para 83.3% (5/6) simulando Dolly/Pan
  tl.to(
    macroTrunk,
    {
      left: '83.3333%',
      duration: 1,
      ease: 'none',
    },
    0
  );

  // Contra-pan sutil no fundo e grama para acentuar a paralaxe de Dolly de câmera
  tl.to(
    shot5Bg,
    {
      xPercent: -2.4,
      scale: 1.03,
      duration: 1,
      ease: 'none',
    },
    0
  );

  // Personagem permanece rigorosamente ancorado em 50% (3/6), com respiração de lente quase imperceptível
  tl.to(
    shot5Char,
    {
      scale: 1.025,
      duration: 1,
      ease: 'none',
    },
    0
  );

  tl.to(
    shot5Overlay,
    {
      xPercent: 2.8,
      duration: 1,
      ease: 'none',
    },
    0
  );
}

/* ==========================================================================
   VENTANIA CONSTANTE NAS FOLHAS DO SHOT-5 (5 grupos varrendo R -> L)
   ========================================================================== */
function initLeavesWindLoop(gsap) {
  const container = document.getElementById('leaves-storm');
  if (!container) return;

  const groups = container.querySelectorAll('.leaf-group');

  groups.forEach((group, index) => {
    const duration = Number(group.dataset.leafDuration || 7.5);
    const delay = Number(group.dataset.leafDelay || 0);
    const verticalDrop = 38 + (index % 3) * 26;

    // Varredura contínua da direita para a esquerda cruzando todo o quadro
    gsap.fromTo(
      group,
      {
        left: '112%',
        y: -18,
      },
      {
        left: '-22%',
        y: verticalDrop,
        duration,
        delay,
        ease: 'none',
        repeat: -1,
      }
    );

    // Oscilação vertical + tumble individual em cada folha do grupo
    const leaves = group.querySelectorAll('.leaf-item');
    leaves.forEach((leaf, leafIdx) => {
      gsap.to(leaf, {
        y: `+=${14 + leafIdx * 7}`,
        rotation: `+=${leafIdx % 2 === 0 ? -48 : 36}`,
        duration: 1.9 + leafIdx * 0.45,
        ease: 'sine.inOut',
        yoyo: true,
        repeat: -1,
      });
    });
  });
}

/* ==========================================================================
   🎬 FASE 3B: CLÍMAX (Shot-6 — 16:9, Fundo Preto, Scroll Pesado)
   ========================================================================== */
function initPhase3Climax(gsap, ScrollTrigger) {
  const section = document.getElementById('phase-3b');
  const shot6Char = section.querySelector('.shot6-character');

  gsap.set(shot6Char, {
    opacity: 0.25,
    scale: 0.98,
    x: 28,
  });

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      // Mantém a cadência pesada e melancólica da Fase 3
      end: '+=220%',
      pin: true,
      scrub: 2.0,
      anticipatePin: 1,
    },
  });

  tl.to(
    shot6Char,
    {
      opacity: 1,
      scale: 1.045,
      x: 0,
      duration: 1,
      ease: 'power1.out',
    },
    0
  );
}
