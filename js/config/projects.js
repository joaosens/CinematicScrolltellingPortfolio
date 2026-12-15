// @ts-check
/**
 * ProjectsConfig — Cases reais e capacidades flagship da Sens Labs (Portais 01 a 05).
 */

/**
 * @typedef {Object} ProjectItem
 * @property {string} id
 * @property {string} title
 * @property {string} category
 * @property {string} subtitle
 * @property {string} summary
 * @property {string[]} tags
 * @property {string} challenge
 * @property {string} architecture
 * @property {string[]} stack
 * @property {string} outcome
 * @property {string} liveUrl
 * @property {string} liveLabel
 * @property {'doccerto' | 'orcaexato' | 'glosazero' | 'webgllab' | 'initiate'} visualTheme
 * @property {boolean} [isCta]
 */

/** @type {readonly ProjectItem[]} */
export const PROJECTS = Object.freeze([
  Object.freeze({
    id: '01',
    title: 'DOCCERTO',
    category: 'AI & AUTOMATION SAAS',
    subtitle: 'INTELLIGENT DOCUMENT ENGINE',
    summary: 'INTELLIGENT DOCUMENT ENGINE — AUTOMATED EXTRACTION, VALIDATION & WORKFLOWS.',
    tags: ['AI PIPELINE', 'OCR', 'AUTOMATION', 'FULL-STACK'],
    challenge:
      'Enterprises processing thousands of heterogeneous PDFs, invoices, and compliance filings struggled with fragile manual triage and brittle regex parsers that broke whenever vendor layouts changed.',
    architecture:
      'Designed an asynchronous FastAPI ingestion pipeline orchestrating multi-stage OCR normalization, LLM structured extraction with deterministic schema validation, confidence scoring queues, and an instant human-in-the-loop review workbench.',
    stack: ['Python / FastAPI', 'Structured LLM Extraction', 'PostgreSQL', 'Worker Queues', 'TypeScript UI'],
    outcome:
      'Reduced document verification cycle times by over 80% while delivering auditable extraction traces and zero-touch routing for high-confidence batches.',
    liveUrl: 'https://github.com/joaosens',
    liveLabel: 'REQUEST ARCHITECTURE WALKTHROUGH',
    visualTheme: 'doccerto',
  }),
  Object.freeze({
    id: '02',
    title: 'ORCAEXATO',
    category: 'FULL-STACK WEB PRODUCT',
    subtitle: 'PRECISION QUOTING PLATFORM',
    summary: 'PRECISION QUOTING PLATFORM — PARAMETRIC PRICING ENGINE & COMMERCIAL PIPELINE.',
    tags: ['PRICING ENGINE', 'SAAS', 'REAL-TIME', 'UX ARCHITECTURE'],
    challenge:
      'Technical and engineering sales teams relied on disconnected spreadsheets to price multi-variable proposals, causing margin leakage, slow quote turnarounds, and version-control errors.',
    architecture:
      'Engineered a parametric calculation core backed by PostgreSQL rule matrices, real-time margin guardrails, automated PDF proposal rendering, and role-scoped approval workflows built for low-latency field quoting.',
    stack: ['FastAPI / Python', 'PostgreSQL', 'Parametric Rule Engine', 'PDF Compiler', 'Docker / Caddy'],
    outcome:
      'Cut proposal generation from hours to under three minutes while enforcing consistent gross-margin floors across every commercial rep.',
    liveUrl: 'https://github.com/joaosens',
    liveLabel: 'REQUEST LIVE DEMO',
    visualTheme: 'orcaexato',
  }),
  Object.freeze({
    id: '03',
    title: 'GLOSAZERO / RECUPERASIMPLES',
    category: 'REVENUE RECOVERY & COMPLIANCE',
    subtitle: 'AUDIT & RECOVERY ARCHITECTURE',
    summary: 'REVENUE RECOVERY & COMPLIANCE ARCHITECTURE — AUTOMATED FISCAL & BILLING AUDIT.',
    tags: ['COMPLIANCE', 'REVENUE OPS', 'DATA PIPELINE', 'AUDIT'],
    challenge:
      'High-volume billing and tax regimes silently leak recurring revenue through unnoticed disallowances (glosas), misclassified NCM/CFOP rules, and missed recovery deadlines.',
    architecture:
      'Built a deterministic cross-ledger reconciliation engine ingesting XML/SPED batches, flagging divergence signatures in real time, and packaging ready-to-file recovery dossiers with full cryptographic audit trails.',
    stack: ['Python Data Pipelines', 'PostgreSQL', 'Compliance Rule Graph', 'FastAPI', 'Automated Dossiers'],
    outcome:
      'Surfaced trapped recoverable credits within the first audit pass and turned reactive billing firefighting into continuous automated compliance.',
    liveUrl: 'https://github.com/joaosens',
    liveLabel: 'REQUEST AUDIT OVERVIEW',
    visualTheme: 'glosazero',
  }),
  Object.freeze({
    id: '04',
    title: 'CREATIVE WEBGL & AUDIO LAB',
    category: 'INTERACTIVE ENGINEERING',
    subtitle: 'THREE.JS, GLSL SHADERS & WEB AUDIO',
    summary: 'THREE.JS, CUSTOM GLSL SHADERS, RIVE WASM & REAL-TIME WEB AUDIO ENGINEERING.',
    tags: ['THREE.JS', 'GLSL', 'RIVE WASM', 'WEB AUDIO API'],
    challenge:
      'Most interactive brand sites sacrifice frame pacing or sound design under heavy React bundles, breaking immersion on standard laptops and mobile viewports.',
    architecture:
      'Built zero-bloat vanilla ES engines pairing single-draw-call Three.js instancing, custom domain-warped GLSL shaders, Rive state machines synced to GSAP ScrollTrigger, and procedural Web Audio Foley.',
    stack: ['Three.js WebGL', 'Custom GLSL', 'Web Audio API', 'Rive WASM', 'GSAP ScrollTrigger'],
    outcome:
      'Sustained 60fps narrative pacing and tactile audio-visual synchronization with sub-20KB core orchestration overhead.',
    liveUrl: 'https://github.com/joaosens',
    liveLabel: 'INSPECT TECHNICAL BREAKDOWN',
    visualTheme: 'webgllab',
  }),
  Object.freeze({
    id: '05',
    title: 'INITIATE A PROJECT',
    category: 'DIRECT STUDIO ENGAGEMENT',
    subtitle: 'CUSTOM SAAS, AI SYSTEMS & FLAGSHIP WEB',
    summary: 'COMMISSION AN AI SYSTEM, SAAS PRODUCT OR FLAGSHIP INTERACTIVE EXPERIENCE.',
    tags: ['PRODUCT STUDIO', 'AI', 'WEBGL', 'HIGH-TICKET'],
    challenge: '',
    architecture: '',
    stack: [],
    outcome: '',
    liveUrl: '',
    liveLabel: 'START A PROJECT BRIEF',
    visualTheme: 'initiate',
    isCta: true,
  }),
]);

/**
 * @param {string | null | undefined} id
 * @returns {ProjectItem | undefined}
 */
export function getProjectById(id) {
  return PROJECTS.find((p) => p.id === id);
}
