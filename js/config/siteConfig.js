// @ts-check
/**
 * SiteConfig — Constantes centralizadas de identidade, contatos, links e Footer da Sens Labs.
 * Lê os valores parametrizados do `.env` (via EnvConfig) com fallbacks idênticos em produção.
 */
import { DEFAULT_ENV } from './envConfig.js?v=20261213-16';

const strEnv = (env, key, fallback) => {
  const val = env?.[key];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : fallback;
};

export const SITE_CONFIG = Object.freeze({
  studioName: 'SENS LABS',
  authorName: 'JOÃO SENS',
  liveUrl: 'https://portfolio-joaosens.vercel.app',
  email: DEFAULT_ENV.SITE_CONTACT_EMAIL,
  whatsapp: DEFAULT_ENV.SITE_CONTACT_WHATSAPP,
  githubUrl: DEFAULT_ENV.SITE_GITHUB_URL,
  linkedinUrl: DEFAULT_ENV.SITE_LINKEDIN_URL,
  footerEyebrow: DEFAULT_ENV.SITE_FOOTER_EYEBROW,
  footerHeadline: DEFAULT_ENV.SITE_FOOTER_HEADLINE,
  footerDescription: DEFAULT_ENV.SITE_FOOTER_DESCRIPTION,
  footerPrimaryCta: DEFAULT_ENV.SITE_FOOTER_PRIMARY_CTA,
  footerBranding: DEFAULT_ENV.SITE_FOOTER_BRANDING,
  footerCopyright: DEFAULT_ENV.SITE_FOOTER_COPYRIGHT,
});

/**
 * Resolve configuração completa do site combinando `.env` carregado e fallbacks.
 * @param {Record<string, any>} [env]
 */
export function resolveSiteConfig(env = DEFAULT_ENV) {
  const whatsappRaw = strEnv(env, 'SITE_CONTACT_WHATSAPP', SITE_CONFIG.whatsapp);
  const whatsappDigits = whatsappRaw.replace(/\D+/g, '') || '5542998564197';
  const headlineRaw = strEnv(env, 'SITE_FOOTER_HEADLINE', SITE_CONFIG.footerHeadline);
  const headlineLines = headlineRaw
    .split('|')
    .map((line) => line.trim())
    .filter(Boolean);

  return Object.freeze({
    studioName: 'SENS LABS',
    authorName: 'JOÃO SENS',
    liveUrl: 'https://portfolio-joaosens.vercel.app',
    email: strEnv(env, 'SITE_CONTACT_EMAIL', SITE_CONFIG.email),
    whatsapp: whatsappRaw,
    whatsappDigits,
    githubUrl: strEnv(env, 'SITE_GITHUB_URL', SITE_CONFIG.githubUrl),
    linkedinUrl: strEnv(env, 'SITE_LINKEDIN_URL', SITE_CONFIG.linkedinUrl),
    footerEyebrow: strEnv(env, 'SITE_FOOTER_EYEBROW', SITE_CONFIG.footerEyebrow),
    footerHeadlineLines: headlineLines.length ? headlineLines : ["LET'S BUILD", "WHAT DOESN'T", 'EXIST YET.'],
    footerDescription: strEnv(env, 'SITE_FOOTER_DESCRIPTION', SITE_CONFIG.footerDescription),
    footerPrimaryCta: strEnv(env, 'SITE_FOOTER_PRIMARY_CTA', SITE_CONFIG.footerPrimaryCta),
    footerBranding: strEnv(env, 'SITE_FOOTER_BRANDING', SITE_CONFIG.footerBranding),
    footerCopyright: strEnv(env, 'SITE_FOOTER_COPYRIGHT', SITE_CONFIG.footerCopyright),
  });
}
