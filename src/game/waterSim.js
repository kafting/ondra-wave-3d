// Real-time high-resolution 2D isotropic shallow-water wave equation (PDE).
// - 76x124 lush sculpted 3D liquid surface with realistic wall rebounds (0.66)
// - Island obstacle mask for authentic wave splitting, bending, and diffraction
// - Natural pebble-drop depression + finger hold dimple (depressWater)
// - Gentle 3x3 Gaussian wake shimmer (never digs craters)
// - Smooth 18x28 directional drawn-stream flow field

export const WATER_NX = 76;
export const WATER_NZ = 124;
export const WATER_WIDTH = 10.0; // world X in [-5.0, +5.0]
export const WATER_HEIGHT = 16.8; // world Z in [-8.4, +8.4]

const DX = WATER_WIDTH / (WATER_NX - 1);
const DZ = WATER_HEIGHT / (WATER_NZ - 1);
const MAX_AMP = 1.05;
const DAMPING = 0.988;
const WAVE_ALPHA = 0.85;

const FLOW_NX = 18;
const FLOW_NZ = 28;
const MAX_FLOW = 8.5;

function distToIsland(wx, wz, isl) {
  if (isl.type === 'circle') {
    return Math.hypot(wx - isl.x, wz - isl.z) - isl.r;
  }
  const dx = Math.abs(wx - isl.x) - Math.max(0, isl.hx - (isl.r || 0));
  const dz = Math.abs(wz - isl.z) - Math.max(0, isl.hz - (isl.r || 0));
  const out = Math.hypot(Math.max(dx, 0), Math.max(dz, 0));
  const inside = Math.min(Math.max(dx, dz), 0);
  return out + inside - (isl.r || 0);
}

export class WaterSim {
  constructor() {
    this.nx = WATER_NX;
    this.nz = WATER_NZ;
    this.width = WATER_WIDTH;
    this.height = WATER_HEIGHT;
    this.size = this.nx * this.nz;

    this.prev = new Float32Array(this.size);
    this.curr = new Float32Array(this.size);
    this.next = new Float32Array(this.size);
    this.obstacleMask = new Uint8Array(this.size);

    this.flowX = new Float32Array(FLOW_NX * FLOW_NZ);
    this.flowZ = new Float32Array(FLOW_NX * FLOW_NZ);
    this.flowMask = new Uint8Array(FLOW_NX * FLOW_NZ);
    this.time = 0;
  }

  reset() {
    this.prev.fill(0);
    this.curr.fill(0);
    this.next.fill(0);
    this.flowX.fill(0);
    this.flowZ.fill(0);
  }

  setObstacles(islands = []) {
    this.obstacleMask.fill(0);
    this.flowMask.fill(0);

    for (let iz = 0; iz < this.nz; iz++) {
      const wz = -this.height * 0.5 + iz * DZ;
      for (let ix = 0; ix < this.nx; ix++) {
        const wx = -this.width * 0.5 + ix * DX;
        for (const isl of islands) {
          if (distToIsland(wx, wz, isl) < 0.05) {
            const idx = iz * this.nx + ix;
            this.obstacleMask[idx] = 1;
            this.curr[idx] = 0;
            this.prev[idx] = 0;
            this.next[idx] = 0;
            break;
          }
        }
      }
    }

    const fdx = this.width / (FLOW_NX - 1);
    const fdz = this.height / (FLOW_NZ - 1);
    for (let iz = 0; iz < FLOW_NZ; iz++) {
      const wz = -this.height * 0.5 + iz * fdz;
      for (let ix = 0; ix < FLOW_NX; ix++) {
        const wx = -this.width * 0.5 + ix * fdx;
        for (const isl of islands) {
          if (distToIsland(wx, wz, isl) < 0.14) {
            const idx = iz * FLOW_NX + ix;
            this.flowMask[idx] = 1;
            this.flowX[idx] = 0;
            this.flowZ[idx] = 0;
            break;
          }
        }
      }
    }
  }

