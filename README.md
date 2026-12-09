# In Progress

# Cinematic Scrolltelling Portfolio ⚔️

Uma experiência web imersiva e de altíssima performance, desenvolvida sob a filosofia do **Vibecoding** (*AI-Assisted Engineering*). Este projeto reimagina o portfólio tradicional como uma jornada narrativa em formato de HQ (História em Quadrinhos), inspirada na direção de arte de *Vinland Saga*.

---

## 🎯 A Visão (The Concept)

A maioria dos portfólios sofre de padronização (templates) ou *over-engineering* (React/Three.js renderizando coisas simples). O objetivo aqui foi voltar aos fundamentos do DOM para extrair a máxima performance da GPU. 

O resultado é um **Scrolltelling de 3 Atos** que transita pela jornada de um personagem (*Inocência > Fúria > Redenção*), culminando em uma transição cinemática procedural (*Shader de Queima*) que revela os projetos reais do desenvolvedor.

---

## 🏗️ Arquitetura & Stack Técnica

A stack foi escolhida estritamente com base no pragmatismo e na taxa de quadros (`60fps lock`):

* **Fundação:** `HTML5` / `CSS3` / `Vanilla JS`. Sem Virtual DOM, sem *overhead* de frameworks. Manipulação cirúrgica e direta.
* **Core Engine:** `GSAP` + `ScrollTrigger`. Orquestração matemática do scroll, controlando timelines, opacidade e vetores em `translate3d` para forçar aceleração de hardware.
* **Motion Assets:** `Rive (.riv)`. Substituição de GIFs e vídeos pesados por malhas interativas. Ancoragem rigorosa e ossos (*bones*) aplicados apenas nas extremidades (cabelo/roupas) para física de vento e respiração com peso próximo a `0kb`.
* **VFX & Partículas:** `HTML5 <canvas>` + `Vanilla JS`. Neve, terra, fogo, brasas e vento não utilizam nenhuma imagem externa. Tudo é renderizado organicamente via código em loops `requestAnimationFrame`.

---

## 🎬 Engenharia Narrativa (Os 3 Atos)

O sistema de rolagem utiliza *pacing* dinâmico e sobreposição rígida de `z-index` (`overflow: hidden` com pesados `box-shadows`) para simular a leitura de um mangá/HQ físico.

### Ato I: A Inocência
* **Layout:** Ultrawide principal + Painel `4:3` invadindo pela esquerda.
* **Física:** Ease suave (`power2.out`).
* **VFX:** Canvas procedural gerando terra/pedra ao vento; múltiplas instâncias CSS em Parallax Macro de sementes de dente-de-leão com profundidade de campo (`filter: blur`).

### Ato II: A Fúria
* **Layout:** Sobreposição agressiva de baixo para cima.
* **Física:** Parallax violento e curto (`power4.out`).
* **VFX:** Rigging de física pendular nas plantações de trigo (Rive); Canvas dedicado emitindo brasas vivas (`shadowColor: #FF4500`) e cinzas volumétricas em alta velocidade vertical.

### Ato III: O Vazio e a Redenção
* **Layout:** Isolamento em `16:9`. Quadro único estático para induzir respiro.
* **Física:** Scroll longo proposital (janela de `200vh` mascarada) exigindo maior tração do usuário para arrastar o *Dolly* panorâmico.
* **VFX:** Macro Overlay cruzando a lente da câmera; Canvas desenhando vetores cinéticos de vento em `12fps` (simulação de animação *frame-by-frame*).

### O Clímax: Transition Engine (Burn Shader)
Ao final do Scrolltelling, um sistema procedural destrói o Canvas principal. Utilizando um filtro de ruído matemático, a página entra em combustão, mapeando o limiar (*threshold*) do *noise* atrelado ao scroll, com bordas brilhantes (*glow* vermelho/laranja), revelando os cards de portfólio escondidos no background escuro absoluto (`#0A0B0E`).

---

## ⚡ Filosofia de Desenvolvimento (Vibecoding)

Este projeto é a prova física do paradigma de um **"Império de Um Homem Só"**:

* **Zero Bloat:** Cada linha de código foi desenhada para a GPU, evitando downloads de assets inúteis.
* **AI as a Tech Lead:** A arquitetura visual, os cálculos de sobreposição do GSAP e a esteira de rigging Rive foram orquestrados através de prompts cirúrgicos, validando a execução local via agentes de IA.

---

## 🚀 Como Executar Localmente

Sendo uma aplicação Vanilla de alta performance, não há processos complexos de build ou `node_modules` massivos.

1. **Clone o repositório:**
   ```bash
   git clone https://github.com/seu-usuario/cinematic-scrolltelling.git
   ```

2. **Abra o diretório do projeto:**
   ```bash
   cd cinematic-scrolltelling
   ```

3. **Inicie um servidor local leve** *(necessário para carregamento assíncrono dos arquivos `.riv` via CORS)*:
   ```bash
   npx serve .
   # ou usando Python
   python3 -m http.server 8000
   ```

4. Acesse `http://localhost:8000` ou `http://localhost:3000`.

---

> *Construído com pragmatismo absoluto. Zero fluff, 100% execução.*
