// @ts-check
/**
 * ProjectsConfig — Os 5 Cases Reais da Sens Labs (Portais 01 a 05).
 */

/**
 * @typedef {Object} ProjectItem
 * @property {string} id
 * @property {string} cardCategory
 * @property {string} title
 * @property {string} cardSubtitle
 * @property {string} cardDescription
 * @property {string} eyebrow
 * @property {string} caseCategory
 * @property {string} caseSubtitle
 * @property {string} challenge
 * @property {string} architecture
 * @property {string[]} tags
 * @property {string} outcome
 * @property {string} primaryCta
 * @property {string} secondaryCta
 * @property {string} sourceUrl
 * @property {string} briefCategory
 */

/** @type {readonly ProjectItem[]} */
export const PROJECTS = Object.freeze([
  Object.freeze({
    id: '01',
    cardCategory: 'HEALTHCARE TECHNOLOGY',
    title: 'GLOSAZERO',
    cardSubtitle: 'INTELLIGENT DOCUMENT ENGINE',
    cardDescription:
      'A deterministic healthcare billing platform engineered to reconcile TISS records, detect silent omissions and underpayments, and automate structured claim appeals.',
    eyebrow: '01 // CASE STUDY',
    caseCategory: 'HEALTHCARE TECHNOLOGY & ENTERPRISE SAAS',
    caseSubtitle: 'DETERMINISTIC BILLING AUDIT ENGINE',
    challenge:
      'Healthcare billing operations involve complex TISS records, inconsistent XML structures and financial discrepancies. Manual reconciliation makes it difficult to identify silent omissions, underpayments and incorrect claim denials.',
    architecture:
      'Engineered a full-stack auditing platform using FastAPI and SQLModel, with structured persistence and tolerant XML processing. Implemented deterministic financial calculations using integer-based currency values, automated discrepancy detection and structured TISS appeal generation.',
    tags: [
      'PYTHON / FASTAPI',
      'POSTGRESQL / SQLMODEL',
      'XML PROCESSING',
      'FINANCIAL VALIDATION',
      'NEXT.JS',
    ],
    outcome:
      'A deterministic auditing workflow capable of identifying billing discrepancies, tracing financial inconsistencies and generating structured technical documentation for claim appeals.',
    primaryCta: 'REQUEST SIMILAR BUILD',
    secondaryCta: 'EXPLORE SOURCE CODE',
    sourceUrl: 'https://github.com/joaosens/GlosaZero',
    briefCategory: 'FULL-STACK SAAS / WEB APPLICATION',
  }),
  Object.freeze({
    id: '02',
    cardCategory: 'MANUFACTURING TECHNOLOGY',
    title: 'ORCAEXATO',
    cardSubtitle: 'INTELLIGENT MANUFACTURING PRICING',
    cardDescription:
      'A configurable CPQ system for custom manufacturing, combining material optimization, margin enforcement and automated commercial proposals.',
    eyebrow: '02 // CASE STUDY',
    caseCategory: 'MANUFACTURING TECHNOLOGY & CPQ SYSTEMS',
    caseSubtitle: 'CONFIGURABLE PRICING & QUOTATION ENGINE',
    challenge:
      'Custom manufacturing businesses face complex pricing operations involving variable dimensions, material costs, production rules and profit margins. Manual quotation processes make pricing inconsistent and material utilization difficult to optimize.',
    architecture:
      'Developed a full-stack CPQ platform with a FastAPI backend and React interface. Implemented configurable pricing formulas through a safe AST-based evaluator, deterministic calculations using integer currency and millimeter-based dimensions, margin enforcement, bill of materials generation and 2D guillotine cutting optimization.',
    tags: [
      'PYTHON / FASTAPI',
      'REACT / TYPESCRIPT',
      'POSTGRESQL / SQLMODEL',
      'CPQ ENGINE',
      'MATERIAL OPTIMIZATION',
    ],
    outcome:
      'An integrated quotation engine that connects configurable pricing rules, material optimization and commercial proposal generation within a structured manufacturing workflow.',
    primaryCta: 'REQUEST SIMILAR BUILD',
    secondaryCta: 'EXPLORE SOURCE CODE',
    sourceUrl: 'https://github.com/joaosens/OrcaExato',
    briefCategory: 'FULL-STACK SAAS / WEB APPLICATION',
  }),
  Object.freeze({
    id: '03',
    cardCategory: 'DATA ENGINEERING',
    title: 'DATAFORGE',
    cardSubtitle: 'END-TO-END DATA INFRASTRUCTURE',
    cardDescription:
      'A complete Medallion architecture transforming raw e-commerce datasets into validated analytical models, dimensional warehouses and business intelligence.',
    eyebrow: '03 // CASE STUDY',
    caseCategory: 'DATA ENGINEERING & INFRASTRUCTURE',
    caseSubtitle: 'ORCHESTRATED ANALYTICAL DATA PLATFORM',
    challenge:
      'Raw e-commerce datasets contain inconsistent structures, missing values and fragmented information. Without reliable ingestion, validation and transformation layers, analytical workloads become difficult to maintain and trust.',
    architecture:
      'Designed an end-to-end data pipeline implementing Bronze, Silver and Gold processing layers. Apache Airflow orchestrates ingestion and transformation workflows, while Great Expectations provides data quality validation. PostgreSQL serves as the analytical warehouse, structured around dimensional Star Schema modeling, with Parquet supporting analytical data storage.',
    tags: [
      'PYTHON / SQL',
      'APACHE AIRFLOW 3',
      'POSTGRESQL',
      'GREAT EXPECTATIONS',
      'MEDALLION ARCHITECTURE',
      'PARQUET',
    ],
    outcome:
      'A reproducible data engineering pipeline that transforms raw e-commerce data into validated analytical assets, supported by orchestration, data quality controls and dimensional modeling.',
    primaryCta: 'REQUEST SIMILAR BUILD',
    secondaryCta: 'EXPLORE SOURCE CODE',
    sourceUrl: 'https://github.com/joaosens/DataforgeEndToEnd',
    briefCategory: 'DATA ENGINEERING / INFRASTRUCTURE',
  }),
  Object.freeze({
    id: '04',
    cardCategory: 'AI & AUTOMATION SYSTEMS',
    title: 'CONTENT AI TECH',
    cardSubtitle: 'AUTONOMOUS AUDIOVISUAL PRODUCTION',
    cardDescription:
      'An AI-powered production pipeline connecting trend ingestion, LLM-based scripting, audiovisual direction, speech synchronization and automated rendering.',
    eyebrow: '04 // CASE STUDY',
    caseCategory: 'AI SYSTEMS & AUDIOVISUAL AUTOMATION',
    caseSubtitle: 'AUTONOMOUS CONTENT PRODUCTION ENGINE',
    challenge:
      'Audiovisual production involves disconnected workflows across research, scripting, creative direction, voice generation and video rendering. Coordinating these stages manually introduces operational friction and makes repeatable production difficult.',
    architecture:
      'Engineered a multi-stage orchestration pipeline connecting automated trend ingestion, LLM-driven scriptwriting, AI-assisted art direction and speech synthesis. A structured storyboard workflow supports human approval before dispatching validated production data to a Remotion-based rendering engine.',
    tags: [
      'TYPESCRIPT',
      'LLM ORCHESTRATION',
      'GROQ',
      'ELEVENLABS',
      'REMOTION',
      'AUTOMATED WORKFLOWS',
    ],
    outcome:
      'A modular audiovisual production pipeline that connects research, narrative generation, voice synthesis and automated rendering through structured orchestration and human approval.',
    primaryCta: 'BUILD AN AI PRODUCTION SYSTEM',
    secondaryCta: 'EXPLORE SOURCE CODE',
    sourceUrl: 'https://github.com/joaosens/ContentAITech',
    briefCategory: 'AI-POWERED AUDIOVISUAL PRODUCTION',
  }),
  Object.freeze({
    id: '05',
    cardCategory: 'AI & AUTOMATION SAAS',
    title: 'DOCCERTO',
    cardSubtitle: 'INTELLIGENT DOCUMENT PROCESSING',
    cardDescription:
      'A multi-tenant document processing platform combining automated quality inspection, compliance rules, audit trails and secure document handling.',
    eyebrow: '05 // CASE STUDY',
    caseCategory: 'DOCUMENT INTELLIGENCE & ENTERPRISE SAAS',
    caseSubtitle: 'INTELLIGENT DOCUMENT PROCESSING ENGINE',
    challenge:
      'Businesses processing large volumes of heterogeneous documents face operational bottlenecks caused by poor image quality, expired files, password-protected PDFs and inconsistent document submissions. Manual verification makes compliance and traceability difficult to maintain.',
    architecture:
      'Developed a multi-tenant document processing platform using FastAPI, Pydantic and SQLModel. Implemented automated document quality inspection, compliance validation, image processing, structured audit trails and SHA-256-based audit documentation, with controlled document lifecycle and LGPD-oriented data retention.',
    tags: [
      'PYTHON / FASTAPI',
      'NEXT.JS / TYPESCRIPT',
      'PYDANTIC / SQLMODEL',
      'DOCUMENT PROCESSING',
      'MULTI-TENANCY',
      'DOCKER',
    ],
    outcome:
      'A structured document intelligence workflow combining automated quality checks, compliance validation, traceable audit records and controlled document handling.',
    primaryCta: 'REQUEST SIMILAR BUILD',
    secondaryCta: 'EXPLORE SOURCE CODE',
    sourceUrl: 'https://github.com/joaosens/DocCerto',
    briefCategory: 'AI & AUTOMATION SYSTEMS',
  }),
]);

/**
 * @param {string | null | undefined} id
 * @returns {ProjectItem | undefined}
 */
export function getProjectById(id) {
  return PROJECTS.find((p) => p.id === id);
}
