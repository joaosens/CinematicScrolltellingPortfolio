export const DEFAULT_ENV = Object.freeze({
  SCROLL_TRACK_VH: 2450,
  SHOT6_SCROLL_WEIGHT: 0.24,
  INK_SCROLL_WEIGHT: 0.052,
  STAGE2_SCROLL_WEIGHT: 0.52,
  AUDIO_STAGE2_MUSIC_ENABLED: 1,
  SHOT_ASSET_CYCLES: 3,
  CYCLE_DURATION_SHOT2_SEC: 3.4,
  CYCLE_DURATION_SHOT3_SEC: 3.8,
  CYCLE_DURATION_SHOT5_SEC: 4.2,
  KINETIC_MIN_SCALE: 1.0,
  KINETIC_MAX_SCALE: 5.5,
  KINETIC_VELOCITY_DIVISOR: 420,
  KINETIC_ATTACK_RATE: 12.0,
  KINETIC_DECAY_RATE: 3.2,
  MAX_DPR_CHROMIUM: 2.0,
  MAX_DPR_GECKO: 1.35,
  BG_OVERSCAN_SCALE: 1.22,

  CLOUDDIVE_DENSITY: 0.88,
  FLAMEWIPE_HEIGHT: 0.44,
  FLAMEWIPE_SCORCH: 0.75,
  FLAMEWIPE_GLOW: 0.72,
  HEATSHRINK_BEAD: 0.74,
  HEATSHRINK_CREASES: 0.76,
  HEATSHRINK_HEAT: 0.85,

  SHOT1_CHAR_LEFT_PCT: 50,
  SHOT1_CHAR_BOTTOM_DVH: 16.6667,
  SHOT1_CHAR_HEIGHT_DVH: 56,
  SHOT1_CHAR_SCALE: 1.0,
  SHOT1_DANDELION_RIGHT_PCT: 13,
  SHOT1_DANDELION_TOP_DVH: -48,
  SHOT1_DANDELION_WIDTH_VW: 13,
  SHOT1_DANDELION_SWAY_VW: 6.5,
  SHOT1_DANDELION_SCALE: 1.0,

  SHOT2_PANEL_LEFT_PCT: 33.3333,
  SHOT2_PANEL_TOP_PCT: 50,
  SHOT2_PANEL_WIDTH_VH: 58,
  SHOT2_CHAR_HEIGHT_PCT: 118,
  SHOT2_CHAR_BOTTOM_PX: 2,
  SHOT2_CHAR_SCALE: 1.0,

  SHOT3_CHAR_LEFT_PCT: 50,
  SHOT3_CHAR_BOTTOM_DVH: -2,
  SHOT3_CHAR_HEIGHT_DVH: 74,
  SHOT3_CHAR_SCALE: 1.0,
  SHOT3_OVERLAY_LEFT_PCT: -8,
  SHOT3_OVERLAY_BOTTOM_DVH: -10,
  SHOT3_OVERLAY_WIDTH_PCT: 116,
  SHOT3_OVERLAY_HEIGHT_DVH: 62,
  SHOT3_OVERLAY_COVER_RATIO: 0.4,
  SHOT3_OVERLAY_SCALE: 1.0,
  SHOT3_WHEAT_MAX_BOTTOM_RATIO: 0.6,
  SHOT3_WHEAT_MIN_BOTTOM_RATIO: 0.38,
  SHOT3_WHEAT_SCALE: 1.35,

  SHOT4_PANEL_LEFT_PCT: 66.6667,
  SHOT4_PANEL_TOP_PCT: 34,
  SHOT4_PANEL_WIDTH_VH: 56,
  SHOT4_CHAR_HEIGHT_PCT: 144,
  SHOT4_CHAR_BOTTOM_PCT: -17,
  SHOT4_CHAR_SCALE: 1.0,
  SHOT4_EMBER_TOP_PCT: -22,
  SHOT4_EMBER_HEIGHT_PCT: 124,

  SHOT5_CHAR_LEFT_PCT: 50,
  SHOT5_CHAR_BOTTOM_DVH: -1.5,
  SHOT5_CHAR_HEIGHT_DVH: 64,
  SHOT5_CHAR_SCALE: 1.0,
  SHOT5_OVERLAY_LEFT_PCT: -6,
  SHOT5_OVERLAY_BOTTOM_DVH: -4,
  SHOT5_OVERLAY_WIDTH_PCT: 112,
  SHOT5_OVERLAY_HEIGHT_DVH: 82,
  SHOT5_OVERLAY_SCALE: 1.0,
  SHOT5_TRUNK_START_VW: 33.3333,
  SHOT5_TRUNK_END_VW: 83.3333,
  SHOT5_TRUNK_TOP_DVH: -6,
  SHOT5_TRUNK_HEIGHT_DVH: 114,
  SHOT5_TRUNK_SCALE: 1.0,

  SHOT6_CHAR_RIGHT_PCT: -3,
  SHOT6_CHAR_TOP_DVH: -4,
  SHOT6_CHAR_HEIGHT_DVH: 108,
  SHOT6_CHAR_SCALE: 1.0,
  SHOT6_MOBILE_LEFT_PCT: 50,
  SHOT6_MOBILE_OFFSET_X_PCT: -54,
  SHOT6_MOBILE_TOP_DVH: -4,
  SHOT6_MOBILE_HEIGHT_DVH: 108,
  SHOT6_MOBILE_SCALE: 1.0,

  MOBILE_SHOT1_CHAR_HEIGHT_DVH: 42,
  MOBILE_SHOT2_PANEL_WIDTH_VW: 86,
  MOBILE_SHOT3_CHAR_HEIGHT_DVH: 62,
  MOBILE_SHOT3_OVERLAY_HEIGHT_DVH: 50,
  MOBILE_SHOT4_PANEL_WIDTH_VW: 86,
  MOBILE_SHOT5_CHAR_HEIGHT_DVH: 46,
  MOBILE_SHOT5_OVERLAY_HEIGHT_DVH: 66,

  AUDIO_VOL_NORDIC: 0.35,
  AUDIO_VOL_NORDIC_STAGE2: 0.22,
  AUDIO_VOL_MELANCHOLIC: 0.38,
  AUDIO_VOL_MOUNTAIN_WIND: 0.072,
  AUDIO_VOL_SMOOTH_WIND: 0.088,
  AUDIO_VOL_BURNING: 0.24,
  AUDIO_VOL_DRY_GRASS: 0.16,
  AUDIO_VOL_DEEP_BREATH: 0.10,
  AUDIO_VOL_FLIP_PAGE: 0.68,
  AUDIO_VOL_VOICE_ENEMIES: 1.25,
  AUDIO_VOL_S2_FOLEY_MASTER: 1.15,
  AUDIO_VOL_S2_DAGGER_DRAG: 0.075,
  AUDIO_VOL_S2_HOVER_TICK: 0.085,
  AUDIO_VOL_S2_STATION_IMPACT: 0.14,

  AUDIO_FADE_AMBIENT_IN_SEC: 0.4,
  AUDIO_FADE_AMBIENT_OUT_SEC: 0.35,
  AUDIO_FADE_BURNING_IN_SEC: 0.4,
  AUDIO_FADE_BURNING_OUT_SEC: 0.6,
  AUDIO_FADE_BREATH_IN_SEC: 0.06,
  AUDIO_FADE_BREATH_OUT_SEC: 0.4,
  AUDIO_FADE_FLIP_IN_SEC: 0.01,
  AUDIO_FADE_FLIP_OUT_SEC: 0.15,
  AUDIO_FADE_VOICE_IN_SEC: 0.02,
  AUDIO_FADE_VOICE_ABORT_OUT_SEC: 0.3,
  AUDIO_FADE_VOICE_DUCK_IN_SEC: 0.3,
  AUDIO_FADE_VOICE_DUCK_OUT_SEC: 0.5,
  AUDIO_FADE_MUSIC_CROSSFADE_SEC: 1.2,
  AUDIO_FADE_DUCK_RAMP_SEC: 0.4,
  AUDIO_FADE_MUTE_SEC: 0.3,
  AUDIO_FADE_VISIBILITY_OUT_SEC: 0.3,
  AUDIO_FADE_VISIBILITY_IN_SEC: 0.4,

  AUDIO_EQ_SMOOTH_WIND_HP_HZ: 90,
  AUDIO_EQ_BURNING_LP_HZ: 4500,
  AUDIO_EQ_MASTER_LP_OPEN_HZ: 20000,
  AUDIO_EQ_TRANSITION_DIVE_MIN_HZ: 350,
  AUDIO_EQ_INK_DIVE_MIN_HZ: 160,

  AUDIO_SHOT5_DUCK_GAIN: 0.7,
  AUDIO_VOICE_DUCK_GAIN: 0.62,
  AUDIO_AMBIENT_MIN_RATE: 1.0,
  AUDIO_AMBIENT_MAX_RATE: 1.35,
  AUDIO_INK_MIN_MASTER_GAIN: 0.06,
  AUDIO_SHOT6_DELAY_SEC: 1.0,

  SITE_CONTACT_EMAIL: 'contato@senslabs.com.br',
  SITE_CONTACT_WHATSAPP: '+55 42 998564197',
  SITE_GITHUB_URL: 'https://github.com/joaosens',
  SITE_LINKEDIN_URL: 'https://www.linkedin.com/in/joao-eduardo-sens',
  SITE_FOOTER_EYEBROW: "HAVE A PROJECT IN MIND? LET'S MAKE IT REAL.",
  SITE_FOOTER_HEADLINE: "LET'S BUILD|WHAT DOESN'T|EXIST YET.",
  SITE_FOOTER_DESCRIPTION:
    'From complex software systems to AI-powered production pipelines and cinematic digital experiences, I build technology that turns ambitious ideas into tangible products.',
  SITE_FOOTER_PRIMARY_CTA: 'START A CONVERSATION',
  SITE_FOOTER_BRANDING: 'SENS LABS — JOÃO SENS',
  SITE_FOOTER_COPYRIGHT: '© 2026 ALL RIGHTS RESERVED.',
});

