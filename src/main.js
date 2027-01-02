import './styles/main.css';
import { ads } from './game/ads.js';
import { GameEngine } from './game/GameEngine.js';
import { getBiomeLabel, getSkinLabel, LANG_LABELS, SUPPORTED_LANGS, t } from './game/i18n.js';
import { getSkin, PEARL_SKINS } from './game/themes.js';

const $ = (id) => document.getElementById(id);

const canvas = $('game-canvas');
const hud = $('hud');
const hudScore = $('hud-score');
const hudCombo = $('hud-combo');
const hudWave = $('hud-wave');
const hudMoves = $('hud-moves');
const hudPearlPips = $('hud-pearl-pips');
const hudLives = $('hud-lives');
const feverFill = $('fever-fill');
const onboardHint = $('onboard-hint');
const popupsLayer = $('popups-layer');
const stageIntro = $('stage-intro');
const stageBanner = $('stage-banner');
const stageBannerTitle = $('stage-banner-title');
const stageBannerStars = $('stage-banner-stars');
const stageBannerBonus = $('stage-banner-bonus');

const overlayMenu = $('overlay-menu');
const overlayPause = $('overlay-pause');
const overlayGameOver = $('overlay-gameover');
const overlaySkins = $('overlay-skins');
const overlaySettings = $('overlay-settings');

const menuBestScore = $('menu-best-score');
const menuBestWave = $('menu-best-wave');
const quickAudioState = $('quick-audio-state');

const goScore = $('go-score');
const goWave = $('go-wave');
const goCombo = $('go-combo');
const goClashes = $('go-clashes');
const goRecordBadge = $('gameover-record-badge');
const goUnlockBanner = $('go-unlock-banner');
const goUnlockName = $('go-unlock-name');
const btnWatchAdContinue = $('btn-watch-ad-continue');

const skinsGrid = $('skins-grid');

let engine = null;

function currentLang() {
  return engine?.data?.settings?.lang || 'tr';
}

function applyTranslations() {
  const lang = currentLang();
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    el.textContent = t(lang, key);
  });
  syncSettingsUI();
  renderSkinsGrid();
}

function syncSettingsUI() {
  if (!engine) return;
  const lang = currentLang();
  const s = engine.data.settings;
  const setToggle = (id, isOn, onText, offText) => {
    const btn = $(id);
    btn.textContent = isOn ? onText : offText;
    btn.classList.toggle('on', isOn);
  };
  setToggle('toggle-sfx', s.sfx, t(lang, 'on'), t(lang, 'off'));
  setToggle('toggle-haptics', s.haptics, t(lang, 'on'), t(lang, 'off'));
  setToggle('toggle-quality', s.quality === 'high', t(lang, 'qualityHigh'), t(lang, 'qualityEco'));
  $('toggle-lang').textContent = LANG_LABELS[lang] || lang.toUpperCase();
  quickAudioState.textContent = s.sfx ? t(lang, 'on') : t(lang, 'off');
}

function renderSkinsGrid() {
  if (!engine) return;
  const lang = currentLang();
  skinsGrid.innerHTML = '';

  for (const skin of PEARL_SKINS) {
    const unlocked = engine.data.unlockedSkins.includes(skin.id);
    const equipped = engine.data.selectedSkin === skin.id;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `skin-card${equipped ? ' equipped' : ''}${unlocked ? '' : ' locked'}`;
    btn.innerHTML = `
      <div class="skin-orb" style="background: ${skin.swatch}"></div>
      <div class="skin-name">${getSkinLabel(skin, lang)}</div>
      <div class="skin-meta">${
        equipped
          ? t(lang, 'equipped')
          : unlocked
            ? t(lang, 'select')
            : t(lang, 'unlockedAt', { score: skin.unlockScore.toLocaleString() })
      }</div>
    `;
    if (unlocked) {
      btn.addEventListener('click', () => {
        engine.selectSkin(skin.id);
        renderSkinsGrid();
      });
    }
    skinsGrid.appendChild(btn);
  }
}

