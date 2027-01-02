import { ads } from './ads.js';
import { AudioEngine } from './audio.js';
import { haptics } from './haptics.js';
import { t } from './i18n.js';
import { OndraRenderer } from './renderer.js';
import { buildStage } from './stages.js';
import { checkSkinUnlocks, loadData, saveData } from './storage.js';
import { getBiome, getSkin } from './themes.js';
import { WATER_HEIGHT, WATER_WIDTH, WaterSim } from './waterSim.js';

const FIXED_DT = 1 / 60;
const BOUND_X = WATER_WIDTH * 0.5 - 0.52;
const BOUND_Z = WATER_HEIGHT * 0.5 - 0.52;
const PEARL_RADIUS = 0.42;
const MINE_RADIUS = 0.44;
const MAX_PEARL_SPEED = 10.5;
const MAX_MINE_SPEED = 8.0;
const TRAIL_POINTS = 18;

export class GameEngine {
  constructor(canvas, ui = {}) {
    this.canvas = canvas;
    this.ui = ui;

    this.data = loadData();
    this.audio = new AudioEngine();
    this.audio.setSettings({
      sfx: this.data.settings.sfx,
      ambient: this.data.settings.ambient
    });
    haptics.setEnabled(this.data.settings.haptics);

    this.sim = new WaterSim();
    this.renderer = new OndraRenderer(canvas);
    this.renderer.setQuality(this.data.settings.quality);
    this.renderer.setSkin(getSkin(this.data.selectedSkin));

    this.mode = 'MENU';
    this.score = 0;
    this.stageStartScore = 0;
    this.stageNumber = 1;
    this.stageConfig = buildStage(1);
    this.movesUsed = 0;
    this.pearlsTotal = 2;
    this.pearlsRescued = 0;
    this.starsCollected = 0;
    this.starsTotal = 0;
    this.lives = 3;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.mineClashes = 0;
    this.feverMeter = 0;
    this.feverTimer = 0;
    this.stageClearTimer = 0;
    this.nextEntityId = 1;

    this.sanctuary = { x: 0, z: -5.2, baseX: 0, radius: 1.18, roamSpeed: 0 };
    this.pearls = [];
    this.mines = [];
    this.islands = [];
    this.buoys = [];
    this.stars = [];
    this.waveRings = [];

    this.pointers = new Map();
    this.rafId = null;
    this.lastTime = 0;
    this.accumulator = 0;
    this.lastHudEmit = 0;
    this.menuRippleTimer = 0;
  }

  start() {
    this._bindEvents();
    this._seedMenuShowcase();
    this._emitHud(true);
    this._startLoop();
  }

