// @ts-check
/**
 * DrawersController — Painel editorial seco de Case Study (01..05) + Briefing Comercial (Project Brief).
 * - Trava o scroll da janela enquanto aberto; fecha via ESC, botão [ CLOSE × ] ou clique no backdrop.
 * - Pré-seleciona categoria no Project Brief ao vir de um Case Study e exige Project Context obrigatório.
 */

import { getProjectById } from '../config/projects.js?v=20261213-12';
import { SITE_CONFIG } from '../config/siteConfig.js?v=20261213-12';

export class DrawersController {
  /**
   * @param {{ audioEngine?: any, siteConfig?: any }} [opts]
   */
  constructor({ audioEngine = null, siteConfig = SITE_CONFIG } = {}) {
    this.audio = audioEngine;
    this.siteConfig = siteConfig || SITE_CONFIG;
    this.disposed = false;
    this.activeDrawer = null;
    this.activeProject = null;

    this.selectedType = 'AI & AUTOMATION SYSTEMS';
    this.selectedEngagement = 'COMPLETE PRODUCT DEVELOPMENT';
    this.selectedTimeline = 'WITHIN 2–4 WEEKS';
    this.selectedBudget = '';
    this.copyBriefTimer = null;

    this.backdropEl = document.getElementById('studio-drawer-backdrop');
    this.caseDrawerEl = document.getElementById('case-study-drawer');
    this.briefDrawerEl = document.getElementById('project-brief-drawer');

    // Case Study fields
    this.csIndexEl = document.getElementById('cs-drawer-index');
    this.csCategoryEl = document.getElementById('cs-drawer-category');
    this.csTitleEl = document.getElementById('cs-drawer-title');
    this.csSubtitleEl = document.getElementById('cs-drawer-subtitle');
    this.csChallengeEl = document.getElementById('cs-drawer-challenge');
    this.csArchitectureEl = document.getElementById('cs-drawer-architecture');
    this.csStackEl = document.getElementById('cs-drawer-stack');
    this.csOutcomeEl = document.getElementById('cs-drawer-outcome');
    this.csLiveEl = document.getElementById('cs-drawer-live');
    this.csSimilarBtn = document.getElementById('cs-drawer-similar');
    this.csSimilarLabelEl = document.getElementById('cs-drawer-similar-label');

    // Brief Drawer inputs & feedback
    this.briefNameInput = /** @type {HTMLInputElement | null} */ (
      document.getElementById('brief-name-input')
    );
    this.briefContactInput = /** @type {HTMLInputElement | null} */ (
      document.getElementById('brief-contact-input')
    );
    this.briefContextInput = /** @type {HTMLTextAreaElement | null} */ (
      document.getElementById('brief-context-input')
    );
    this.briefContextError = document.getElementById('brief-context-error');
    this.briefEmailBtn = document.getElementById('brief-dispatch-email');
    this.briefWhatsappBtn = document.getElementById('brief-dispatch-whatsapp');
    this.briefCopyBtn = document.getElementById('brief-copy-btn');

    this.boundKeyDown = (e) => {
      if (e.key === 'Escape' && this.activeDrawer) {
        e.preventDefault();
        this.closeAll();
      }
    };
    this.boundWheelGuard = (e) => {
      if (!this.activeDrawer) return;
      const target = /** @type {HTMLElement | null} */ (e.target);
      if (target && target.closest('.studio-drawer__panel')) {
        return;
      }
      e.preventDefault();
    };

    this.init();
  }