function handleModeChange(mode) {
  overlayMenu.classList.toggle('hidden', mode !== 'MENU');
  overlayPause.classList.toggle('hidden', mode !== 'PAUSED');
  overlayGameOver.classList.toggle('hidden', mode !== 'GAME_OVER');
  hud.classList.toggle('hidden', mode === 'MENU');

  if (mode === 'MENU') {
    menuBestScore.textContent = engine.data.highScore.toLocaleString();
    menuBestWave.textContent = String(engine.data.bestWave);
    onboardHint.classList.add('hidden');
  }
}

function handleHudUpdate(state) {
  hudScore.textContent = state.score.toLocaleString();
  hudWave.textContent = String(state.stage);
  hudMoves.textContent = `${state.movesUsed}/${state.parMoves}`;
  hudMoves.classList.toggle('hud-moves-over', state.movesUsed > state.parMoves);
  menuBestScore.textContent = state.highScore.toLocaleString();
  menuBestWave.textContent = String(state.bestWave);

  if (state.combo >= 3) {
    hudCombo.classList.remove('hidden');
    hudCombo.textContent = `x${state.comboMult}`;
  } else {
    hudCombo.classList.add('hidden');
  }

  if (hudPearlPips.children.length !== state.pearlsTotal) {
    hudPearlPips.innerHTML = '';
    for (let i = 0; i < state.pearlsTotal; i++) {
      const pip = document.createElement('span');
      pip.className = 'pearl-pip';
      hudPearlPips.appendChild(pip);
    }
  }
  Array.from(hudPearlPips.children).forEach((pip, i) => {
    pip.classList.toggle('lit', i < state.pearlsRescued);
  });

  if (hudLives.children.length !== 3) {
    hudLives.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const pip = document.createElement('span');
      pip.className = 'life-pip';
      hudLives.appendChild(pip);
    }
  }
  Array.from(hudLives.children).forEach((pip, i) => {
    pip.classList.toggle('lost', i >= state.lives);
  });

  feverFill.style.width = `${state.feverActive ? 100 : state.feverMeter}%`;
  feverFill.classList.toggle('active', state.feverActive);

  if (state.hintKey) {
    onboardHint.textContent = t(currentLang(), state.hintKey);
    onboardHint.classList.remove('hidden');
  } else {
    onboardHint.classList.add('hidden');
  }
}

function handleBiomeChange(biome) {
  if (!biome) return;
  const root = document.documentElement.style;
  root.setProperty('--bg-top', biome.cssBgTop);
  root.setProperty('--bg-bottom', biome.cssBgBottom);
  root.setProperty('--stage-glow', biome.cssGlow);
}

let introTimer = null;
function handleStageIntro({ stage, nameKey, biome }) {
  const lang = currentLang();
  const title = `${t(lang, 'waveLabel')} ${stage} · ${t(lang, nameKey)}`;
  const biomeLabel = getBiomeLabel(biome, lang);
  stageIntro.innerHTML = biomeLabel
    ? `<span>${title}</span><span class="stage-intro-biome">${biomeLabel}</span>`
    : title;
  stageIntro.classList.remove('hidden');
  stageIntro.style.animation = 'none';
  void stageIntro.offsetWidth;
  stageIntro.style.animation = '';
  if (introTimer) clearTimeout(introTimer);
  introTimer = setTimeout(() => stageIntro.classList.add('hidden'), 1800);
}

let bannerTimer = null;
function handleStageClear({ stage, stars, bonus }) {
  stageBannerTitle.textContent = t(currentLang(), 'stageClearBanner', { n: stage });
  stageBannerStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  stageBannerBonus.textContent = `+${bonus.toLocaleString()}`;
  stageBanner.classList.remove('hidden');
  if (bannerTimer) clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => stageBanner.classList.add('hidden'), 1300);
}

function handlePopup({ x, y, text, color, isBig }) {
  const el = document.createElement('div');
  el.className = `score-popup${isBig ? ' big' : ''}`;
  el.textContent = text;
  el.style.color = color || '#ffffff';
  el.style.left = `${Math.max(44, Math.min(popupsLayer.clientWidth - 44, x))}px`;
  el.style.top = `${Math.max(66, Math.min(popupsLayer.clientHeight - 44, y))}px`;
  popupsLayer.appendChild(el);
  setTimeout(() => el.remove(), 920);
}