  _bindEvents() {
    this._onResize = () => {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      this.renderer.resize(parent.clientWidth, parent.clientHeight);
    };
    window.addEventListener('resize', this._onResize);
    this._onResize();

    this._onPointerDown = (e) => {
      this.audio.unlock();
      if (this.mode === 'PAUSED' || this.mode === 'GAME_OVER') return;
      const pt = this.renderer.screenToWater(e.clientX, e.clientY);
      if (!pt) return;

      const now = performance.now();
      this.pointers.set(e.pointerId, {
        x: pt.x,
        z: pt.z,
        lastDropX: pt.x,
        lastDropZ: pt.z,
        lastDropTime: now,
        startTime: now,
        moved: false,
        countedMove: false,
        strokeDist: 0
      });

      if (this.mode === 'MENU') {
        this.sim.dropWave(pt.x, pt.z, 0.78, 0.72);
        this.renderer.spawnSplash(pt.x, 0.1, pt.z, 0xe8fdff, 7, 0.72);
        this.audio.playDrop((pt.z + 8) / 16);
      } else {
        // Initial subtle ripple contact; holding deepens a real 3D liquid dimple via depressWater!
        this.sim.dropWave(pt.x, pt.z, 0.7, 0.35);
      }
    };

    this._onPointerMove = (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const pt = this.renderer.screenToWater(e.clientX, e.clientY);
      if (!pt) return;

      const dx = pt.x - p.lastDropX;
      const dz = pt.z - p.lastDropZ;
      const dist = Math.hypot(dx, dz);
      const now = performance.now();

      p.x = pt.x;
      p.z = pt.z;

      if (dist > 0.24) {
        const dirX = dx / dist;
        const dirZ = dz / dist;

        if (!p.moved && this.mode === 'PLAYING' && !p.countedMove) {
          this.movesUsed += 1;
          p.countedMove = true;
          this._emitHud(true);
        }
        p.moved = true;

        // Every 4.2 world units of continuous dragging costs +1 move so long holds can't cheese 3 stars
        if (this.mode === 'PLAYING') {
          p.strokeDist += dist;
          while (p.strokeDist >= 4.2) {
            p.strokeDist -= 4.2;
            this.movesUsed += 1;
            this._emitHud(true);
          }
        }

        // Carve realistic 3D V-wake & inject smooth directional water current
        const steps = Math.min(5, Math.max(1, Math.floor(dist / 0.28)));
        for (let s = 1; s <= steps; s++) {
          const frac = s / steps;
          const sx = p.lastDropX + dx * frac;
          const sz = p.lastDropZ + dz * frac;
          this.sim.dropWave(sx, sz, 0.56, 0.34);
          this.sim.addFlow(sx, sz, dirX * 5.6, dirZ * 5.6, 1.45);
          this.renderer.spawnStreamParticle(sx, sz, dirX * 4.2, dirZ * 4.2, 0xf2ffff);
        }

        if (now - p.lastDropTime >= 52) {
          this.audio.playSwipeTick();
        }
        p.lastDropX = pt.x;
        p.lastDropZ = pt.z;
        p.lastDropTime = now;
      }
    };

    this._onPointerUp = (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      this.pointers.delete(e.pointerId);
      if (this.mode !== 'PLAYING' || this.stageClearTimer > 0) return;

      if (!p.moved) {
        const heldSec = (performance.now() - p.startTime) / 1000;

        if (heldSec >= 0.22) {
          // Charged Golden Surge Wave snapping up from depressed liquid dimple!
          const ratio = Math.max(0.2, Math.min(1.0, (heldSec - 0.15) / 0.75));
          // Heavy Surge charge costs 2 moves (tactical risk-reward vs quick 1-move tap)
          this.movesUsed += ratio >= 0.65 ? 2 : 1;
          const maxR = 4.2 + ratio * 1.8;
          const power = 6.4 + ratio * 3.6;
          this._spawnWaveRing(p.x, p.z, maxR, 7.4, power, true);
          this.sim.dropWave(p.x, p.z, 1.15, 1.05 * (0.75 + ratio * 0.35));
          this.renderer.spawnSplash(p.x, 0.14, p.z, 0xffe9a6, 16, 1.1);
          this.renderer.addShake(0.18);
          this.audio.playSurge(0.75 + ratio * 0.4);
          haptics.medium();
          this._popup(p.x, p.z, t(this.data.settings.lang, 'popupSurge'), '#ffe27a', false);
        } else {
          // Crisp pebble-drop wave synced with expanding physical wavefront
          this.movesUsed += 1;
          this._spawnWaveRing(p.x, p.z, 5.0, 6.6, 5.8, false);
          this.sim.dropWave(p.x, p.z, 0.78, 0.78);
          this.renderer.spawnSplash(p.x, 0.1, p.z, 0xe8fdff, 7, 0.75);
          this.audio.playDrop((p.z + 8) / 16);
          haptics.light();
        }
        this._emitHud(true);
      }
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);

    this._onKeyDown = (e) => {
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (this.mode === 'PLAYING') this.pause();
        else if (this.mode === 'PAUSED') this.resume();
      } else if (e.code === 'KeyR' && this.mode === 'PLAYING') {
        this.retryStage();
      }
    };
    window.addEventListener('keydown', this._onKeyDown);

    this._onVisibility = () => {
      if (document.hidden && this.mode === 'PLAYING') this.pause();
      else if (document.hidden) this.audio.setPaused(true);
      else if (this.mode !== 'PAUSED') this.audio.setPaused(false);
    };
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  _spawnWaveRing(x, z, maxR, speed, power, isSurge) {
    this.waveRings.push({
      x,
      z,
      r: 0.22,
      maxR,
      speed,
      power,
      isSurge,
      hitIds: new Set()
    });
    // Subtle splash halo on origin (real 3D optical wave crest does the heavy visual lifting!)
    this.renderer.spawnRing(x, 0, z, isSurge ? 0xffe082 : 0xd8fcff, isSurge ? 3.2 : 2.1);
  }

  _seedMenuShowcase() {
    this.sim.reset();
    this.sim.setObstacles([]);
    const homeBiome = getBiome(0);
    this.renderer.setBiome(homeBiome);
    this.ui.onBiomeChange?.(homeBiome);
    this.renderer.setStageObstacles([], []);
    this.islands = [];
    this.buoys = [];
    this.waveRings = [];
    this.pearls = [
      { id: this.nextEntityId++, x: -1.65, y: 0.34, z: 1.75, startX: -1.65, startZ: 1.75, vx: 0.2, vy: 0, vz: -0.15, active: true, boostTimer: 0, lastHitTime: -10, grace: 0, trail: [] },
      { id: this.nextEntityId++, x: 1.75, y: 0.34, z: -2.1, startX: 1.75, startZ: -2.1, vx: -0.15, vy: 0, vz: 0.2, active: true, boostTimer: 0, lastHitTime: -10, grace: 0, trail: [] }
    ];
    this.mines = [];
    this.stars = [];
    this.sim.dropWave(-1.2, 0.8, 0.78, 0.62);
    this.sim.dropWave(1.3, -1.6, 0.72, 0.52);
    this.renderer.spawnSplash(-1.2, 0.08, 0.8, 0xf2ffff, 5, 0.58);
    this.renderer.spawnRing(-1.2, 0, 0.8, 0xf2ffff, 2.0);
    this.menuRippleTimer = 0.85;
  }

