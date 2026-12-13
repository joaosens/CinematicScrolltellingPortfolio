# SENS LABS — João Sens

[![Live Portfolio](https://img.shields.io/badge/LIVE-portfolio--joaosens.vercel.app-B91C1C?style=for-the-badge)](https://portfolio-joaosens.vercel.app)

> **Audiovisual Interactive Portfolio — Where Graphic-Novel Scrolltelling Meets Real-Time 3D WebGL & Spatial Audio.**

---

## Experiência & Visão do Produto *(Para Leads, Clientes e Recrutadores)*

Este portfólio foi concebido como um **filme interativo em duas etapas**, abandonando templates convencionais em favor de engenharia gráfica e sonora direta ao navegador:

1. **Etapa 1 — Narrativa Cinemascope (Atos I–III + Clímax):**
   Uma jornada visual em formato de quadrinho/animação de tela cheia (*Inocência → Fúria → O Vazio → Redenção*), conduzida por física autônoma de vento em **Rive WASM**, transições **WebGL** (`CloudDive`, `FlameWipe`, `HeatShrink`), profundidade óptica com *Rack Focus* bilateral, fala sincronizada no Shot 6 (*"I have no enemies at all."*) e encerramento em **Ink Bleed** procedural.
2. **Etapa 2 — A Forja Dimensional (Three.js + GLSL Puro + Footer):**
   Após a submersão em nanquim, o espaço se abre em 3D com iluminação **Chiaroscuro** (`#030305` + névoa carmesim `#7F0D14`), corrente industrial massiva guiada por trilho triplo, **Adaga 3D interativa** (arraste livre com inércia), **vitrines ópticas SVG rotatórias**, **Blood Ink Viscous Liquid Shader** sob as manchetes e **Footer Cinematográfico** preparado para contato direto.

### Destaques da Experiência
- **Áudio Espacial Reativo ao Scroll:** Trilha adaptativa, camadas ambientais moduladas pela velocidade da rolagem, filtro *Low-Pass* de submersão nas transições e respiração sincronizada quadro a quadro.
- **Interatividade Real em Tempo Real:** Inspeção tátil 3D da adaga (mouse e touch sem conflito com scroll vertical), retículas ópticas giratórias e reação viscosa do shader de sangue ao cursor.
- **Zero Overhead de Frameworks UI:** Construído inteiramente em **HTML5 + CSS3 + Vanilla JS ES Modules**, alcançando **60fps estáveis** com **3–5 draw calls** na jornada 3D.

🔗 **Acesse em Produção:** [https://portfolio-joaosens.vercel.app](https://portfolio-joaosens.vercel.app)

---

## Arquitetura de Engenharia *(Para Desenvolvedores)*

### Stack Tecnológica
- **Core & Orquestração:** `HTML5`, `CSS3` (`100dvh`, variáveis dinâmicas `.env`), `Vanilla JS (ES Modules)`, `GSAP 3.12` + `ScrollTrigger`.
- **3D & Shaders:** `Three.js 0.170.0` (`InstancedMesh`, `ACESFilmicToneMapping`, `PMREMGenerator` dark studio customizado, `FogExp2`) + `GLSL` puro (`ATMOSPHERE_FRAG`, `BLOOD_INK_FRAG`, `CloudDive`, `FlameWipe`, `HeatShrink`, `Ink Bleed`).
- **Animação Vetorial:** `@rive-app/canvas@2.59.0` (malhas deformáveis com esqueletos e *State Machines*).
- **Áudio:** `Web Audio API` nativa com decodificação assíncrona (`AudioBuffer`), buses isolados e filtros `BiquadFilterNode`.

### Sistemas-Chave

#### 1. `AudioEngine` (`js/engine/audioEngine.js`)
- **Grafo de Buses:**
  - `musicBus` (`nordic-atmosphere`, `melancholic`) → `masterLowPass` (`BiquadFilterNode`) → `masterGain` → `destination`
  - `sfxAmbientBus` (`mountain-wind`, `smooth-wind`, `burning`, `dry-grass-rustling`) → `masterLowPass`
  - `sfxSyncBus` (`deep-breath`, `flip-page`, `i-have-no-enemies`) → `masterLowPass`
- **EQ Cirúrgica & Submersão:** `smooth-wind` passa por *high-pass* (`90 Hz`) para não colidir com graves musicais; `burning` passa por *low-pass* (`4500 Hz`) para recuar em cena; transições WebGL mergulham `masterLowPass` até `350 Hz` (`sin(t * π)`), enquanto o Ink VFX fecha até `160 Hz` / ganho `0.06` e reabre progressivamente no Frame 1 da Etapa 2.
- **Física & Política Anti-Estalo:** `ScrollTrigger.getVelocity()` modula suavemente o `playbackRate` ambiental `[1.0, 1.35]` (sem jamais alterar música ou voz). Toda saída usa `rampGain` (`cancelScheduledValues` + `setValueAtTime` + `linearRampToValueAtTime`). Ao final do Footer, o ambiente recua suavemente em `20%`.

#### 2. Pipeline 3D & Shaders (`js/scenes/stage2Experience.js`)
- **Iluminação Chiaroscuro & Dark Studio PMREM:** `RoomEnvironment` substituído por cena virtual `#020204` com faixas prata-frias superiores (`#DCE6F2`) e carmesim arterial por baixo/trás (`#7A080E` / `#B91C1C`) + `FogExp2(0x050304, 0.036)` e `toneMappingExposure = 0.94`.
- **Trilho Triplo & *Parallel Transport*:** Três curvas `THREE.CatmullRomCurve3` (`'centripetal'`, tensão `0.5`) para corrente, câmera e alvo, calibradas pelo frustum (`ndcToWorld` em função de `dz`), com `FOV` dinâmico (`42° → 45°` nos voos, `54°` no retrato mobile) e *banking* amortecido (`±2.5°`). Os `176` elos da corrente rodam em **1 único `InstancedMesh`** com transporte paralelo (`Quaternion.setFromUnitVectors`), passo `0.65 * linkScale` (`2.05`), torção alternada `90°`, easing fluido nos 4 últimos elos e mola de peso por velocidade de scroll.
- **Blood Ink Viscous Liquid GLSL:** As 5 máscaras (`ink-1..5`) são empacotadas sem perdas (*lossless exact*) em canais RGBA (`public/textures/blood-masks-a.webp` e `blood-masks-b.webp`). O *fragment shader* computa altura contínua via *domain-warped fBm* lento + normais por diferenças finitas + micro-distorção de borda (`maskUV + N.xy * 0.008`) + *dissolve* radial orgânico com especular úmido (`pow 32.0`), mantendo **3–5 draw calls totais** na Etapa 2.

#### 3. `PreloaderManager` Anti-Watermark Rive (`js/engine/preloaderManager.js`)
- Monitora em paralelo fontes (`document.fonts.ready`), **9 instâncias `.riv`** (`onLoad` + pré-rolagem acelerada + 2 ciclos `requestAnimationFrame` para vencer a marca d'água inicial mantendo os canvas dimensionados atrás da cortina `#050505`), buffers de áudio e modelos `.glb` em cache (`window.__PRELOADED_GLB__`).
- Desbloqueia o `AudioContext` no clique explícito de `ENTER` (varredura `300 → 20000 Hz` em `1.4s`) ou `enter muted`, anima o corte diagonal dos 2 polígonos do monograma Sens Labs (`#sens-logo-top` / `#sens-logo-bottom`) e desmonta do DOM.

### Estrutura de Pastas

```text
.
├── css/
│   ├── reset.css
│   └── cinema.css                # Direção Cinemascope, Etapa 2, Retículas, Footer & Responsivo
├── js/
│   ├── config/
│   │   ├── envConfig.js          # Parâmetros de pacing, posições e AudioEngine
│   │   └── siteConfig.js         # Contatos, links sociais e URL de produção (Footer)
│   ├── engine/
│   │   ├── audioEngine.js        # Web Audio API (buses, EQ, ducking, low-pass, rampGain)
│   │   ├── kineticEngine.js      # Velocidade de scroll (lerp) + parallax 2.5D
│   │   ├── preloaderManager.js   # Orquestrador real de preload + anti-watermark Rive
│   │   ├── riveController.js     # Gerenciador Rive WASM + pausa fora de cena
│   │   ├── scrollDirector.js     # Timeline ScrollTrigger Atos I-III + Replay + Etapa 2
│   │   └── webglTransitions.js   # CloudDive, FlameWipe, HeatShrink & Ink Bleed procedural
│   ├── particles/
│   │   ├── groundDust.js         # Partículas 2D do chão no Ato I
│   │   └── wheatRivLayer.js      # Trigos em profundidade no Ato II
│   ├── scenes/
│   │   └── stage2Experience.js   # Cena Three.js Etapa 2 + Blood Ink GLSL + Footer
│   └── main.js                   # Bootstrap, rAF unificado e eventos do Footer
├── public/
│   ├── audio/                    # 9 trilhas/SFX MP3 44.1kHz 128kbps em loop limpo (FFmpeg)
│   ├── models/                   # chain-link.glb & thorfinn-dagger.glb (PBR baked)
│   ├── textures/                 # blood-masks-a.webp & blood-masks-b.webp (lossless RGB/A)
│   ├── video/                    # ember.mp4 comprimido para web (+faststart)
│   ├── favicon.svg               # Monograma vetorial Sens Labs
│   └── og-image.png              # Preview Open Graph (1200×630)
├── assets/
│   ├── images/                   # Backgrounds & overlays dos Atos I-III
│   └── rivs/                     # Rive characters & overlays compilados
├── index.html
├── vercel.json                   # Headers immutable (1 ano) & segurança
└── .vercelignore                 # Exclui refs/, review/, raw assets e .env do deploy
```

### Executar Localmente & Pipeline de Mídia

```bash
# 1. Validar sintaxe dos módulos ES (sem bundler)
node --check js/main.js

# 2. Subir servidor HTTP local (obrigatório para ES Modules, WASM Rive e fetch local)
npx serve . -l 8080
# ou via Python:
python -m http.server 8080
```

> **Notas de Mídia (FFmpeg):** Todos os loops em `public/audio/` foram pré-cortados com `acrossfade` nas extremidades (`128 kbps`, `44.1 kHz`, estéreo) para eliminar cliques em qualquer navegador; `public/video/ember.mp4` foi recomprimido sem áudio (`-an -crf 28 -movflags +faststart`) reduzindo de `8.64 MB` para `~2.35 MB`.
