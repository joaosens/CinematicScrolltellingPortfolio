// @ts-check
/**
 * DrawersController — Painel editorial seco de Case Study (01..04) + Briefing Self-Serve (05 / Footer).
 * - Trava o scroll da janela enquanto aberto; fecha via ESC, botão [ CLOSE ] ou clique no backdrop.
 * - Integrado com AudioEngine.playOpticalHoverTick() e SITE_CONFIG.
 */

import { getProjectById } from '../config/projects.js?v=20261213-9';
import { SITE_CONFIG } from '../config/siteConfig.js?v=20261213-9';

export class DrawersController {
  /**
   * @param {{ audioEngine?: any }} [opts]
   */
  constructor({ audioEngine = null } = {}) {
    this.audio = audioEngine;
    this.disposed = false;
    this.activeDrawer = null;
    this.selectedType = 'AI & Automation SaaS';
    this.selectedScope = 'Flagship Build (6–10 Weeks)';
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

    // Brief Drawer inputs
    this.briefContextInput = /** @type {HTMLTextAreaElement | null} */ (
      document.getElementById('brief-context-input')
    );
    this.briefNameInput = /** @type {HTMLInputElement | null} */ (
      document.getElementById('brief-name-input')
    );
    this.briefContactInput = /** @type {HTMLInputElement | null} */ (
      document.getElementById('brief-contact-input')
    );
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

    // Explore case study buttons (01..04)
    document.querySelectorAll('[data-s2-action="explore"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const projectId = btn.getAttribute('data-project-id') || '01';
        this.audio?.playOpticalHoverTick?.();
        this.openCaseStudy(projectId);
      });
    });

    // Request similar build -> prefill Brief Drawer
    this.csSimilarBtn?.addEventListener('click', () => {
      const title = this.csTitleEl?.textContent || 'Custom System';
      this.audio?.playOpticalHoverTick?.();
      this.openBrief({ prefillContext: `Interested in a build similar to ${title}.` });
    });

    // Start project brief buttons (Portal 05 + Footer CTA)
    document.querySelectorAll('[data-s2-action="open-brief"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        this.audio?.playOpticalHoverTick?.();
        this.openBrief();
      });
    });

    // Option chips in Brief Drawer
    this.briefDrawerEl?.querySelectorAll('[data-brief-type]').forEach((chip) => {
      chip.addEventListener('click', () => {
        this.audio?.playOpticalHoverTick?.();
        this.selectedType = chip.getAttribute('data-brief-type') || this.selectedType;
        this.syncBriefChips();
      });
    });

    this.briefDrawerEl?.querySelectorAll('[data-brief-scope]').forEach((chip) => {
      chip.addEventListener('click', () => {
        this.audio?.playOpticalHoverTick?.();
        this.selectedScope = chip.getAttribute('data-brief-scope') || this.selectedScope;
        this.syncBriefChips();
      });
    });

    this.briefEmailBtn?.addEventListener('click', () => {
      this.audio?.playOpticalHoverTick?.();
      const { subject, body } = this.buildBriefPayload();
      const href = `mailto:${SITE_CONFIG.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      window.location.href = href;
    });

    this.briefWhatsappBtn?.addEventListener('click', () => {
      this.audio?.playOpticalHoverTick?.();
      const { body } = this.buildBriefPayload();
      const digits = (SITE_CONFIG.whatsappNumber || '').replace(/\D+/g, '') || '5500000000000';
      const url = `https://wa.me/${digits}?text=${encodeURIComponent(body)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    });

    this.briefCopyBtn?.addEventListener('click', () => {
      this.audio?.playOpticalHoverTick?.();
      const { body } = this.buildBriefPayload();
      if (this.briefCopyBtn) {
        this.briefCopyBtn.textContent = 'BRIEF COPIED';
      }
      if (this.copyBriefTimer !== null) clearTimeout(this.copyBriefTimer);
      this.copyBriefTimer = window.setTimeout(() => {
        if (this.briefCopyBtn) {
          this.briefCopyBtn.textContent = 'COPY BRIEF TEXT';
        }
        this.copyBriefTimer = null;
      }, 2200);
      navigator.clipboard?.writeText(body).catch(() => {});
    });

    this.syncBriefChips();
  }

  syncBriefChips() {
    this.briefDrawerEl?.querySelectorAll('[data-brief-type]').forEach((chip) => {
      const active = chip.getAttribute('data-brief-type') === this.selectedType;
      chip.classList.toggle('is-selected', active);
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    this.briefDrawerEl?.querySelectorAll('[data-brief-scope]').forEach((chip) => {
      const active = chip.getAttribute('data-brief-scope') === this.selectedScope;
      chip.classList.toggle('is-selected', active);
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  buildBriefPayload() {
    const name = this.briefNameInput?.value?.trim() || 'Not specified';
    const contact = this.briefContactInput?.value?.trim() || 'Not specified';
    const context = this.briefContextInput?.value?.trim() || 'High-impact product engineering inquiry.';
    const subject = `[Sens Labs Brief] ${this.selectedType} — ${this.selectedScope}`;
    const body = [
      `SENS LABS — PROJECT BRIEF`,
      `Project Type: ${this.selectedType}`,
      `Scope & Timeline: ${this.selectedScope}`,
      `Name / Company: ${name}`,
      `Direct Contact: ${contact}`,
      `Context: ${context}`,
    ].join('\n');
    return { subject, body };
  }

  /**
   * @param {string} projectId
   */
  openCaseStudy(projectId) {
    const project = getProjectById(projectId);
    if (!project || !this.caseDrawerEl) return;

    if (this.csIndexEl) this.csIndexEl.textContent = `${project.id} // CASE STUDY`;
    if (this.csCategoryEl) this.csCategoryEl.textContent = project.category;
    if (this.csTitleEl) this.csTitleEl.textContent = project.title;
    if (this.csSubtitleEl) this.csSubtitleEl.textContent = project.subtitle;
    if (this.csChallengeEl) this.csChallengeEl.textContent = project.challenge;
    if (this.csArchitectureEl) this.csArchitectureEl.textContent = project.architecture;
    if (this.csOutcomeEl) this.csOutcomeEl.textContent = project.outcome;

    if (this.csStackEl) {
      this.csStackEl.innerHTML = '';
      for (let i = 0; i < project.stack.length; i++) {
        const chip = document.createElement('span');
        chip.className = 'studio-drawer__chip';
        chip.textContent = project.stack[i];
        this.csStackEl.appendChild(chip);
      }
    }

    if (this.csLiveEl) {
      this.csLiveEl.setAttribute('href', project.liveUrl || SITE_CONFIG.githubUrl);
      const labelSpan = this.csLiveEl.querySelector('[data-live-label]');
      if (labelSpan) labelSpan.textContent = project.liveLabel || 'VISIT LIVE';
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
   * @param {{ prefillContext?: string }} [opts]
   */
  openBrief({ prefillContext = '' } = {}) {
    if (!this.briefDrawerEl) return;
    if (prefillContext && this.briefContextInput) {
      this.briefContextInput.value = prefillContext;
    }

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