  _loadStage(stageNumber, isRetry = false) {
    this.stageNumber = stageNumber;
    const cfg = buildStage(stageNumber);
    this.stageConfig = cfg;
    this.movesUsed = 0;
    this.stageClearTimer = 0;
    this.waveRings = [];
    this.pointers.clear();

    if (isRetry) {
      // Restore score back to stage entry so retrying never farms duplicate points
      this.score = this.stageStartScore;
      this.combo = 0;
      this.comboTimer = 0;
    } else {
      this.stageStartScore = this.score;
    }

    this.sim.reset();
    this.sim.setObstacles(cfg.islands);

    const biome = getBiome(stageNumber - 1);
    this.renderer.setBiome(biome);
    this.ui.onBiomeChange?.(biome);

    this.sanctuary = {
      x: cfg.sanctuary.x,
      z: cfg.sanctuary.z,
      baseX: cfg.sanctuary.x,
      radius: cfg.sanctuary.radius,
      roamSpeed: cfg.sanctuary.roamSpeed || 0
    };

    this.islands = cfg.islands.map((isl) => ({ ...isl }));
    this.buoys = cfg.buoys.map((b) => ({ ...b, hitTimer: 0 }));
    this.renderer.setStageObstacles(this.islands, this.buoys);

    this.pearls = cfg.pearls.map((p) => ({
      id: this.nextEntityId++,
      x: p.x,
      y: 0.38,
      z: p.z,
      startX: p.x,
      startZ: p.z,
      vx: 0,
      vy: 0,
      vz: 0,
      active: true,
      boostTimer: 0,
      lastHitTime: -10,
      grace: 1.0,
      trail: []
    }));
    this.pearlsTotal = this.pearls.length;
    this.pearlsRescued = 0;

    this.mines = cfg.mines.map((m) => ({
      id: this.nextEntityId++,
      x: m.x,
      y: 0.34,
      z: m.z,
      anchorX: m.x,
      anchorZ: m.z,
      vx: 0,
      vy: 0,
      vz: 0,
      active: true,
      patrol: m.patrol || null,
      pushed: false
    }));

    this.stars = cfg.stars.map((st) => ({
      x: st.x,
      z: st.z,
      active: true,
      life: 999
    }));
    this.starsTotal = this.stars.length;
    this.starsCollected = 0;

    // Gentle inviting opening ripple around the Sanctuary Harbour
    this.sim.dropWave(this.sanctuary.x, this.sanctuary.z, 0.95, 0.62);

    this.ui.onStageIntro?.({
      stage: stageNumber,
      nameKey: cfg.nameKey,
      biome
    });
    this._emitHud(true);
  }

  retryStage() {
    if (this.mode !== 'PLAYING' && this.mode !== 'PAUSED' && this.mode !== 'GAME_OVER') return;
    this.audio.unlock();
    this.audio.setPaused(false);
    if (this.mode === 'GAME_OVER') {
      this.lives = 3;
      this.feverMeter = 0;
      this.feverTimer = 0;
      this.combo = 0;
      this.comboTimer = 0;
      ads.maybeShowInterstitial(this.audio).catch(() => {});
    }
    this.mode = 'PLAYING';
    this._loadStage(this.stageNumber, true);
    this.ui.onModeChange?.('PLAYING');
  }

  reviveStage() {
    if (this.mode !== 'GAME_OVER') return;
    this.audio.unlock();
    this.audio.setPaused(false);
    this.lives = 3;
    for (const p of this.pearls) {
      if (!p.active) {
        p.active = true;
        p.x = p.startX;
        p.z = p.startZ;
        p.vx = 0;
        p.vz = 0;
        p.trail = [];
      }
      p.grace = 2.4;
    }
    this.pearlsRescued = this.pearls.filter((p) => !p.active).length;
    this.mode = 'PLAYING';
    this.ui.onModeChange?.('PLAYING');
    this._emitHud(true);
  }

  startGame() {
    this.audio.unlock();
    this.audio.setPaused(false);
    this.mode = 'PLAYING';
    this.score = 0;
    this.stageStartScore = 0;
    this.lives = 3;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.mineClashes = 0;
    this.feverMeter = 0;
    this.feverTimer = 0;

    this._loadStage(1, false);

    this.data.gamesPlayed += 1;
    saveData(this.data);
    this.ui.onModeChange?.('PLAYING');
    this._emitHud(true);
  }