function handleGameOver({ score, wave, maxCombo, mineClashes, isNewRecord, newlyUnlocked }) {
  goScore.textContent = score.toLocaleString();
  goWave.textContent = String(wave);
  goCombo.textContent = String(maxCombo);
  goClashes.textContent = String(mineClashes);
  goRecordBadge.classList.toggle('hidden', !isNewRecord);

  if (newlyUnlocked && newlyUnlocked.length > 0) {
    const skin = getSkin(newlyUnlocked[0]);
    goUnlockName.textContent = getSkinLabel(skin, currentLang());
    goUnlockBanner.classList.remove('hidden');
  } else {
    goUnlockBanner.classList.add('hidden');
  }
  btnWatchAdContinue.classList.toggle('hidden', !ads.isRewardedReady());
  btnWatchAdContinue.disabled = false;
  renderSkinsGrid();
}

engine = new GameEngine(canvas, {
  onModeChange: handleModeChange,
  onHudUpdate: handleHudUpdate,
  onPopup: handlePopup,
  onBiomeChange: handleBiomeChange,
  onStageIntro: handleStageIntro,
  onStageClear: handleStageClear,
  onGameOver: handleGameOver
});

applyTranslations();
engine.start();
handleModeChange('MENU');
ads.init().catch(() => {});

$('btn-play').addEventListener('click', () => engine.startGame());
$('btn-pause').addEventListener('click', () => engine.pause());
$('btn-retry-hud').addEventListener('click', () => engine.retryStage());
$('btn-retry-pause').addEventListener('click', () => engine.retryStage());
$('btn-resume').addEventListener('click', () => engine.resume());
$('btn-restart').addEventListener('click', () => engine.startGame());
$('btn-menu').addEventListener('click', () => engine.goToMenu());
$('btn-play-again').addEventListener('click', () => engine.retryStage());
btnWatchAdContinue.addEventListener('click', async () => {
  if (btnWatchAdContinue.disabled) return;
  btnWatchAdContinue.disabled = true;
  const rewarded = await ads.showRewardedContinue(engine.audio);
  if (rewarded) {
    engine.reviveStage();
  } else {
    btnWatchAdContinue.classList.toggle('hidden', !ads.isRewardedReady());
    btnWatchAdContinue.disabled = false;
  }
});
$('btn-restart-from-one').addEventListener('click', () => engine.startGame());
$('btn-go-menu').addEventListener('click', () => engine.goToMenu());

$('btn-quick-audio').addEventListener('click', () => {
  const next = !engine.data.settings.sfx;
  engine.updateSettings({ sfx: next, ambient: next });
  syncSettingsUI();
});

$('btn-skins').addEventListener('click', () => {
  renderSkinsGrid();
  overlaySkins.classList.remove('hidden');
});
$('btn-close-skins').addEventListener('click', () => overlaySkins.classList.add('hidden'));

$('btn-settings').addEventListener('click', () => {
  syncSettingsUI();
  overlaySettings.classList.remove('hidden');
});
$('btn-close-settings').addEventListener('click', () => overlaySettings.classList.add('hidden'));

$('toggle-sfx').addEventListener('click', () => {
  engine.updateSettings({ sfx: !engine.data.settings.sfx });
  syncSettingsUI();
});
$('toggle-haptics').addEventListener('click', () => {
  engine.updateSettings({ haptics: !engine.data.settings.haptics });
  syncSettingsUI();
});
$('toggle-quality').addEventListener('click', () => {
  engine.updateSettings({ quality: engine.data.settings.quality === 'high' ? 'eco' : 'high' });
  syncSettingsUI();
});
$('toggle-lang').addEventListener('click', () => {
  const idx = SUPPORTED_LANGS.indexOf(currentLang());
  const next = SUPPORTED_LANGS[(idx + 1) % SUPPORTED_LANGS.length];
  engine.updateSettings({ lang: next });
  applyTranslations();
});
