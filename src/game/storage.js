import { detectDeviceLang, SUPPORTED_LANGS } from './i18n.js';
import { PEARL_SKINS } from './themes.js';

const STORAGE_KEY = 'ondra_wave_v1';

function createDefaults() {
  return {
    highScore: 0,
    bestWave: 1,
    gamesPlayed: 0,
    selectedSkin: 'ivory',
    unlockedSkins: ['ivory'],
    settings: {
      sfx: true,
      ambient: false,
      haptics: true,
      quality: 'high',
      lang: detectDeviceLang()
    }
  };
}

export function loadData() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaults();
    const parsed = JSON.parse(raw);
    const savedLang = parsed?.settings?.lang;
    const validLang = SUPPORTED_LANGS.includes(savedLang) ? savedLang : detectDeviceLang();
    const merged = {
      highScore: Number.isFinite(parsed?.highScore) ? Math.max(0, Math.floor(parsed.highScore)) : 0,
      bestWave: Number.isFinite(parsed?.bestWave) ? Math.max(1, Math.floor(parsed.bestWave)) : 1,
      gamesPlayed: Number.isFinite(parsed?.gamesPlayed) ? Math.max(0, Math.floor(parsed.gamesPlayed)) : 0,
      selectedSkin: typeof parsed?.selectedSkin === 'string' ? parsed.selectedSkin : 'ivory',
      unlockedSkins: Array.isArray(parsed?.unlockedSkins)
        ? [...new Set(['ivory', ...parsed.unlockedSkins.filter((id) => typeof id === 'string')])]
        : ['ivory'],
      settings: {
        sfx: typeof parsed?.settings?.sfx === 'boolean' ? parsed.settings.sfx : true,
        ambient: false,
        haptics: typeof parsed?.settings?.haptics === 'boolean' ? parsed.settings.haptics : true,
        quality: parsed?.settings?.quality === 'eco' ? 'eco' : 'high',
        lang: validLang
      }
    };
    if (!merged.unlockedSkins.includes(merged.selectedSkin)) {
      merged.selectedSkin = 'ivory';
    }
    return merged;
  } catch {
    return createDefaults();
  }
}

export function saveData(data) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Gracefully ignore storage errors
  }
}

export function checkSkinUnlocks(data, score) {
  const newlyUnlocked = [];
  const best = Math.max(data.highScore, score);
  for (const skin of PEARL_SKINS) {
    if (best >= skin.unlockScore && !data.unlockedSkins.includes(skin.id)) {
      data.unlockedSkins.push(skin.id);
      newlyUnlocked.push(skin.id);
    }
  }
  return newlyUnlocked;
}