  // Smooth Gaussian water depression — naturally rebounds into a tall, crisp 3D circular wave crest
  dropWave(wx, wz, radius = 0.78, strength = 0.78) {
    const cx = ((wx + this.width * 0.5) / this.width) * (this.nx - 1);
    const cz = ((wz + this.height * 0.5) / this.height) * (this.nz - 1);
    const rx = Math.ceil((radius * 2.2) / DX) + 1;
    const rz = Math.ceil((radius * 2.2) / DZ) + 1;
    const invTwoSigSq = 1 / (2 * radius * radius);

    const xMin = Math.max(1, Math.floor(cx - rx));
    const xMax = Math.min(this.nx - 2, Math.ceil(cx + rx));
    const zMin = Math.max(1, Math.floor(cz - rz));
    const zMax = Math.min(this.nz - 2, Math.ceil(cz + rz));

    for (let iz = zMin; iz <= zMax; iz++) {
      const dzWorld = (iz - cz) * DZ;
      const dz2 = dzWorld * dzWorld;
      const row = iz * this.nx;
      for (let ix = xMin; ix <= xMax; ix++) {
        const idx = row + ix;
        if (this.obstacleMask[idx]) continue;
        const dxWorld = (ix - cx) * DX;
        const u = (dxWorld * dxWorld + dz2) * invTwoSigSq;
        if (u < 4.4) {
          const falloff = Math.exp(-u);
          const v = this.curr[idx] - strength * falloff;
          this.curr[idx] = v < -MAX_AMP ? -MAX_AMP : v > MAX_AMP ? MAX_AMP : v;
        }
      }
    }
  }

  // Gently pulls a visible liquid dimple beneath a held fingertip before releasing a Surge wave
  depressWater(wx, wz, radius = 0.95, depth = 0.22) {
    const cx = ((wx + this.width * 0.5) / this.width) * (this.nx - 1);
    const cz = ((wz + this.height * 0.5) / this.height) * (this.nz - 1);
    const rx = Math.ceil((radius * 2.0) / DX) + 1;
    const rz = Math.ceil((radius * 2.0) / DZ) + 1;
    const invTwoSigSq = 1 / (2 * radius * radius);

    const xMin = Math.max(1, Math.floor(cx - rx));
    const xMax = Math.min(this.nx - 2, Math.ceil(cx + rx));
    const zMin = Math.max(1, Math.floor(cz - rz));
    const zMax = Math.min(this.nz - 2, Math.ceil(cz + rz));

    for (let iz = zMin; iz <= zMax; iz++) {
      const dzWorld = (iz - cz) * DZ;
      const dz2 = dzWorld * dzWorld;
      const row = iz * this.nx;
      for (let ix = xMin; ix <= xMax; ix++) {
        const idx = row + ix;
        if (this.obstacleMask[idx]) continue;
        const dxWorld = (ix - cx) * DX;
        const u = (dxWorld * dxWorld + dz2) * invTwoSigSq;
        if (u < 4.0) {
          const target = -depth * Math.exp(-u);
          const c = this.curr[idx] + (target - this.curr[idx]) * 0.25;
          const clamped = c < -MAX_AMP ? -MAX_AMP : c > MAX_AMP ? MAX_AMP : c;
          this.curr[idx] = clamped;
          this.prev[idx] = this.prev[idx] + (clamped * 0.92 - this.prev[idx]) * 0.22;
        }
      }
    }
  }

