import * as THREE from 'three';
import { getBiome, getSkin } from './themes.js';
import { WATER_HEIGHT, WATER_NX, WATER_NZ, WATER_WIDTH } from './waterSim.js';

const BASIN_SPAN_WIDTH = 10.95;
const DX = WATER_WIDTH / (WATER_NX - 1);
const DZ = WATER_HEIGHT / (WATER_NZ - 1);
const TRAIL_POINTS = 18;

export class OndraRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.quality = 'high';
    this.time = 0;

    this.scene = new THREE.Scene();
    this.biome = getBiome(0);
    this.scene.background = new THREE.Color(this.biome.bg);
    this.scene.fog = new THREE.FogExp2(this.biome.bg, 0.011);

    this.camera = new THREE.PerspectiveCamera(46, 9 / 19.5, 0.5, 100);
    this.camera.position.set(0, 19.2, 5.1);
    this.camera.lookAt(0, -0.35, 0.2);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.setQuality('high');

    // Recover gracefully if iOS reclaims the WebGL context in background
    this.contextLost = false;
    this._onContextLost = (e) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this._onContextRestored = () => {
      this.contextLost = false;
      this.setQuality(this.quality);
      this.resize(this.canvas.clientWidth || 390, this.canvas.clientHeight || 844);
    };
    this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);

    // Sunlit Mediterranean sky environment for glistening pearls, gold & travertine
    this._createStudioEnv();
    this.scene.environmentIntensity = 0.78;

    this.hemi = new THREE.HemisphereLight(0xeef9ff, 0x164a66, 0.85);
    this.scene.add(this.hemi);

    this.sunLight = new THREE.DirectionalLight(this.biome.lightSun, 1.9);
    this.sunLight.position.set(8.5, 22.0, 9.5);
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(this.biome.lightRim, 0.85);
    this.rimLight.position.set(-9.0, 14.0, -10.0);
    this.scene.add(this.rimLight);

    this.sanctuaryLight = new THREE.PointLight(0xffcf60, 11, 9, 1.6);
    this.sanctuaryLight.position.set(0, 1.8, -5.2);
    this.scene.add(this.sanctuaryLight);

    this.pearlLight = new THREE.PointLight(0xffe290, 7, 6.5, 1.7);
    this.pearlLight.position.set(0, 1.6, 2.0);
    this.scene.add(this.pearlLight);

    // Linear-space color targets for silky biome transitions
    this.targetBg = new THREE.Color(this.biome.bg);
    this.targetStoneTop = new THREE.Color(this.biome.stoneTop);
    this.targetStoneSide = new THREE.Color(this.biome.stoneSide);
    this.targetRimGold = new THREE.Color(this.biome.rimGold);
    this.targetSun = new THREE.Color(this.biome.lightSun);
    this.targetRimLight = new THREE.Color(this.biome.lightRim);
    this.targetMoteColor = new THREE.Color(this.biome.moteColor);
    this.targetMossColor = new THREE.Color(this.biome.mossColor);
    this.targetSunDir = new THREE.Vector3(...this.biome.sunDir).normalize();

    this.targetSkyTop = new THREE.Color(this.biome.skyTop);
    this.targetSkyHorizon = new THREE.Color(this.biome.skyHorizon);
    this.targetSunColor = new THREE.Color(this.biome.sunColor);
    this.targetFloorColor = new THREE.Color(this.biome.floorColor);
    this.targetCausticColor = new THREE.Color(this.biome.causticColor);
    this.targetWaterDeep = new THREE.Color(this.biome.waterDeep);
    this.targetWaterShallow = new THREE.Color(this.biome.waterShallow);
    this.targetWaterSSS = new THREE.Color(this.biome.waterSSS);
    this.targetFoamColor = new THREE.Color(this.biome.foamColor);

    this.raycaster = new THREE.Raycaster();
    this.waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._ndc = new THREE.Vector2();
    this._hitPt = new THREE.Vector3();
    this._projVec = new THREE.Vector3();
    this._normal = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._quat = new THREE.Quaternion();

    // Shared soft water-surface ripple texture for pearl contact halos
    this.rippleTex = this._createRippleTexture();

    this._buildBasin();
    this._buildWaterMesh();
    this._buildSanctuary();
    this._buildChargeIndicator();
    this._buildBackdrop();

    // Stage obstacles (3D sculpted travertine islands & Lotus Bumper Buoys)
    this.obstaclesGroup = new THREE.Group();
    this.scene.add(this.obstaclesGroup);
    this.obstaclesRiseY = 0;
    this.buoyMeshes = [];
    this.islandMeshes = { stoneTopMats: [], stoneSideMats: [], goldMats: [], mossMats: [] };

    // Entity mesh pools
    this.skin = getSkin('ivory');
    this.pearlMeshes = [];
    this.mineMeshes = [];
    this.starMeshes = [];
    this.aimArrows = [];

    this.pearlGeo = new THREE.SphereGeometry(0.42, 32, 26);
    this.contactRippleGeo = new THREE.PlaneGeometry(1.55, 1.55);
    this.contactRippleGeo.rotateX(-Math.PI / 2);

    this.mineCoreGeo = new THREE.OctahedronGeometry(0.41, 1);
    this.mineSpikeGeo = new THREE.ConeGeometry(0.11, 0.36, 6);
    this.mineDangerGeo = new THREE.RingGeometry(0.64, 0.74, 28);
    this.mineDangerGeo.rotateX(-Math.PI / 2);

    // Beveled 3D 5-point golden starfish geometry
    this.starGeo = this._createStarfishGeometry();

    // VFX & Stream pools
    this.particles = [];
    this.streamParticles = [];
    this.rings = [];
    this.vfxGroup = new THREE.Group();
    this.scene.add(this.vfxGroup);
    this._initVfxPools();
    this._initAimArrows();

    this.shakeAmount = 0;
  }

  _createStudioEnv() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x16527a);

    const domeGeo = new THREE.SphereGeometry(20, 24, 16);
    const domeMat = new THREE.MeshBasicMaterial({ color: 0x1a5c85, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    const sunStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 5),
      new THREE.MeshBasicMaterial({ color: 0xfff0d0, side: THREE.DoubleSide })
    );
    sunStrip.position.set(7, 12, 7);
    sunStrip.lookAt(0, 0, 0);
    envScene.add(sunStrip);

    const skyStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 7),
      new THREE.MeshBasicMaterial({ color: 0x92f0ff, side: THREE.DoubleSide })
    );
    skyStrip.position.set(-8, 10, -7);
    skyStrip.lookAt(0, 0, 0);
    envScene.add(skyStrip);

    this.envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRT.texture;
    domeGeo.dispose();
    domeMat.dispose();
    pmrem.dispose();
  }

  _createRippleTexture() {
    const size = 96;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const half = size / 2;
    const g = ctx.createRadialGradient(half, half, half * 0.25, half, half, half * 0.96);
    g.addColorStop(0.0, 'rgba(0, 18, 36, 0.22)');
    g.addColorStop(0.38, 'rgba(0, 18, 36, 0.05)');
    g.addColorStop(0.58, 'rgba(230, 252, 255, 0.55)');
    g.addColorStop(0.72, 'rgba(255, 255, 255, 0.14)');
    g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(c);
  }

  _createStarfishGeometry() {
    const shape = new THREE.Shape();
    const spikes = 5;
    const outerR = 0.44;
    const innerR = 0.19;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.04,
      bevelSegments: 2
    });
    geo.center();
    return geo;
  }

  setQuality(quality) {
    this.quality = quality === 'eco' ? 'eco' : 'high';
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 2 : 1.25);
    this.renderer.setPixelRatio(dpr);
    this.resize(this.canvas.clientWidth || 390, this.canvas.clientHeight || 844);
  }

  resize(width, height) {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;

    const dist = 20.0;
    const halfH = (BASIN_SPAN_WIDTH / 2) / aspect;
    const vFov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(halfH / dist)), 40, 74);
    this.camera.fov = vFov;
    this.camera.updateProjectionMatrix();
  }

  setBiome(biome) {
    this.biome = biome;
    this.targetBg.setHex(biome.bg);
    this.targetStoneTop.setHex(biome.stoneTop);
    this.targetStoneSide.setHex(biome.stoneSide);
    this.targetRimGold.setHex(biome.rimGold);
    this.targetSun.setHex(biome.lightSun);
    this.targetRimLight.setHex(biome.lightRim);
    this.targetMoteColor.setHex(biome.moteColor);
    this.targetMossColor.setHex(biome.mossColor);
    this.targetSunDir.set(...biome.sunDir).normalize();

    this.targetSkyTop.setHex(biome.skyTop);
    this.targetSkyHorizon.setHex(biome.skyHorizon);
    this.targetSunColor.setHex(biome.sunColor);
    this.targetFloorColor.setHex(biome.floorColor);
    this.targetCausticColor.setHex(biome.causticColor);
    this.targetWaterDeep.setHex(biome.waterDeep);
    this.targetWaterShallow.setHex(biome.waterShallow);
    this.targetWaterSSS.setHex(biome.waterSSS);
    this.targetFoamColor.setHex(biome.foamColor);
  }

  setSkin(skin) {
    this.skin = skin;
    for (const entry of this.pearlMeshes) {
      entry.coreMat.color.setHex(skin.color);
      entry.coreMat.metalness = skin.metalness;
      entry.coreMat.roughness = skin.roughness;
      entry.coreMat.emissive.setHex(skin.emissive);
      entry.coreMat.emissiveIntensity = skin.emissiveIntensity;
      entry.trailMat.color.setHex(skin.trailColor);
    }
  }

  addShake(amount) {
    this.shakeAmount = Math.min(0.5, this.shakeAmount + amount);
  }

  screenToWater(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this._ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this._ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.waterPlane, this._hitPt);
    if (!hit) return null;
    const halfW = WATER_WIDTH * 0.5 - 0.15;
    const halfH = WATER_HEIGHT * 0.5 - 0.15;
    return {
      x: THREE.MathUtils.clamp(this._hitPt.x, -halfW, halfW),
      z: THREE.MathUtils.clamp(this._hitPt.z, -halfH, halfH)
    };
  }

  projectToScreen(x, y, z, width, height) {
    this._projVec.set(x, y, z).project(this.camera);
    return {
      x: (this._projVec.x * 0.5 + 0.5) * width,
      y: (-this._projVec.y * 0.5 + 0.5) * height
    };
  }

  // Sculpted Monument-Valley-style multi-tiered 3D travertine stone islands + Lotus Bumper Buoys
  setStageObstacles(islands = [], buoys = []) {
    while (this.obstaclesGroup.children.length > 0) {
      const child = this.obstaclesGroup.children[0];
      this.obstaclesGroup.remove(child);
      child.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
    this.buoyMeshes = [];
    this.islandMeshes = { stoneTopMats: [], stoneSideMats: [], goldMats: [], mossMats: [] };
    this.obstaclesRiseY = -1.45;

    const stoneTopMat = new THREE.MeshStandardMaterial({
      color: this.biome.stoneTop,
      metalness: 0.08,
      roughness: 0.48
    });
    const stoneSideMat = new THREE.MeshStandardMaterial({
      color: this.biome.stoneSide,
      metalness: 0.08,
      roughness: 0.62
    });
    const goldBevelMat = new THREE.MeshStandardMaterial({
      color: this.biome.rimGold,
      metalness: 0.9,
      roughness: 0.2,
      emissive: this.biome.rimGold,
      emissiveIntensity: 0.2
    });
    const mossMat = new THREE.MeshStandardMaterial({
      color: this.biome.mossColor,
      metalness: 0.05,
      roughness: 0.72
    });
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xe6ffff,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    this.islandMeshes.stoneTopMats.push(stoneTopMat);
    this.islandMeshes.stoneSideMats.push(stoneSideMat);
    this.islandMeshes.goldMats.push(goldBevelMat);
    this.islandMeshes.mossMats.push(mossMat);

    for (const isl of islands) {
      const g = new THREE.Group();
      g.position.set(isl.x, 0, isl.z);

      if (isl.type === 'circle') {
        // Tier 1: submerged wider pedestal base
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(isl.r * 1.0, isl.r * 1.12, 1.1, 36),
          stoneSideMat
        );
        base.position.y = -0.54;
        g.add(base);

        // Tier 2: sunlit travertine terrace
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(isl.r * 0.93, isl.r * 0.98, 0.48, 36),
          stoneTopMat
        );
        body.position.y = 0.24;
        g.add(body);

        // Brushed gold beveled coping ring
        const cap = new THREE.Mesh(new THREE.TorusGeometry(isl.r * 0.88, 0.055, 10, 36), goldBevelMat);
        cap.rotation.x = Math.PI / 2;
        cap.position.y = 0.49;
        g.add(cap);

        // Architectural recessed moss garden & tiny gold finial accent
        const garden = new THREE.Mesh(
          new THREE.CylinderGeometry(isl.r * 0.48, isl.r * 0.52, 0.08, 24),
          mossMat
        );
        garden.position.y = 0.48;
        g.add(garden);

        const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), goldBevelMat);
        finial.position.y = 0.7;
        finial.scale.set(0.85, 1.35, 0.85);
        g.add(finial);

        // Soft animated waterline foam halo
        const foam = new THREE.Mesh(new THREE.RingGeometry(isl.r + 0.01, isl.r + 0.22, 36), foamMat);
        foam.rotation.x = -Math.PI / 2;
        foam.position.y = 0.04;
        g.add(foam);
      } else {
        // Multi-tiered rounded-box travertine peninsula
        const makeRoundedShape = (hx, hz, rad) => {
          const s = new THREE.Shape();
          const r = Math.min(rad, hx, hz);
          s.moveTo(-hx + r, -hz);
          s.lineTo(hx - r, -hz);
          s.quadraticCurveTo(hx, -hz, hx, -hz + r);
          s.lineTo(hx, hz - r);
          s.quadraticCurveTo(hx, hz, hx - r, hz);
          s.lineTo(-hx + r, hz);
          s.quadraticCurveTo(-hx, hz, -hx, hz - r);
          s.lineTo(-hx, -hz + r);
          s.quadraticCurveTo(-hx, -hz, -hx + r, -hz);
          return s;
        };

        const baseShape = makeRoundedShape(isl.hx + 0.06, isl.hz + 0.06, (isl.r || 0.28) + 0.04);
        const baseGeo = new THREE.ExtrudeGeometry(baseShape, { depth: 1.15, bevelEnabled: false });
        baseGeo.rotateX(-Math.PI / 2);
        const base = new THREE.Mesh(baseGeo, stoneSideMat);
        base.position.y = -1.14;
        g.add(base);

        const topShape = makeRoundedShape(isl.hx, isl.hz, isl.r || 0.28);
        const topGeo = new THREE.ExtrudeGeometry(topShape, {
          depth: 0.44,
          bevelEnabled: true,
          bevelThickness: 0.06,
          bevelSize: 0.05,
          bevelSegments: 2
        });
        topGeo.rotateX(-Math.PI / 2);
        const top = new THREE.Mesh(topGeo, stoneTopMat);
        top.position.y = 0.0;
        g.add(top);

        const trimGeo = new THREE.ExtrudeGeometry(topShape, { depth: 0.05, bevelEnabled: false });
        trimGeo.rotateX(-Math.PI / 2);
        const trim = new THREE.Mesh(trimGeo, goldBevelMat);
        trim.position.y = 0.48;
        trim.scale.set(0.95, 1, 0.88);
        g.add(trim);

        // Waterline foam strip
        const foamShape = makeRoundedShape(isl.hx + 0.16, isl.hz + 0.16, (isl.r || 0.28) + 0.12);
        const foamGeo = new THREE.ShapeGeometry(foamShape);
        foamGeo.rotateX(-Math.PI / 2);
        const foam = new THREE.Mesh(foamGeo, foamMat);
        foam.position.y = 0.03;
        g.add(foam);
      }

      this.obstaclesGroup.add(g);
    }

    // Floating bouncy Lotus Bumper Buoys
    for (const b of buoys) {
      const g = new THREE.Group();
      g.position.set(b.x, 0.18, b.z);

      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x3bf2d4,
        metalness: 0.45,
        roughness: 0.16,
        emissive: 0x14bda8,
        emissiveIntensity: 0.62
      });
      const cushion = new THREE.Mesh(new THREE.TorusGeometry(b.r * 0.78, 0.16, 12, 28), coreMat);
      cushion.rotation.x = Math.PI / 2;
      g.add(cushion);

      const center = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 0.56, b.r * 0.6, 0.26, 20), goldBevelMat);
      g.add(center);

      this.obstaclesGroup.add(g);
      this.buoyMeshes.push({ group: g, coreMat });
    }
  }

  _buildBasin() {
    const group = new THREE.Group();

    // Sculpted warm travertine Mediterranean coping frame + brushed gold inner waterline fillet
    this.rimTopMat = new THREE.MeshStandardMaterial({
      color: this.biome.stoneTop,
      metalness: 0.06,
      roughness: 0.5
    });
    this.rimSideMat = new THREE.MeshStandardMaterial({
      color: this.biome.stoneSide,
      metalness: 0.08,
      roughness: 0.65
    });
    this.goldRailMat = new THREE.MeshStandardMaterial({
      color: this.biome.rimGold,
      metalness: 0.9,
      roughness: 0.2,
      emissive: this.biome.rimGold,
      emissiveIntensity: 0.22
    });

    const t = 0.52;
    const hw = WATER_WIDTH * 0.5;
    const hh = WATER_HEIGHT * 0.5;

    const addRim = (w, d, x, z, isHorizontal) => {
      // Side stone wall extending beneath the waterline
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.85, d), this.rimSideMat);
      wall.position.set(x, -0.52, z);
      group.add(wall);

      // Sunlit travertine coping slab on top
      const coping = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.22, d + 0.08), this.rimTopMat);
      coping.position.set(x, 0.48, z);
      group.add(coping);

      // Recessed brushed-gold inner waterline fillet
      const fw = isHorizontal ? w - t * 1.75 : 0.07;
      const fd = isHorizontal ? 0.07 : d + 0.07;
      const fx = isHorizontal ? 0 : (x < 0 ? x + t * 0.5 : x - t * 0.5);
      const fz = isHorizontal ? (z < 0 ? z + t * 0.5 : z - t * 0.5) : 0;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.08, fd), this.goldRailMat);
      trim.position.set(fx, 0.61, fz);
      group.add(trim);
    };

    addRim(WATER_WIDTH + t * 2, t, 0, -(hh + t * 0.5), true);
    addRim(WATER_WIDTH + t * 2, t, 0, hh + t * 0.5, true);
    addRim(t, WATER_HEIGHT, -(hw + t * 0.5), 0, false);
    addRim(t, WATER_HEIGHT, hw + t * 0.5, 0, false);

    // 4 delicate architectural corner lantern finials
    const lanternGeo = new THREE.OctahedronGeometry(0.14, 0);
    for (const cx of [-hw - t * 0.48, hw + t * 0.48]) {
      for (const cz of [-hh - t * 0.48, hh + t * 0.48]) {
        const l = new THREE.Mesh(lanternGeo, this.goldRailMat);
        l.position.set(cx, 0.69, cz);
        l.scale.set(0.85, 1.3, 0.85);
        group.add(l);
      }
    }

    this.scene.add(group);
  }

  // Per-pixel GLSL optical water shader:
  // - Refracted underwater pool mosaic + dual-layer animated caustics
  // - Beer-Lambert depth absorption + subsurface wave crest scattering
  // - Physical Schlick Fresnel sky gradient reflection
  // - Crisp Blinn-Phong sun sparkles + golden Sanctuary shimmer
  _buildWaterMesh() {
    const geo = new THREE.PlaneGeometry(WATER_WIDTH, WATER_HEIGHT, WATER_NX - 1, WATER_NZ - 1);
    geo.rotateX(-Math.PI / 2);

    this.waterGeo = geo;
    this.waterPosAttr = geo.attributes.position;
    this.waterNormAttr = geo.attributes.normal;

    this.waterUniforms = {
      uTime: { value: 0.0 },
      uSkyTop: { value: new THREE.Color(this.biome.skyTop) },
      uSkyHorizon: { value: new THREE.Color(this.biome.skyHorizon) },
      uSunColor: { value: new THREE.Color(this.biome.sunColor) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.82, 0.35).normalize() },
      uFloorColor: { value: new THREE.Color(this.biome.floorColor) },
      uCausticColor: { value: new THREE.Color(this.biome.causticColor) },
      uWaterDeep: { value: new THREE.Color(this.biome.waterDeep) },
      uWaterShallow: { value: new THREE.Color(this.biome.waterShallow) },
      uWaterSSS: { value: new THREE.Color(this.biome.waterSSS) },
      uFoamColor: { value: new THREE.Color(this.biome.foamColor) },
      uSanctuaryPos: { value: new THREE.Vector2(0.0, -5.2) },
      uSanctuaryActive: { value: 0.0 }
    };

    this.waterMat = new THREE.ShaderMaterial({
      uniforms: this.waterUniforms,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vHeight;

        void main() {
          vUv = uv;
          vHeight = position.y;
          vNormal = normalize(normal);
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        precision highp float;

        uniform float uTime;
        uniform vec3 uSkyTop;
        uniform vec3 uSkyHorizon;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform vec3 uFloorColor;
        uniform vec3 uCausticColor;
        uniform vec3 uWaterDeep;
        uniform vec3 uWaterShallow;
        uniform vec3 uWaterSSS;
        uniform vec3 uFoamColor;
        uniform vec2 uSanctuaryPos;
        uniform float uSanctuaryActive;

        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vHeight;

        void main() {
          // Gentle organic capillary micro-ripple so clear water visibly breathes with sunlight
          vec2 mp = vWorldPos.xz;
          float mx = cos(mp.x * 1.15 + uTime * 1.25) * 0.017 + sin((mp.x + mp.y) * 0.72 - uTime * 0.9) * 0.011;
          float mz = sin(mp.y * 1.05 - uTime * 1.12) * 0.017 + cos((mp.x - mp.y) * 0.68 + uTime * 0.85) * 0.011;
          vec3 n = normalize(vNormal + vec3(mx, 0.0, mz));
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);

          // 1. Crystal-clear pure sunlit pool floor (smooth gradient, zero rings or lines)
          vec2 refractUv = vUv + n.xz * 0.05;
          vec2 floorCoord = (refractUv - 0.5) * vec2(10.0, 16.8);

          // Pure radial sunlight depth gradient
          float rFloor = length(floorCoord);
          float radial = 1.0 - smoothstep(0.0, 9.2, rFloor);
          vec2 edgeDist = abs(vUv - 0.5) * 2.0;
          float centerMask = 1.0 - smoothstep(0.42, 1.05, max(edgeDist.x, edgeDist.y));

          vec3 floorCol = uFloorColor * (0.76 + 0.36 * centerMask + 0.16 * radial);

          // 2. Pure crystalline translucent water body & gentle sunlit crest translucency
          float depthFactor = clamp(0.42 + clamp(vHeight * 0.42, -0.32, 0.42), 0.14, 0.88);
          vec3 waterBody = mix(uWaterShallow, uWaterDeep, depthFactor * (1.0 - centerMask * 0.25));
          vec3 transmitted = mix(floorCol, waterBody, 0.44);

          float sss = smoothstep(0.08, 0.72, vHeight) * 0.34;
          transmitted += uWaterSSS * sss;

          // 3. Soft Schlick Fresnel sky reflection
          float ndotv = clamp(dot(n, V), 0.0, 1.0);
          float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.2);
          fresnel = clamp(fresnel * 0.68, 0.04, 0.56);

          vec3 R = reflect(-V, n);
          float skyGrad = clamp(R.y * 1.4, 0.0, 1.0);
          vec3 skyCol = mix(uSkyHorizon, uSkyTop, skyGrad);

          vec3 col = mix(transmitted, skyCol, fresnel);

          // 4. Crisp delicate sunlight sparkles on real 3D wave crests
          vec3 H = normalize(L + V);
          float ndoth = max(dot(n, H), 0.0);
          float glintSharp = pow(ndoth, 150.0) * 1.45;
          float glintBroad = pow(ndoth, 22.0) * 0.24;
          col += uSunColor * (glintSharp + glintBroad);

          // 5. Shimmering golden reflection cast by the Sanctuary Harbour onto waves
          if (uSanctuaryActive > 0.5) {
            vec2 sDiff = vWorldPos.xz - uSanctuaryPos + n.xz * 0.45;
            float sDist = length(sDiff);
            float sGlow = exp(-sDist * sDist * 0.28) * (0.45 + 0.55 * smoothstep(0.0, 0.25, length(n.xz)));
            col += vec3(1.0, 0.84, 0.42) * sGlow * 0.32;
          }

          // 6. Soft pearlescent foam only on steep/tall wave crests
          float slope = length(n.xz);
          float foamRaw = smoothstep(0.36, 0.84, vHeight + slope * 0.42);
          col = mix(col, uFoamColor, foamRaw * 0.62);

          // 7. Delicate glassy meniscus highlight where water kisses the travertine rim
          float edgeMeniscus = smoothstep(0.96, 1.0, max(edgeDist.x, edgeDist.y)) * 0.24;
          col = mix(col, uFoamColor, edgeMeniscus);

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });

    this.waterMesh = new THREE.Mesh(geo, this.waterMat);
    this.scene.add(this.waterMesh);
  }

  _buildSanctuary() {
    this.sanctuaryGroup = new THREE.Group();

    this.sancOuterMat = new THREE.MeshStandardMaterial({
      color: 0xffd15c,
      metalness: 0.92,
      roughness: 0.14,
      emissive: 0xffa81a,
      emissiveIntensity: 0.78
    });
    const outer = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.11, 14, 44), this.sancOuterMat);
    outer.rotation.x = Math.PI / 2;
    this.sanctuaryGroup.add(outer);

    this.sancInnerMat = new THREE.MeshBasicMaterial({
      color: 0xfff7d6,
      transparent: true,
      opacity: 0.92
    });
    const inner = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.045, 10, 32), this.sancInnerMat);
    inner.rotation.x = Math.PI / 2;
    this.sanctuaryGroup.add(inner);

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe07d,
      transparent: true,
      opacity: 0.13,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.sancBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.12, 2.8, 24, 1, true), beamMat);
    this.sancBeam.position.y = 1.4;
    this.sanctuaryGroup.add(this.sancBeam);

    const discMat = new THREE.MeshBasicMaterial({
      color: 0xffcf4d,
      transparent: true,
      opacity: 0.2,
      depthWrite: false
    });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.06, 32), discMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.03;
    this.sanctuaryGroup.add(disc);

    this.sancPetals = new THREE.Group();
    const petalGeo = new THREE.ConeGeometry(0.11, 0.28, 4);
    petalGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(petalGeo, this.sancOuterMat);
      p.position.set(Math.cos(a) * 0.94, 0.07, Math.sin(a) * 0.94);
      p.rotation.y = -a + Math.PI / 2;
      this.sancPetals.add(p);
    }
    this.sanctuaryGroup.add(this.sancPetals);

    this.scene.add(this.sanctuaryGroup);
  }

  _buildChargeIndicator() {
    this.chargeMat = new THREE.MeshBasicMaterial({
      color: 0xffe38f,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.chargeRing = new THREE.Mesh(new THREE.RingGeometry(0.93, 1.0, 48), this.chargeMat);
    this.chargeRing.rotation.x = -Math.PI / 2;
    this.chargeRing.position.y = 0.14;
    this.chargeRing.visible = false;
    this.scene.add(this.chargeRing);
  }

  _initAimArrows() {
    for (let i = 0; i < 8; i++) {
      const group = new THREE.Group();
      const shaftMat = new THREE.MeshBasicMaterial({ color: 0xffe68a, transparent: true, opacity: 0.9, depthWrite: false });
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 1.0), shaftMat);
      shaft.rotation.x = -Math.PI / 2;
      shaft.position.z = -0.5;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.38, 3), shaftMat);
      tip.rotation.x = -Math.PI / 2;
      tip.position.z = -1.1;
      group.add(shaft, tip);
      group.visible = false;
      this.scene.add(group);
      this.aimArrows.push({ group, shaft, tip, mat: shaftMat });
    }
  }

  _buildBackdrop() {
    const count = 80;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 32;
      positions[i * 3 + 1] = -3.2 - Math.random() * 6;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 34;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xaef4ff, size: 0.15, transparent: true, opacity: 0.28 });
    this.dust = new THREE.Points(geo, mat);
    this.scene.add(this.dust);
  }

  _initVfxPools() {
    const pGeo = new THREE.SphereGeometry(0.095, 8, 8);
    for (let i = 0; i < 80; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
      const mesh = new THREE.Mesh(pGeo, mat);
      mesh.visible = false;
      this.vfxGroup.add(mesh);
      this.particles.push({ mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.5 });
    }

    const sGeo = new THREE.SphereGeometry(0.08, 6, 6);
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xf2ffff, transparent: true, opacity: 0, depthWrite: false });
      const mesh = new THREE.Mesh(sGeo, mat);
      mesh.visible = false;
      this.vfxGroup.add(mesh);
      this.streamParticles.push({ mesh, mat, vx: 0, vz: 0, life: 0, maxLife: 0.55 });
    }

    const rGeo = new THREE.RingGeometry(0.32, 0.44, 32);
    rGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(rGeo, mat);
      mesh.visible = false;
      this.vfxGroup.add(mesh);
      this.rings.push({ mesh, mat, life: 0, maxLife: 0.45, maxScale: 3.4 });
    }
  }

  spawnSplash(x, y, z, colorHex = 0xe8fdff, count = 10, power = 1) {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life > 0) continue;
      const a = Math.random() * Math.PI * 2;
      const spd = (1.6 + Math.random() * 3.8) * power;
      p.mesh.position.set(x, y + 0.16, z);
      p.mesh.visible = true;
      p.mat.color.setHex(colorHex);
      p.mat.opacity = 0.92;
      p.vx = Math.cos(a) * spd;
      p.vy = (2.4 + Math.random() * 3.4) * power;
      p.vz = Math.sin(a) * spd;
      p.maxLife = 0.3 + Math.random() * 0.22;
      p.life = p.maxLife;
      spawned++;
      if (spawned >= count) break;
    }
  }

  spawnStreamParticle(x, z, vx, vz, colorHex = 0xf2ffff) {
    for (const sp of this.streamParticles) {
      if (sp.life > 0) continue;
      sp.mesh.position.set(x + (Math.random() - 0.5) * 0.22, 0.12, z + (Math.random() - 0.5) * 0.22);
      sp.mesh.visible = true;
      sp.mat.color.setHex(colorHex);
      sp.mat.opacity = 0.48;
      sp.vx = vx * (0.75 + Math.random() * 0.42);
      sp.vz = vz * (0.75 + Math.random() * 0.42);
      sp.maxLife = 0.38 + Math.random() * 0.26;
      sp.life = sp.maxLife;
      break;
    }
  }

  spawnRing(x, y, z, colorHex = 0xffffff, maxScale = 3.2) {
    for (const r of this.rings) {
      if (r.life > 0) continue;
      r.mesh.position.set(x, y + 0.12, z);
      r.mesh.scale.set(0.42, 0.42, 0.42);
      r.mesh.visible = true;
      r.mat.color.setHex(colorHex);
      r.mat.opacity = 0.68;
      r.maxScale = maxScale;
      r.maxLife = 0.42;
      r.life = r.maxLife;
      break;
    }
  }

  _updateWaterMesh(sim) {
    const nx = sim.nx;
    const nz = sim.nz;
    const curr = sim.curr;
    const pos = this.waterPosAttr.array;
    const norm = this.waterNormAttr.array;

    for (let iz = 0; iz < nz; iz++) {
      const row = iz * nx;
      const izN = iz > 0 ? iz - 1 : iz;
      const izS = iz < nz - 1 ? iz + 1 : iz;
      for (let ix = 0; ix < nx; ix++) {
        const i = row + ix;
        pos[i * 3 + 1] = curr[i];

        const ixW = ix > 0 ? ix - 1 : ix;
        const ixE = ix < nx - 1 ? ix + 1 : ix;

        const dhdx = (curr[row + ixE] - curr[row + ixW]) / (2 * DX);
        const dhdz = (curr[izS * nx + ix] - curr[izN * nx + ix]) / (2 * DZ);

        const invLen = 1 / Math.sqrt(dhdx * dhdx + 1 + dhdz * dhdz);
        norm[i * 3] = -dhdx * invLen;
        norm[i * 3 + 1] = invLen;
        norm[i * 3 + 2] = -dhdz * invLen;
      }
    }

    this.waterPosAttr.needsUpdate = true;
    this.waterNormAttr.needsUpdate = true;
  }

  _ensurePearl(idx) {
    while (this.pearlMeshes.length <= idx) {
      const coreMat = new THREE.MeshPhysicalMaterial({
        color: this.skin.color,
        metalness: this.skin.metalness,
        roughness: this.skin.roughness,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        emissive: this.skin.emissive,
        emissiveIntensity: this.skin.emissiveIntensity
      });
      const mesh = new THREE.Mesh(this.pearlGeo, coreMat);
      this.scene.add(mesh);

      // Soft translucent water-surface contact ripple ring (replaces stiff floating wire hoop)
      const rippleMat = new THREE.MeshBasicMaterial({
        map: this.rippleTex,
        transparent: true,
        opacity: 0.85,
        depthWrite: false
      });
      const contactRipple = new THREE.Mesh(this.contactRippleGeo, rippleMat);
      this.scene.add(contactRipple);

      const trailPositions = new Float32Array(TRAIL_POINTS * 3);
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
      const trailMat = new THREE.LineBasicMaterial({
        color: this.skin.trailColor,
        transparent: true,
        opacity: 0.65
      });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      trailLine.frustumCulled = false;
      this.scene.add(trailLine);

      this.pearlMeshes.push({ mesh, coreMat, contactRipple, rippleMat, trailLine, trailGeo, trailMat, trailPositions });
    }
    return this.pearlMeshes[idx];
  }

  _ensureMine(idx) {
    while (this.mineMeshes.length <= idx) {
      const group = new THREE.Group();
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x221424,
        metalness: 0.58,
        roughness: 0.34,
        emissive: 0xff2b55,
        emissiveIntensity: 0.38
      });
      const core = new THREE.Mesh(this.mineCoreGeo, coreMat);
      group.add(core);

      const spikeMat = new THREE.MeshStandardMaterial({
        color: 0xff4668,
        metalness: 0.32,
        roughness: 0.22,
        emissive: 0xff244e,
        emissiveIntensity: 0.85
      });
      const dirs = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
      for (const d of dirs) {
        const sp = new THREE.Mesh(this.mineSpikeGeo, spikeMat);
        sp.position.set(d[0] * 0.44, d[1] * 0.44, d[2] * 0.44);
        sp.quaternion.setFromUnitVectors(this._up, new THREE.Vector3(d[0], d[1], d[2]));
        group.add(sp);
      }
      this.scene.add(group);

      const dangerMat = new THREE.MeshBasicMaterial({
        color: 0xff4264,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const dangerRing = new THREE.Mesh(this.mineDangerGeo, dangerMat);
      this.scene.add(dangerRing);

      this.mineMeshes.push({ group, coreMat, spikeMat, dangerRing, dangerMat });
    }
    return this.mineMeshes[idx];
  }

  _ensureStar(idx) {
    while (this.starMeshes.length <= idx) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffe066,
        metalness: 0.92,
        roughness: 0.14,
        emissive: 0xffa800,
        emissiveIntensity: 0.65
      });
      const mesh = new THREE.Mesh(this.starGeo, mat);
      mesh.rotation.x = Math.PI / 2;
      this.scene.add(mesh);
      this.starMeshes.push({ mesh, mat });
    }
    return this.starMeshes[idx];
  }

  render(dt, state) {
    if (this.contextLost) return;
    this.time += dt;
    const { sim, sanctuary, pearls, mines, buoys = [], stars, feverActive, chargeInfo, mode } = state;

    const blend = Math.min(1, dt * 2.5);
    this.scene.background.lerp(this.targetBg, blend);
    this.scene.fog.color.copy(this.scene.background);
    this.rimTopMat.color.lerp(this.targetStoneTop, blend);
    this.rimSideMat.color.lerp(this.targetStoneSide, blend);
    this.goldRailMat.color.lerp(this.targetRimGold, blend);
    this.goldRailMat.emissive.copy(this.goldRailMat.color);
    this.sunLight.color.lerp(this.targetSun, blend);
    this.rimLight.color.lerp(this.targetRimLight, blend);
    this.hemi.groundColor.lerp(this.targetFloorColor, blend);
    this.dust.material.color.lerp(this.targetMoteColor, blend);

    // Update island materials smoothly on biome shifts
    for (const m of this.islandMeshes.stoneTopMats) m.color.lerp(this.targetStoneTop, blend);
    for (const m of this.islandMeshes.stoneSideMats) m.color.lerp(this.targetStoneSide, blend);
    for (const m of this.islandMeshes.mossMats) m.color.lerp(this.targetMossColor, blend);
    for (const m of this.islandMeshes.goldMats) {
      m.color.lerp(this.targetRimGold, blend);
      m.emissive.copy(m.color);
    }

    // Update GLSL optical water shader uniforms & sun angle
    const u = this.waterUniforms;
    u.uTime.value = this.time;
    u.uSunDir.value.lerp(this.targetSunDir, blend).normalize();
    this.sunLight.position.set(
      u.uSunDir.value.x * 22,
      Math.max(10, u.uSunDir.value.y * 26),
      u.uSunDir.value.z * 22
    );
    u.uSkyTop.value.lerp(this.targetSkyTop, blend);
    u.uSkyHorizon.value.lerp(this.targetSkyHorizon, blend);
    u.uSunColor.value.lerp(this.targetSunColor, blend);
    u.uFloorColor.value.lerp(this.targetFloorColor, blend);
    u.uCausticColor.value.lerp(this.targetCausticColor, blend);
    u.uWaterDeep.value.lerp(this.targetWaterDeep, blend);
    u.uWaterShallow.value.lerp(this.targetWaterShallow, blend);
    u.uWaterSSS.value.lerp(this.targetWaterSSS, blend);
    u.uFoamColor.value.lerp(this.targetFoamColor, blend);
    u.uSanctuaryPos.value.set(sanctuary.x, sanctuary.z);
    u.uSanctuaryActive.value = mode === 'MENU' ? 0.0 : 1.0;

    this._updateWaterMesh(sim);

    // Smooth island rising animation on stage load
    this.obstaclesRiseY = THREE.MathUtils.lerp(this.obstaclesRiseY, 0, Math.min(1, dt * 7.2));
    this.obstaclesGroup.position.y = this.obstaclesRiseY;

    // Pulse lotus bumper buoys on hit
    this.buoyMeshes.forEach((bm, i) => {
      const b = buoys[i];
      if (!b) return;
      const bw = sim.sample(b.x, b.z);
      bm.group.position.y = bw.height + 0.16;
      const pulse = b.hitTimer > 0 ? Math.sin((b.hitTimer / 0.28) * Math.PI) : 0;
      bm.group.scale.set(1 + pulse * 0.28, 1 + pulse * 0.18, 1 + pulse * 0.28);
      bm.coreMat.emissiveIntensity = 0.62 + pulse * 1.45;
    });

    // Sanctuary Harbour
    const sSample = sim.sample(sanctuary.x, sanctuary.z);
    this.sanctuaryGroup.position.set(sanctuary.x, sSample.height + 0.09, sanctuary.z);
    this.sanctuaryGroup.rotation.z = Math.sin(this.time * 1.4) * 0.04;
    this.sancPetals.rotation.y = this.time * 0.65;
    const spulse = 1 + Math.sin(this.time * 3.8) * 0.05;
    this.sanctuaryGroup.scale.set(spulse, 1, spulse);
    this.sanctuaryGroup.visible = mode !== 'MENU';
    this.sanctuaryLight.visible = mode !== 'MENU';
    this.sanctuaryLight.position.set(sanctuary.x, 1.9, sanctuary.z);

    // Pearls, soft contact ripples & luminous wake ribbons
    let primaryPearl = null;
    for (let i = 0; i < Math.max(this.pearlMeshes.length, pearls.length); i++) {
      const entry = this._ensurePearl(i);
      const p = pearls[i];
      if (!p || !p.active) {
        entry.mesh.visible = false;
        entry.contactRipple.visible = false;
        entry.trailLine.visible = false;
        continue;
      }
      if (!primaryPearl) primaryPearl = p;

      const w = sim.sample(p.x, p.z);
      const py = typeof p.y === 'number' ? p.y : w.height + 0.34;
      entry.mesh.visible = true;
      entry.mesh.position.set(p.x, py, p.z);
      this._normal.set(-w.gradX * 0.55, 1, -w.gradZ * 0.55).normalize();
      this._quat.setFromUnitVectors(this._up, this._normal);
      entry.mesh.quaternion.copy(this._quat);

      // Water-surface contact ripple ring gently hugs the wave height right beneath the pearl
      entry.contactRipple.visible = true;
      entry.contactRipple.position.set(p.x, w.height + 0.045, p.z);
      entry.contactRipple.quaternion.copy(this._quat);
      const rScale = 0.88 + Math.sin(this.time * 3.4 + i) * 0.08;
      entry.contactRipple.scale.set(rScale, 1, rScale);

      const blink = p.grace > 0 && p.grace < 2.2 && Math.sin(this.time * 22) > 0;
      const isBoosted = p.boostTimer > 0 || feverActive;
      if (isBoosted || blink) {
        entry.coreMat.emissive.setHex(blink ? 0xffffff : 0xffbe2e);
        entry.coreMat.emissiveIntensity = 0.9;
        entry.trailMat.color.setHex(0xffe066);
      } else {
        entry.coreMat.emissive.setHex(this.skin.emissive);
        entry.coreMat.emissiveIntensity = this.skin.emissiveIntensity;
        entry.trailMat.color.setHex(this.skin.trailColor);
      }

      if (p.trail && p.trail.length >= 2) {
        entry.trailLine.visible = true;
        for (let k = 0; k < TRAIL_POINTS; k++) {
          const pt = p.trail[Math.min(k, p.trail.length - 1)];
          entry.trailPositions[k * 3] = pt.x;
          entry.trailPositions[k * 3 + 1] = pt.y - 0.16;
          entry.trailPositions[k * 3 + 2] = pt.z;
        }
        entry.trailGeo.attributes.position.needsUpdate = true;
      } else {
        entry.trailLine.visible = false;
      }
    }

    if (primaryPearl) {
      this.pearlLight.visible = true;
      this.pearlLight.position.set(primaryPearl.x, (primaryPearl.y || 0.35) + 1.25, primaryPearl.z);
    } else {
      this.pearlLight.visible = false;
    }

    // Coral Sea-Mines
    for (let i = 0; i < Math.max(this.mineMeshes.length, mines.length); i++) {
      const entry = this._ensureMine(i);
      const m = mines[i];
      if (!m || !m.active) {
        entry.group.visible = false;
        entry.dangerRing.visible = false;
        continue;
      }
      const w = sim.sample(m.x, m.z);
      const my = typeof m.y === 'number' ? m.y : w.height + 0.3;
      entry.group.visible = true;
      entry.group.position.set(m.x, my, m.z);
      entry.group.rotation.y += dt * (feverActive ? 2.8 : 0.85);
      entry.group.rotation.x = Math.sin(this.time * 2.6 + i) * 0.15;

      entry.dangerRing.visible = true;
      entry.dangerRing.position.set(m.x, w.height + 0.06, m.z);
      const dPulse = 1 + Math.sin(this.time * 5 + i * 2) * 0.08;
      entry.dangerRing.scale.set(dPulse, dPulse, 1);

      if (feverActive) {
        entry.coreMat.color.setHex(0xffd15c);
        entry.coreMat.emissive.setHex(0xffb700);
        entry.spikeMat.color.setHex(0xffe999);
        entry.spikeMat.emissive.setHex(0xffc436);
        entry.dangerMat.color.setHex(0xffdf6b);
      } else {
        entry.coreMat.color.setHex(0x221424);
        entry.coreMat.emissive.setHex(0xff2b55);
        entry.spikeMat.color.setHex(0xff4668);
        entry.spikeMat.emissive.setHex(0xff244e);
        entry.dangerMat.color.setHex(0xff4264);
      }
    }

    // 3D 5-Point Golden Starfish
    for (let i = 0; i < Math.max(this.starMeshes.length, stars.length); i++) {
      const entry = this._ensureStar(i);
      const st = stars[i];
      if (!st || !st.active) {
        entry.mesh.visible = false;
        continue;
      }
      const w = sim.sample(st.x, st.z);
      entry.mesh.visible = true;
      entry.mesh.position.set(st.x, w.height + 0.42 + Math.sin(this.time * 3.4 + i) * 0.09, st.z);
      entry.mesh.rotation.z = this.time * 1.45 + i;
      entry.mesh.rotation.x = Math.PI / 2 + Math.sin(this.time * 2.1 + i) * 0.22;
    }

    // Hold-to-charge ring + delicate directional aim chevrons
    if (chargeInfo && chargeInfo.active) {
      const cw = sim.sample(chargeInfo.x, chargeInfo.z);
      this.chargeRing.visible = true;
      this.chargeRing.position.set(chargeInfo.x, cw.height + 0.14, chargeInfo.z);
      this.chargeRing.scale.set(chargeInfo.maxR * 0.42, chargeInfo.maxR * 0.42, 1);
      this.chargeMat.opacity = 0.24 + chargeInfo.ratio * 0.48;
      this.chargeMat.color.setHex(chargeInfo.ratio > 0.58 ? 0xffe07d : 0x9cfdf7);

      const targets = chargeInfo.targets || [];
      for (let i = 0; i < this.aimArrows.length; i++) {
        const arr = this.aimArrows[i];
        const tgt = targets[i];
        if (!tgt) {
          arr.group.visible = false;
          continue;
        }
        const tw = sim.sample(tgt.x, tgt.z);
        arr.group.visible = true;
        arr.group.position.set(tgt.x, tw.height + 0.28, tgt.z);
        arr.group.rotation.y = Math.atan2(-tgt.dx, -tgt.dz);
        arr.shaft.scale.set(1, tgt.len, 1);
        arr.shaft.position.z = -tgt.len * 0.5;
        arr.tip.position.z = -tgt.len - 0.18;
        arr.mat.color.setHex(tgt.isMine ? 0xff6b82 : 0xffe68a);
        arr.mat.opacity = 0.55 + chargeInfo.ratio * 0.38;
      }
    } else {
      this.chargeRing.visible = false;
      for (const arr of this.aimArrows) arr.group.visible = false;
    }

    // Splash VFX droplets
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.mesh.visible = false; continue; }
      p.vy -= 13 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const ratio = p.life / p.maxLife;
      p.mat.opacity = ratio;
      p.mesh.scale.setScalar(0.45 + ratio * 0.7);
    }

    // Stream droplets
    for (const sp of this.streamParticles) {
      if (sp.life <= 0) continue;
      sp.life -= dt;
      if (sp.life <= 0) { sp.mesh.visible = false; continue; }
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.z += sp.vz * dt;
      const sw = sim.sample(sp.mesh.position.x, sp.mesh.position.z);
      sp.mesh.position.y = sw.height + 0.12;
      const ratio = sp.life / sp.maxLife;
      sp.mat.opacity = ratio * 0.48;
      sp.mesh.scale.setScalar(0.5 + ratio * 0.5);
    }

    // Expanding surface ripple rings
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) { r.mesh.visible = false; continue; }
      const prog = 1 - r.life / r.maxLife;
      const s = 0.42 + prog * r.maxScale;
      r.mesh.scale.set(s, s, 1);
      r.mat.opacity = (1 - prog) * 0.65;
    }

    const swayX = mode === 'MENU' ? Math.sin(this.time * 0.35) * 0.7 : 0;
    let sx = 0;
    let sz = 0;
    if (this.shakeAmount > 0.002) {
      sx = (Math.random() - 0.5) * this.shakeAmount;
      sz = (Math.random() - 0.5) * this.shakeAmount;
      this.shakeAmount *= Math.pow(0.015, dt);
    } else {
      this.shakeAmount = 0;
    }
    this.camera.position.set(swayX + sx, 19.2, 5.1 + sz);
    this.camera.lookAt(0, -0.35, 0.2);

    this.dust.rotation.y = this.time * 0.02;
    this.renderer.render(this.scene, this.camera);
  }
}