  init() {
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('wheel', this.boundWheelGuard, { passive: false });

    this.backdropEl?.addEventListener('click', () => this.closeAll());
    document.querySelectorAll('[data-drawer-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio?.playOpticalHoverTick?.();
        this.closeAll();
      });
    });

    // Explore case study buttons & clickable rotary showcases (01..05)
    document.querySelectorAll('[data-s2-action="explore"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const projectId = btn.getAttribute('data-project-id') || '01';
        this.audio?.playOpticalHoverTick?.();
        this.openCaseStudy(projectId);
      });
    });

    // Primary CTA do Case Study -> abre Project Brief pré-selecionando a categoria do case
    this.csSimilarBtn?.addEventListener('click', () => {
      this.audio?.playOpticalHoverTick?.();
      this.openBrief({
        preselectCategory: this.activeProject?.briefCategory || 'AI & AUTOMATION SYSTEMS',
      });
    });

    // Start conversation / project brief buttons
    document.querySelectorAll('[data-s2-action="open-brief"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        this.audio?.playOpticalHoverTick?.();
        this.openBrief();
      });
    });

    // Single-select Field 01 — Project Category
    this.briefDrawerEl?.querySelectorAll('[data-brief-type]').forEach((chip) => {
      chip.addEventListener('click', () => {
        this.audio?.playOpticalHoverTick?.();
        this.selectedType = chip.getAttribute('data-brief-type') || this.selectedType;
        this.syncBriefChips();
      });
    });

    // Single-select Field 02 — Engagement Type
    this.briefDrawerEl?.querySelectorAll('[data-brief-engagement]').forEach((chip) => {
      chip.addEventListener('click', () => {
        this.audio?.playOpticalHoverTick?.();
        this.selectedEngagement = chip.getAttribute('data-brief-engagement') || this.selectedEngagement;
        this.syncBriefChips();
      });
    });

    // Single-select Field 03 — Project Timeline
    this.briefDrawerEl?.querySelectorAll('[data-brief-timeline]').forEach((chip) => {
      chip.addEventListener('click', () => {
        this.audio?.playOpticalHoverTick?.();
        this.selectedTimeline = chip.getAttribute('data-brief-timeline') || this.selectedTimeline;
        this.syncBriefChips();
      });
    });

    // Single-select Optional Field 06 — Project Budget
    this.briefDrawerEl?.querySelectorAll('[data-brief-budget]').forEach((chip) => {
      chip.addEventListener('click', () => {
        this.audio?.playOpticalHoverTick?.();
        const val = chip.getAttribute('data-brief-budget') || '';
        this.selectedBudget = this.selectedBudget === val ? '' : val;
        this.syncBriefChips();
      });
    });

    this.briefContextInput?.addEventListener('input', () => {
      if (this.briefContextInput?.value?.trim()) {
        this.clearContextValidation();
      }
    });

    this.briefEmailBtn?.addEventListener('click', () => {
      this.audio?.playOpticalHoverTick?.();
      if (!this.validateContext()) return;
      const { subject, body } = this.buildBriefPayload();
      const toEmail = this.siteConfig.email || 'contato@senslabs.com.br';
      const href = `mailto:${toEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      window.location.href = href;
    });

    this.briefWhatsappBtn?.addEventListener('click', () => {
      this.audio?.playOpticalHoverTick?.();
      if (!this.validateContext()) return;
      const { body } = this.buildBriefPayload();
      const rawPhone = this.siteConfig.whatsappDigits || this.siteConfig.whatsapp || '5542998564197';
      const digits = String(rawPhone).replace(/\D+/g, '') || '5542998564197';
      const url = `https://wa.me/${digits}?text=${encodeURIComponent(body)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    });

    this.briefCopyBtn?.addEventListener('click', () => {
      this.audio?.playOpticalHoverTick?.();
      if (!this.validateContext()) return;
      const { body } = this.buildBriefPayload();
      if (this.briefCopyBtn) {
        this.briefCopyBtn.textContent = 'COPIED ✓';
      }
      if (this.copyBriefTimer !== null) clearTimeout(this.copyBriefTimer);
      this.copyBriefTimer = window.setTimeout(() => {
        if (this.briefCopyBtn) {
          this.briefCopyBtn.textContent = 'COPY BRIEF TEXT';
        }
        this.copyBriefTimer = null;
      }, 2200);

      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(body).catch(() => {});
      } else {
        const tmp = document.createElement('textarea');
        tmp.value = body;
        tmp.setAttribute('readonly', '');
        tmp.style.position = 'fixed';
        tmp.style.opacity = '0';
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand('copy');
        tmp.remove();
      }
    });

    this.syncBriefChips();
  }

  validateContext() {
    const val = this.briefContextInput?.value?.trim() || '';
    if (val.length > 0) {
      this.clearContextValidation();
      return true;
    }
    this.briefContextInput?.classList.add('is-invalid');
    this.briefContextInput?.setAttribute('aria-invalid', 'true');
    if (this.briefContextError) {
      this.briefContextError.hidden = false;
    }
    this.briefContextInput?.focus();
    return false;
  }

  clearContextValidation() {
    this.briefContextInput?.classList.remove('is-invalid');
    this.briefContextInput?.removeAttribute('aria-invalid');
    if (this.briefContextError) {
      this.briefContextError.hidden = true;
    }
  }

  syncBriefChips() {
    const syncGroup = (selector, attr, currentVal) => {
      this.briefDrawerEl?.querySelectorAll(selector).forEach((chip) => {
        const active = chip.getAttribute(attr) === currentVal;
        chip.classList.toggle('is-selected', active);
        chip.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    };
    syncGroup('[data-brief-type]', 'data-brief-type', this.selectedType);
    syncGroup('[data-brief-engagement]', 'data-brief-engagement', this.selectedEngagement);
    syncGroup('[data-brief-timeline]', 'data-brief-timeline', this.selectedTimeline);
    syncGroup('[data-brief-budget]', 'data-brief-budget', this.selectedBudget);
  }

  buildBriefPayload() {
    const name = this.briefNameInput?.value?.trim() || 'Not provided';
    const contact = this.briefContactInput?.value?.trim() || 'Not provided';
    const budget = this.selectedBudget || 'Not specified';
    const context = this.briefContextInput?.value?.trim() || '';
    const subject = `Sens Labs — Project Brief: ${this.selectedType}`;
    const body = [
      'SENS LABS // PROJECT BRIEF',
      '----------------------------------------',
      `Project Category: ${this.selectedType}`,
      `Engagement Type: ${this.selectedEngagement}`,
      `Target Timeline: ${this.selectedTimeline}`,
      `Name / Company: ${name}`,
      `Direct Contact: ${contact}`,
      `Estimated Budget: ${budget}`,
      '',
      'Project Context:',
      context,
    ].join('\n');
    return { subject, body };
  }

  /**
   * @param {string} projectId
   */
  openCaseStudy(projectId) {
    const project = getProjectById(projectId);
    if (!project || !this.caseDrawerEl) return;
    this.activeProject = project;

    if (this.csIndexEl) this.csIndexEl.textContent = project.eyebrow;
    if (this.csCategoryEl) this.csCategoryEl.textContent = project.caseCategory;
    if (this.csTitleEl) this.csTitleEl.textContent = project.title;
    if (this.csSubtitleEl) this.csSubtitleEl.textContent = project.caseSubtitle;
    if (this.csChallengeEl) this.csChallengeEl.textContent = project.challenge;
    if (this.csArchitectureEl) this.csArchitectureEl.textContent = project.architecture;
    if (this.csOutcomeEl) this.csOutcomeEl.textContent = project.outcome;
    if (this.csSimilarLabelEl) this.csSimilarLabelEl.textContent = project.primaryCta;

    if (this.csStackEl) {
      this.csStackEl.innerHTML = '';
      for (let i = 0; i < project.tags.length; i++) {
        const chip = document.createElement('span');
        chip.className = 'studio-drawer__chip';
        chip.textContent = project.tags[i];
        this.csStackEl.appendChild(chip);
      }
    }

    if (this.csLiveEl) {
      this.csLiveEl.setAttribute('href', project.sourceUrl || this.siteConfig.githubUrl);
      const labelSpan = this.csLiveEl.querySelector('[data-live-label]');
      if (labelSpan) labelSpan.textContent = project.secondaryCta || 'EXPLORE SOURCE CODE';
    }

    this.briefDrawerEl?.classList.remove('is-open');
    this.briefDrawerEl?.setAttribute('aria-hidden', 'true');

    this.backdropEl?.classList.add('is-open');
    this.caseDrawerEl.classList.add('is-open');
    this.caseDrawerEl.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('is-drawer-open');
    this.activeDrawer = 'case-study';
  }

  /**
   * @param {{ preselectCategory?: string }} [opts]
   */
  openBrief({ preselectCategory = '' } = {}) {
    if (!this.briefDrawerEl) return;
    if (preselectCategory) {
      this.selectedType = preselectCategory;
      this.syncBriefChips();
    }
    this.clearContextValidation();

    this.caseDrawerEl?.classList.remove('is-open');
    this.caseDrawerEl?.setAttribute('aria-hidden', 'true');

    this.backdropEl?.classList.add('is-open');
    this.briefDrawerEl.classList.add('is-open');
    this.briefDrawerEl.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('is-drawer-open');
    this.activeDrawer = 'project-brief';
  }

  closeAll() {
    this.backdropEl?.classList.remove('is-open');
    this.caseDrawerEl?.classList.remove('is-open');
    this.caseDrawerEl?.setAttribute('aria-hidden', 'true');
    this.briefDrawerEl?.classList.remove('is-open');
    this.briefDrawerEl?.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('is-drawer-open');
    this.activeDrawer = null;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.closeAll();
    if (this.copyBriefTimer !== null) {
      clearTimeout(this.copyBriefTimer);
      this.copyBriefTimer = null;
    }
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('wheel', this.boundWheelGuard);
  }
}