  // Gentle 3x3 Gaussian ripple behind moving pearls/mines (capped at 0.055 so no craters form)
  addWake(wx, wz, strength = 0.045) {
    const s = Math.max(-0.055, Math.min(0.055, strength));
    const cx = Math.round(((wx + this.width * 0.5) / this.width) * (this.nx - 1));
    const cz = Math.round(((wz + this.height * 0.5) / this.height) * (this.nz - 1));
    if (cx < 2 || cx >= this.nx - 2 || cz < 2 || cz >= this.nz - 2) return;

    for (let oz = -1; oz <= 1; oz++) {
      const row = (cz + oz) * this.nx;
      for (let ox = -1; ox <= 1; ox++) {
        const idx = row + cx + ox;
        if (this.obstacleMask[idx]) continue;
        const w = ox === 0 && oz === 0 ? 1.0 : ox === 0 || oz === 0 ? 0.52 : 0.26;
        const v = this.curr[idx] - s * w;
        this.curr[idx] = v < -MAX_AMP ? -MAX_AMP : v > MAX_AMP ? MAX_AMP : v;
      }
    }
  }

  // Inject directional drawn water stream along swipe stroke
  addFlow(wx, wz, vx, vz, radius = 1.45) {
    const fx = ((wx + this.width * 0.5) / this.width) * (FLOW_NX - 1);
    const fz = ((wz + this.height * 0.5) / this.height) * (FLOW_NZ - 1);
    const cellX = this.width / (FLOW_NX - 1);
    const cellZ = this.height / (FLOW_NZ - 1);
    const rx = Math.ceil(radius / cellX) + 1;
    const rz = Math.ceil(radius / cellZ) + 1;
    const inv = 1 / (2 * radius * radius);

    const xMin = Math.max(0, Math.floor(fx - rx));
    const xMax = Math.min(FLOW_NX - 1, Math.ceil(fx + rx));
    const zMin = Math.max(0, Math.floor(fz - rz));
    const zMax = Math.min(FLOW_NZ - 1, Math.ceil(fz + rz));

    for (let iz = zMin; iz <= zMax; iz++) {
      const dzW = (iz - fz) * cellZ;
      const dz2 = dzW * dzW;
      const row = iz * FLOW_NX;
      for (let ix = xMin; ix <= xMax; ix++) {
        const i = row + ix;
        if (this.flowMask[i]) continue;
        const dxW = (ix - fx) * cellX;
        const w = Math.exp(-(dxW * dxW + dz2) * inv);
        if (w > 0.04) {
          this.flowX[i] = Math.max(-MAX_FLOW, Math.min(MAX_FLOW, this.flowX[i] + vx * w));
          this.flowZ[i] = Math.max(-MAX_FLOW, Math.min(MAX_FLOW, this.flowZ[i] + vz * w));
        }
      }
    }
  }

  step(dt) {
    this.time += dt;
    const nx = this.nx;
    const nz = this.nz;
    const mask = this.obstacleMask;

    for (let s = 0; s < 2; s++) {
      const prev = this.prev;
      const curr = this.curr;
      const next = this.next;

      for (let iz = 1; iz < nz - 1; iz++) {
        const row = iz * nx;
        const rowN = row - nx;
        const rowS = row + nx;
        for (let ix = 1; ix < nx - 1; ix++) {
          const i = row + ix;
          if (mask[i]) {
            next[i] = 0;
            continue;
          }
          const lap =
            0.2 * (curr[i - 1] + curr[i + 1] + curr[rowN + ix] + curr[rowS + ix]) +
            0.05 * (curr[rowN + ix - 1] + curr[rowN + ix + 1] + curr[rowS + ix - 1] + curr[rowS + ix + 1]) -
            curr[i];

          let h = (2 * curr[i] - prev[i] + WAVE_ALPHA * lap) * DAMPING;
          if (h > MAX_AMP) h = MAX_AMP;
          else if (h < -MAX_AMP) h = -MAX_AMP;
          next[i] = h;
        }
      }

      // Realistic soft wall rebound (0.66) so ripples bounce authentically off marble walls
      for (let ix = 1; ix < nx - 1; ix++) {
        next[ix] = next[nx + ix] * 0.66;
        next[(nz - 1) * nx + ix] = next[(nz - 2) * nx + ix] * 0.66;
      }
      for (let iz = 0; iz < nz; iz++) {
        const row = iz * nx;
        next[row] = next[row + 1] * 0.66;
        next[row + nx - 1] = next[row + nx - 2] * 0.66;
      }

      this.prev = curr;
      this.curr = next;
      this.next = prev;
    }

    // Smooth ~1.6s glide decay for drawn water currents
    const decay = Math.exp(-1.4 * dt);
    for (let i = 0; i < this.flowX.length; i++) {
      this.flowX[i] *= decay;
      this.flowZ[i] *= decay;
    }
  }

