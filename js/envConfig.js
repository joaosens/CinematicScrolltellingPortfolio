export const DEFAULT_ENV = Object.freeze({
  SCROLL_TRACK_VH: 1800,
  SHOT_ASSET_CYCLES: 3,
  KINETIC_MIN_SCALE: 1.0,
  KINETIC_MAX_SCALE: 5.5,
  KINETIC_VELOCITY_DIVISOR: 420,
  KINETIC_ATTACK_RATE: 12.0,
  KINETIC_DECAY_RATE: 3.2,
  TRANSITION_SPEED_MULTIPLIER: 3.0,
  TRANSITION_ATO1_PUSH_MS: 300,
  MAX_DPR_CHROMIUM: 2.0,
  MAX_DPR_GECKO: 1.35,
});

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

export async function loadEnvConfig(url = '.env') {
  const config = { ...DEFAULT_ENV };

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
        const parsed = Number(valStr);
        if (Number.isFinite(parsed)) {
          config[key] = parsed;
        }
      }
    }
  } catch (err) {
    console.warn('[EnvConfig] Usando configuração padrão (falha ao ler .env):', err);
  }

  return config;
}