const CSS_VAR_MAP = [
  ['--env-scroll-track-vh', 'SCROLL_TRACK_VH', 'vh'],
  ['--env-bg-overscan', 'BG_OVERSCAN_SCALE', ''],

  ['--env-shot1-char-left', 'SHOT1_CHAR_LEFT_PCT', '%'],
  ['--env-shot1-char-bottom', 'SHOT1_CHAR_BOTTOM_DVH', 'dvh'],
  ['--env-shot1-char-height', 'SHOT1_CHAR_HEIGHT_DVH', 'dvh'],
  ['--env-shot1-char-scale', 'SHOT1_CHAR_SCALE', ''],
  ['--env-shot1-dandelion-right', 'SHOT1_DANDELION_RIGHT_PCT', '%'],
  ['--env-shot1-dandelion-top', 'SHOT1_DANDELION_TOP_DVH', 'dvh'],
  ['--env-shot1-dandelion-width', 'SHOT1_DANDELION_WIDTH_VW', 'vw'],

  ['--env-shot2-panel-left', 'SHOT2_PANEL_LEFT_PCT', '%'],
  ['--env-shot2-panel-top', 'SHOT2_PANEL_TOP_PCT', '%'],
  ['--env-shot2-panel-width', 'SHOT2_PANEL_WIDTH_VH', 'dvh'],
  ['--env-shot2-char-height', 'SHOT2_CHAR_HEIGHT_PCT', '%'],
  ['--env-shot2-char-bottom-px', 'SHOT2_CHAR_BOTTOM_PX', 'px'],
  ['--env-shot2-char-scale', 'SHOT2_CHAR_SCALE', ''],

  ['--env-shot3-char-left', 'SHOT3_CHAR_LEFT_PCT', '%'],
  ['--env-shot3-char-bottom', 'SHOT3_CHAR_BOTTOM_DVH', 'dvh'],
  ['--env-shot3-char-height', 'SHOT3_CHAR_HEIGHT_DVH', 'dvh'],
  ['--env-shot3-char-scale', 'SHOT3_CHAR_SCALE', ''],
  ['--env-shot3-overlay-left', 'SHOT3_OVERLAY_LEFT_PCT', '%'],
  ['--env-shot3-overlay-bottom', 'SHOT3_OVERLAY_BOTTOM_DVH', 'dvh'],
  ['--env-shot3-overlay-width', 'SHOT3_OVERLAY_WIDTH_PCT', '%'],
  ['--env-shot3-overlay-height', 'SHOT3_OVERLAY_HEIGHT_DVH', 'dvh'],
  ['--env-shot3-overlay-scale', 'SHOT3_OVERLAY_SCALE', ''],

  ['--env-shot4-panel-left', 'SHOT4_PANEL_LEFT_PCT', '%'],
  ['--env-shot4-panel-top', 'SHOT4_PANEL_TOP_PCT', '%'],
  ['--env-shot4-panel-width', 'SHOT4_PANEL_WIDTH_VH', 'dvh'],
  ['--env-shot4-char-height', 'SHOT4_CHAR_HEIGHT_PCT', '%'],
  ['--env-shot4-char-bottom', 'SHOT4_CHAR_BOTTOM_PCT', '%'],
  ['--env-shot4-char-scale', 'SHOT4_CHAR_SCALE', ''],
  ['--env-shot4-ember-top', 'SHOT4_EMBER_TOP_PCT', '%'],
  ['--env-shot4-ember-height', 'SHOT4_EMBER_HEIGHT_PCT', '%'],

  ['--env-shot5-char-left', 'SHOT5_CHAR_LEFT_PCT', '%'],
  ['--env-shot5-char-bottom', 'SHOT5_CHAR_BOTTOM_DVH', 'dvh'],
  ['--env-shot5-char-height', 'SHOT5_CHAR_HEIGHT_DVH', 'dvh'],
  ['--env-shot5-char-scale', 'SHOT5_CHAR_SCALE', ''],
  ['--env-shot5-overlay-left', 'SHOT5_OVERLAY_LEFT_PCT', '%'],
  ['--env-shot5-overlay-bottom', 'SHOT5_OVERLAY_BOTTOM_DVH', 'dvh'],
  ['--env-shot5-overlay-width', 'SHOT5_OVERLAY_WIDTH_PCT', '%'],
  ['--env-shot5-overlay-height', 'SHOT5_OVERLAY_HEIGHT_DVH', 'dvh'],
  ['--env-shot5-overlay-scale', 'SHOT5_OVERLAY_SCALE', ''],
  ['--env-shot5-trunk-top', 'SHOT5_TRUNK_TOP_DVH', 'dvh'],
  ['--env-shot5-trunk-height', 'SHOT5_TRUNK_HEIGHT_DVH', 'dvh'],

  ['--env-shot6-char-right', 'SHOT6_CHAR_RIGHT_PCT', '%'],
  ['--env-shot6-char-top', 'SHOT6_CHAR_TOP_DVH', 'dvh'],
  ['--env-shot6-char-height', 'SHOT6_CHAR_HEIGHT_DVH', 'dvh'],
  ['--env-shot6-mobile-left', 'SHOT6_MOBILE_LEFT_PCT', '%'],
  ['--env-shot6-mobile-top', 'SHOT6_MOBILE_TOP_DVH', 'dvh'],
  ['--env-shot6-mobile-height', 'SHOT6_MOBILE_HEIGHT_DVH', 'dvh'],

  ['--env-mobile-shot1-char-height', 'MOBILE_SHOT1_CHAR_HEIGHT_DVH', 'dvh'],
  ['--env-mobile-shot2-panel-width', 'MOBILE_SHOT2_PANEL_WIDTH_VW', 'vw'],
  ['--env-mobile-shot3-char-height', 'MOBILE_SHOT3_CHAR_HEIGHT_DVH', 'dvh'],
  ['--env-mobile-shot3-overlay-height', 'MOBILE_SHOT3_OVERLAY_HEIGHT_DVH', 'dvh'],
  ['--env-mobile-shot4-panel-width', 'MOBILE_SHOT4_PANEL_WIDTH_VW', 'vw'],
  ['--env-mobile-shot5-char-height', 'MOBILE_SHOT5_CHAR_HEIGHT_DVH', 'dvh'],
  ['--env-mobile-shot5-overlay-height', 'MOBILE_SHOT5_OVERLAY_HEIGHT_DVH', 'dvh'],
];