  pause() {
    if (this.mode !== 'PLAYING') return;
    this.mode = 'PAUSED';
    this.pointers.clear();
    this.audio.setPaused(true);
    this.ui.onModeChange?.('PAUSED');
  }

  resume() {
    if (this.mode !== 'PAUSED') return;
    this.mode = 'PLAYING';
    this.lastTime = performance.now();
    this.audio.setPaused(false);
    this.ui.onModeChange?.('PLAYING');
  }

  goToMenu() {
    this.mode = 'MENU';
    this.pointers.clear();
    this.stageClearTimer = 0;
    this._seedMenuShowcase();
    this.audio.setPaused(false);
    this.ui.onModeChange?.('MENU');
    this._emitHud(true);
  }

  updateSettings(partial) {
    this.data.settings = { ...this.data.settings, ...partial };
    saveData(this.data);
    this.audio.setSettings({
      sfx: this.data.settings.sfx,
      ambient: this.data.settings.ambient
    });
    haptics.setEnabled(this.data.settings.haptics);
    if (partial.quality) this.renderer.setQuality(this.data.settings.quality);
    this._emitHud(true);
  }

  selectSkin(skinId) {
    if (!this.data.unlockedSkins.includes(skinId)) return false;
    this.data.selectedSkin = skinId;
    saveData(this.data);
    this.renderer.setSkin(getSkin(skinId));
    return true;
  }

  _addScore(base, x, z, color = '#fff', customText = null) {
    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.comboTimer = 5.5;

    const mult = Math.min(8, 1 + Math.floor(this.combo / 3));
    const feverMult = this.feverTimer > 0 ? 2 : 1;
    const pts = Math.round(base * mult * feverMult);
    this.score += pts;

    if (this.feverTimer <= 0) {
      this.feverMeter = Math.min(100, this.feverMeter + Math.min(26, base / 14));
      if (this.feverMeter >= 100) {
        this.feverMeter = 0;
        this.feverTimer = 8.5;
        this.audio.playFever();
        haptics.success();
        this.renderer.addShake(0.24);
        this.sim.dropWave(0, 0, 1.35, 0.92);
        this._popup(0, 0, t(this.data.settings.lang, 'popupFever'), '#ffdf6b', true);
      }
    }

    this._popup(x, z, customText || `+${pts}`, color, Boolean(customText));
  }

  _popup(x, z, text, color, isBig) {
    const w = this.canvas.clientWidth || 390;
    const h = this.canvas.clientHeight || 844;
    const pos = this.renderer.projectToScreen(x, 0.82, z, w, h);
    this.ui.onPopup?.({ x: pos.x, y: pos.y, text, color, isBig });
  }

  _collideIslands(obj, radius) {
    let hit = false;
    for (const isl of this.islands) {
      if (isl.type === 'circle') {
        const dx = obj.x - isl.x;
        const dz = obj.z - isl.z;
        const d = Math.hypot(dx, dz);
        const minD = isl.r + radius;
        if (d < minD && d > 1e-4) {
          const nx = dx / d;
          const nz = dz / d;
          obj.x = isl.x + nx * minD;
          obj.z = isl.z + nz * minD;
          const vn = obj.vx * nx + obj.vz * nz;
          if (vn < 0) {
            obj.vx -= 1.76 * vn * nx;
            obj.vz -= 1.76 * vn * nz;
            hit = true;
          }
        }
      } else {
        const r = isl.r || 0;
        const ex = Math.max(0, isl.hx - r);
        const ez = Math.max(0, isl.hz - r);
        const cx = Math.max(isl.x - ex, Math.min(isl.x + ex, obj.x));
        const cz = Math.max(isl.z - ez, Math.min(isl.z + ez, obj.z));
        const dx = obj.x - cx;
        const dz = obj.z - cz;
        const d = Math.hypot(dx, dz);
        const minD = r + radius;
        if (d < minD) {
          const nx = d > 1e-4 ? dx / d : 0;
          const nz = d > 1e-4 ? dz / d : 1;
          obj.x = cx + nx * minD;
          obj.z = cz + nz * minD;
          const vn = obj.vx * nx + obj.vz * nz;
          if (vn < 0) {
            obj.vx -= 1.76 * vn * nx;
            obj.vz -= 1.76 * vn * nz;
            hit = true;
          }
        }
      }
    }
    return hit;
  }