  sample(wx, wz) {
    const nx = this.nx;
    const nz = this.nz;
    const curr = this.curr;

    const fx = Math.max(1, Math.min(nx - 3.001, ((wx + this.width * 0.5) / this.width) * (nx - 1)));
    const fz = Math.max(1, Math.min(nz - 3.001, ((wz + this.height * 0.5) / this.height) * (nz - 1)));

    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const w00 = (1 - tx) * (1 - tz);
    const w10 = tx * (1 - tz);
    const w01 = (1 - tx) * tz;
    const w11 = tx * tz;

    const i00 = iz * nx + ix;
    const i10 = i00 + 1;
    const i01 = i00 + nx;
    const i11 = i01 + 1;

    const height = curr[i00] * w00 + curr[i10] * w10 + curr[i01] * w01 + curr[i11] * w11;

    const gx00 = (curr[i00 + 1] - curr[i00 - 1]) / (2 * DX);
    const gx10 = (curr[i10 + 1] - curr[i10 - 1]) / (2 * DX);
    const gx01 = (curr[i01 + 1] - curr[i01 - 1]) / (2 * DX);
    const gx11 = (curr[i11 + 1] - curr[i11 - 1]) / (2 * DX);
    const gradX = gx00 * w00 + gx10 * w10 + gx01 * w01 + gx11 * w11;

    const gz00 = (curr[i00 + nx] - curr[i00 - nx]) / (2 * DZ);
    const gz10 = (curr[i10 + nx] - curr[i10 - nx]) / (2 * DZ);
    const gz01 = (curr[i01 + nx] - curr[i01 - nx]) / (2 * DZ);
    const gz11 = (curr[i11 + nx] - curr[i11 - nx]) / (2 * DZ);
    const gradZ = gz00 * w00 + gz10 * w10 + gz01 * w01 + gz11 * w11;

    // Bilinear sample of directional drawn stream
    const cfx = Math.max(0, Math.min(FLOW_NX - 1.001, ((wx + this.width * 0.5) / this.width) * (FLOW_NX - 1)));
    const cfz = Math.max(0, Math.min(FLOW_NZ - 1.001, ((wz + this.height * 0.5) / this.height) * (FLOW_NZ - 1)));
    const cix = Math.floor(cfx);
    const ciz = Math.floor(cfz);
    const ctx = cfx - cix;
    const ctz = cfz - ciz;
    const cw00 = (1 - ctx) * (1 - ctz);
    const cw10 = ctx * (1 - ctz);
    const cw01 = (1 - ctx) * ctz;
    const cw11 = ctx * ctz;
    const ci00 = ciz * FLOW_NX + cix;
    const ci10 = ci00 + 1;
    const ci01 = ci00 + FLOW_NX;
    const ci11 = ci01 + 1;

    const flowX =
      this.flowX[ci00] * cw00 + this.flowX[ci10] * cw10 + this.flowX[ci01] * cw01 + this.flowX[ci11] * cw11;
    const flowZ =
      this.flowZ[ci00] * cw00 + this.flowZ[ci10] * cw10 + this.flowZ[ci01] * cw01 + this.flowZ[ci11] * cw11;

    return { height, gradX, gradZ, flowX, flowZ };
  }
}