export function isGeckoEngine() {
  if (typeof navigator === 'undefined') return false;
  return /Firefox\//i.test(navigator.userAgent);
}

export function getEffectiveDpr(env = DEFAULT_ENV) {
  const nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const maxDpr = isGeckoEngine()
    ? Number(env.MAX_DPR_GECKO) || DEFAULT_ENV.MAX_DPR_GECKO
    : Number(env.MAX_DPR_CHROMIUM) || DEFAULT_ENV.MAX_DPR_CHROMIUM;
  return Math.min(nativeDpr, maxDpr);
}

export function applyEnvToCssVariables(env = DEFAULT_ENV) {
  if (typeof document === 'undefined') return;
  const rootStyle = document.documentElement.style;
  for (let i = 0; i < CSS_VAR_MAP.length; i++) {
    const [cssVar, key, unit] = CSS_VAR_MAP[i];
    const num = Number(env[key]);
    if (Number.isFinite(num)) {
      rootStyle.setProperty(cssVar, `${num}${unit}`);
    }
  }
}

export async function loadEnvConfig(url = '.env') {
  const config = { ...DEFAULT_ENV };

  // Evita requisição 404 de .env em produção (Vercel/CDN) — carrega .env apenas em dev local
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const isLocalDev = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  if (!isLocalDev) {
    return config;
  }

  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) return config;

    const raw = await response.text();
    const lines = raw.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || line.startsWith('#')) continue;

      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;

      const key = line.slice(0, eqIndex).trim();
      let valStr = line.slice(eqIndex + 1).trim();
      valStr = valStr.replace(/^["']|["']$/g, '');

      if (key in config) {
        if (typeof config[key] === 'string') {
          config[key] = valStr;
        } else {
          const parsed = Number(valStr);
          if (Number.isFinite(parsed)) {
            config[key] = parsed;
          }
        }
      }
    }
  } catch (err) {
    console.warn('[EnvConfig] Usando configuração padrão (falha ao ler .env):', err);
  }

  return config;
}