  _updateFloating(obj, dt, currentForce, dragRate, maxSpeed, radius, isPearl) {
    const w = this.sim.sample(obj.x, obj.z);

    // Drawn directional stream guides pearls cleanly along curves
    obj.vx += w.flowX * currentForce * dt;
    obj.vz += w.flowZ * currentForce * dt;

    // Gentle slope response for lively authentic wave bob & roll
    obj.vx += -w.gradX * 3.6 * dt;
    obj.vz += -w.gradZ * 3.6 * dt;

    const drag = Math.exp(-dragRate * dt);
    obj.vx *= drag;
    obj.vz *= drag;

    const spd = Math.hypot(obj.vx, obj.vz);
    if (spd > maxSpeed) {
      const s = maxSpeed / spd;
      obj.vx *= s;
      obj.vz *= s;
    }

    obj.x += obj.vx * dt;
    obj.z += obj.vz * dt;

    let bounced = false;
    if (obj.x < -BOUND_X) { obj.x = -BOUND_X; obj.vx = Math.abs(obj.vx) * 0.72; bounced = true; }
    if (obj.x > BOUND_X) { obj.x = BOUND_X; obj.vx = -Math.abs(obj.vx) * 0.72; bounced = true; }
    if (obj.z < -BOUND_Z) { obj.z = -BOUND_Z; obj.vz = Math.abs(obj.vz) * 0.72; bounced = true; }
    if (obj.z > BOUND_Z) { obj.z = BOUND_Z; obj.vz = -Math.abs(obj.vz) * 0.72; bounced = true; }

    const hitIsland = this._collideIslands(obj, radius);
    if ((bounced || hitIsland) && spd > 2.0) {
      this.sim.addWake(obj.x, obj.z, 0.045);
      this.renderer.spawnSplash(obj.x, 0.14, obj.z, 0xe8fdff, 5, 0.56);
    }

    // Smooth vertical spring-damper buoyancy over tall realistic crests
    const yTarget = w.height + (isPearl ? 0.34 : 0.30);
    const ay = (yTarget - obj.y) * 92 - obj.vy * 8.4;
    obj.vy += ay * dt;
    obj.y += obj.vy * dt;
    if (obj.y < w.height + 0.15) {
      obj.y = w.height + 0.15;
      if (obj.vy < 0) obj.vy = -obj.vy * 0.2;
    }

    // Delicate authentic V-wake behind gliding pearls/mines
    if (spd > 1.7) {
      this.sim.addWake(obj.x, obj.z, Math.min(0.048, spd * 0.008));
    }

    if (isPearl && obj.trail) {
      obj.trail.unshift({ x: obj.x, y: obj.y, z: obj.z });
      if (obj.trail.length > TRAIL_POINTS) obj.trail.pop();
    }

    return w;
  }

  _stepWaveRings(dt) {
    const lang = this.data.settings.lang;
    const nowSec = this.sim.time;

    for (let i = this.waveRings.length - 1; i >= 0; i--) {
      const ring = this.waveRings[i];
      ring.r += ring.speed * dt;
      if (ring.r > ring.maxR) {
        this.waveRings.splice(i, 1);
        continue;
      }

      const falloff = 1 - 0.55 * (ring.r / ring.maxR);

      const applyList = (list, isPearl) => {
        for (const obj of list) {
          if (!obj.active || ring.hitIds.has(obj.id)) continue;
          const dx = obj.x - ring.x;
          const dz = obj.z - ring.z;
          const d = Math.hypot(dx, dz);
          if (Math.abs(d - ring.r) < 0.65 && d > 0.05) {
            ring.hitIds.add(obj.id);
            const nx = dx / d;
            const nz = dz / d;
            const imp = ring.power * falloff * (isPearl ? 1.0 : 0.92);
            obj.vx += nx * imp;
            obj.vz += nz * imp;
            obj.vy += 1.9;

            if (!isPearl) obj.pushed = true;

            if (isPearl) {
              if (nowSec - obj.lastHitTime < 0.95) {
                obj.boostTimer = 2.0;
                obj.vx *= 1.24;
                obj.vz *= 1.24;
                this.audio.playResonance();
                this.renderer.spawnSplash(obj.x, obj.y, obj.z, 0xffe27a, 10, 0.95);
                this._popup(obj.x, obj.z - 0.65, t(lang, 'popupResonance'), '#ffe27a', false);
              }
              obj.lastHitTime = nowSec;
            }
          }
        }
      };

      applyList(this.pearls, true);
      applyList(this.mines, false);
    }
  }

  _update(dt) {
    // Live hold-to-depress liquid dimple under stationary finger
    if (this.mode === 'PLAYING' && this.stageClearTimer <= 0) {
      const now = performance.now();
      for (const p of this.pointers.values()) {
        if (!p.moved) {
          const elapsed = (now - p.startTime) / 1000;
          if (elapsed > 0.06) {
            const ratio = Math.min(1, (elapsed - 0.06) / 0.78);
            this.sim.depressWater(p.x, p.z, 0.9 + ratio * 0.45, 0.25 + ratio * 0.42);
          }
        }
      }
    }

    this.sim.step(dt);

    if (this.mode === 'MENU') {
      this.menuRippleTimer -= dt;
      if (this.menuRippleTimer <= 0) {
        this.menuRippleTimer = 1.25 + Math.random() * 0.65;
        const rx = (Math.random() - 0.5) * 6.2;
        const rz = (Math.random() - 0.5) * 10.6;
        this.sim.dropWave(rx, rz, 0.72, 0.56);
        this.renderer.spawnSplash(rx, 0.08, rz, 0xf2ffff, 4, 0.55);
        this.renderer.spawnRing(rx, 0, rz, 0xf2ffff, 1.8);
      }
      for (const p of this.pearls) {
        this._updateFloating(p, dt, 10.0, 1.25, 6.5, PEARL_RADIUS, true);
      }
      return;
    }

    if (this.mode !== 'PLAYING') return;

    if (this.stageClearTimer > 0) {
      this.stageClearTimer -= dt;
      if (this.stageClearTimer <= 0) {
        const nextStage = this.stageNumber + 1;
        if (this.stageNumber % 2 === 0) {
          ads.maybeShowInterstitial(this.audio).catch(() => {});
        }
        this._loadStage(nextStage, false);
      }
      return;
    }

    const lang = this.data.settings.lang;
    const feverActive = this.feverTimer > 0;

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - dt);

    if (this.sanctuary.roamSpeed > 0) {
      this.sanctuary.x = this.sanctuary.baseX + Math.sin(this.sim.time * this.sanctuary.roamSpeed) * 2.45;
    }

    for (const b of this.buoys) {
      if (b.hitTimer > 0) b.hitTimer = Math.max(0, b.hitTimer - dt);
    }

    this._stepWaveRings(dt);

    for (const p of this.pearls) {
      if (!p.active) continue;
      if (p.grace > 0) p.grace -= dt;
      if (p.boostTimer > 0) p.boostTimer -= dt;

      // Generous smooth golden vortex pull near Sanctuary
      const sdx = this.sanctuary.x - p.x;
      const sdz = this.sanctuary.z - p.z;
      const sDist = Math.hypot(sdx, sdz);
      const outerR = this.sanctuary.radius * 1.75;
      if (sDist < outerR && sDist > 0.08) {
        const pull = 7.5 * (1 - sDist / outerR);
        p.vx += (sdx / sDist) * pull * dt;
        p.vz += (sdz / sDist) * pull * dt;
      }

      this._updateFloating(p, dt, 13.0, 1.18, MAX_PEARL_SPEED, PEARL_RADIUS, true);

      // Lotus Bumper Buoy bounces
      for (const b of this.buoys) {
        const dx = p.x - b.x;
        const dz = p.z - b.z;
        const d = Math.hypot(dx, dz);
        const minD = PEARL_RADIUS + b.r;
        if (d < minD && d > 1e-4) {
          const nx = dx / d;
          const nz = dz / d;
          p.x = b.x + nx * minD;
          p.z = b.z + nz * minD;
          const curSpd = Math.hypot(p.vx, p.vz);
          const outSpd = Math.max(curSpd * 1.15, 5.8);
          p.vx = nx * outSpd;
          p.vz = nz * outSpd;
          p.vy += 2.0;
          b.hitTimer = 0.28;
          this.sim.dropWave(b.x, b.z, 0.72, 0.45);
          this.audio.playCapture(this.combo + 3);
          haptics.light();
          this.renderer.spawnSplash(b.x, 0.25, b.z, 0x72ffe3, 8, 0.85);
          this._addScore(100, b.x, b.z, '#72ffe3');
        }
      }

      // 3D Golden Starfish pickups + All-Stars Bonus!
      for (const st of this.stars) {
        if (!st.active) continue;
        if (Math.hypot(p.x - st.x, p.z - st.z) < 0.94) {
          st.active = false;
          this.starsCollected += 1;
          this.audio.playStar();
          haptics.success();
          this.sim.dropWave(st.x, st.z, 0.65, 0.42);
          this.renderer.spawnSplash(st.x, p.y, st.z, 0xffe066, 14, 1.0);
          if (this.starsTotal > 1 && this.starsCollected === this.starsTotal) {
            this.score += 400;
            this._popup(st.x, st.z, t(lang, 'popupAllStars'), '#ffe066', true);
          } else {
            this._addScore(300, st.x, st.z, '#ffe066', t(lang, 'popupStar'));
          }
        }
      }

      // Sanctuary capture check
      if (Math.hypot(p.x - this.sanctuary.x, p.z - this.sanctuary.z) < this.sanctuary.radius + 0.34) {
        const isBoosted = p.boostTimer > 0;
        p.active = false;
        this.pearlsRescued += 1;

        this.audio.playCapture(this.combo);
        haptics.success();
        this.renderer.spawnSplash(this.sanctuary.x, 0.25, this.sanctuary.z, 0xffdf7a, 20, 1.15);
        this.renderer.spawnRing(this.sanctuary.x, 0, this.sanctuary.z, 0xffdf7a, 3.8);
        this.sim.dropWave(this.sanctuary.x, this.sanctuary.z, 0.95, 0.72);

        this._addScore(
          isBoosted ? 500 : 250,
          this.sanctuary.x,
          this.sanctuary.z,
          '#ffe896',
          isBoosted ? t(lang, 'popupPerfect') : null
        );
        this._emitHud(true);

        if (this.pearlsRescued >= this.pearlsTotal) {
          const par = this.stageConfig.parMoves;
          const allStars = this.starsTotal === 0 || this.starsCollected >= this.starsTotal;
          const starsEarned = this.movesUsed <= par && allStars ? 3 : this.movesUsed <= par + 3 ? 2 : 1;
          const bonus = 600 + starsEarned * 200;
          this.score += bonus;
          if (this.stageNumber > this.data.bestWave) {
            this.data.bestWave = this.stageNumber;
            saveData(this.data);
          }
          if (this.stageNumber % 3 === 0 && this.lives < 3) {
            this.lives += 1;
          }
          this.audio.playWaveClear();
          haptics.success();
          this.stageClearTimer = 1.45;
          this.ui.onStageClear?.({ stage: this.stageNumber, stars: starsEarned, bonus });
          this._emitHud(true);
        }
      }
    }

    // Elastic pearl-to-pearl collisions
    for (let i = 0; i < this.pearls.length; i++) {
      const a = this.pearls[i];
      if (!a.active) continue;
      for (let j = i + 1; j < this.pearls.length; j++) {
        const b = this.pearls[j];
        if (!b.active) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.88 && d > 1e-4) {
          const nx = dx / d;
          const nz = dz / d;
          const overlap = (0.88 - d) * 0.5;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;
          const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
          if (vn < 0) {
            const imp = -0.92 * vn;
            a.vx -= imp * nx;
            a.vz -= imp * nz;
            b.vx += imp * nx;
            b.vz += imp * nz;
            this.sim.dropWave((a.x + b.x) * 0.5, (a.z + b.z) * 0.5, 0.52, 0.25);
            this.renderer.spawnSplash((a.x + b.x) * 0.5, 0.2, (a.z + b.z) * 0.5, 0xffe49c, 6, 0.65);
          }
        }
      }
    }

    // Coral Sea-Mines
    for (const m of this.mines) {
      if (!m.active) continue;
      if (m.patrol && !m.pushed) {
        const target = Math.sin(this.sim.time * m.patrol.speed) * m.patrol.amp;
        if (m.patrol.axis === 'x') m.x = m.anchorX + target;
        else m.z = m.anchorZ + target;
      }
      this._updateFloating(m, dt, 10.5, 1.85, MAX_MINE_SPEED, MINE_RADIUS, false);
    }

    // Mine vs Mine CLASH detonation!
    for (let i = 0; i < this.mines.length; i++) {
      const a = this.mines[i];
      if (!a.active) continue;
      for (let j = i + 1; j < this.mines.length; j++) {
        const b = this.mines[j];
        if (!b.active) continue;
        if (Math.hypot(a.x - b.x, a.z - b.z) < 1.04) {
          const mx = (a.x + b.x) * 0.5;
          const mz = (a.z + b.z) * 0.5;
          a.active = false;
          b.active = false;
          this.mineClashes += 1;

          this._spawnWaveRing(mx, mz, 5.4, 8.2, 7.2, true);
          this.sim.dropWave(mx, mz, 1.35, 1.05);
          this.renderer.spawnSplash(mx, 0.25, mz, 0xff8c66, 26, 1.38);
          this.renderer.spawnRing(mx, 0, mz, 0xffb347, 4.8);
          this.renderer.addShake(0.38);
          this.audio.playMineClash();
          haptics.heavy();
          this._addScore(500, mx, mz, '#ffb366', t(lang, 'popupMineClash'));
        }
      }
    }

    // Pearl vs Mine collisions
    for (const p of this.pearls) {
      if (!p.active) continue;
      for (const m of this.mines) {
        if (!m.active) continue;
        if (Math.hypot(p.x - m.x, p.z - m.z) < 0.84) {
          if (feverActive) {
            m.active = false;
            this.audio.playCapture(this.combo + 2);
            haptics.medium();
            this.sim.dropWave(m.x, m.z, 0.72, 0.55);
            this.renderer.spawnSplash(m.x, 0.25, m.z, 0xffdf6b, 18, 1.15);
            this._addScore(400, m.x, m.z, '#ffdf6b');
          } else if (p.grace <= 0) {
            this.lives -= 1;
            this.combo = 0;
            this.comboTimer = 0;
            this.audio.playDamage();
            haptics.heavy();
            this.renderer.spawnSplash(p.x, 0.25, p.z, 0xff5470, 20, 1.2);
            this.renderer.addShake(0.35);
            this.sim.dropWave(p.x, p.z, 1.0, 0.78);

            const dx = m.x - p.x;
            const dz = m.z - p.z;
            const d = Math.hypot(dx, dz) || 1;
            m.vx += (dx / d) * 4.5;
            m.vz += (dz / d) * 4.5;

            if (this.lives <= 0) {
              p.active = false;
              this._triggerGameOver();
              return;
            }

            p.x = p.startX;
            p.z = p.startZ;
            p.vx = 0;
            p.vz = 0;
            p.trail = [];
            p.grace = 2.2;
            this.renderer.spawnRing(p.x, 0, p.z, 0xffe082, 2.5);
            this._emitHud(true);
            break;
          }
        }
      }
    }

    this._emitHud(false);
  }

  _triggerGameOver() {
    this.mode = 'GAME_OVER';
    this.pointers.clear();
    this.audio.playGameOver();

    const isNewRecord = this.score > this.data.highScore;
    if (isNewRecord) this.data.highScore = this.score;
    if (this.stageNumber > this.data.bestWave) this.data.bestWave = this.stageNumber;
    const newlyUnlocked = checkSkinUnlocks(this.data, this.score);
    saveData(this.data);

    this.ui.onGameOver?.({
      score: this.score,
      wave: this.stageNumber,
      maxCombo: this.maxCombo,
      mineClashes: this.mineClashes,
      isNewRecord,
      newlyUnlocked
    });
    this.ui.onModeChange?.('GAME_OVER');
    this._emitHud(true);
  }

  _getChargeInfo() {
    if (this.mode !== 'PLAYING' || this.stageClearTimer > 0) return null;
    const now = performance.now();
    for (const p of this.pointers.values()) {
      if (!p.moved) {
        const elapsed = (now - p.startTime) / 1000;
        if (elapsed >= 0.14) {
          const ratio = Math.min(1, (elapsed - 0.14) / 0.75);
          const maxR = 4.2 + ratio * 1.8;
          const targets = [];

          const addTargets = (list, isMine) => {
            for (const obj of list) {
              if (!obj.active) continue;
              const dx = obj.x - p.x;
              const dz = obj.z - p.z;
              const d = Math.hypot(dx, dz);
              if (d < maxR && d > 0.12) {
                targets.push({
                  x: obj.x,
                  z: obj.z,
                  dx: dx / d,
                  dz: dz / d,
                  len: 0.9 + (1 - d / maxR) * 1.4,
                  isMine
                });
              }
            }
          };
          addTargets(this.pearls, false);
          addTargets(this.mines, true);

          return { active: true, x: p.x, z: p.z, ratio, maxR, targets };
        }
      }
    }
    return null;
  }

  _emitHud(force = false) {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 70) return;
    this.lastHudEmit = now;

    this.ui.onHudUpdate?.({
      mode: this.mode,
      score: this.score,
      highScore: Math.max(this.data.highScore, this.score),
      bestWave: Math.max(this.data.bestWave, this.stageNumber),
      stage: this.stageNumber,
      stageNameKey: this.stageConfig.nameKey,
      movesUsed: this.movesUsed,
      parMoves: this.stageConfig.parMoves,
      pearlsRescued: this.pearlsRescued,
      pearlsTotal: this.pearlsTotal,
      lives: this.lives,
      combo: this.combo,
      comboMult: Math.min(8, 1 + Math.floor(this.combo / 3)),
      feverMeter: this.feverMeter,
      feverActive: this.feverTimer > 0,
      hintKey: this.mode === 'PLAYING' && this.stageClearTimer <= 0 ? this.stageConfig.hintKey : null
    });
  }

  _startLoop() {
    this.lastTime = performance.now();
    const tick = (now) => {
      this.rafId = requestAnimationFrame(tick);
      const rawDt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;

      if (this.mode !== 'PAUSED') {
        this.accumulator += rawDt;
        while (this.accumulator >= FIXED_DT) {
          this._update(FIXED_DT);
          this.accumulator -= FIXED_DT;
        }
      }

      this.renderer.render(rawDt, {
        sim: this.sim,
        sanctuary: this.sanctuary,
        pearls: this.pearls,
        mines: this.mines,
        buoys: this.buoys,
        stars: this.stars,
        feverActive: this.feverTimer > 0,
        chargeInfo: this._getChargeInfo(),
        mode: this.mode
      });
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
