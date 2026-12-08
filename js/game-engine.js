/* Reusable Three.js 3D WebGL Game Engine for All 40 UZ BATTLE GAMES */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MAP_BY_ID, SHOP_ITEMS, ACHIEVEMENTS } from './games.js';
import { createCharacterRig, animateCharacterRig, createVehicleRig } from './player.js';
import { GameControls } from './controls.js';
import { InventorySystem } from './inventory.js';
import { BattleSystem } from './battle-system.js';
import { soundEngine } from './audio.js';
import { recordMatchResult, saveState } from './storage.js';

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

function detectSoftwareGl() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function makeGroundHeightFn(mapId, mode) {
  return (x, z) => {
    if (mode === 'maze' || mode === 'paint_arena') return 0;
    if (mapId === 'katta_shahar') {
      return Math.sin(x * 0.025) * Math.cos(z * 0.025) * 0.15;
    }
    if (mapId === 'chol_maydoni') {
      return Math.sin(x * 0.045) * 1.8 + Math.cos(z * 0.038) * 1.4 + Math.sin((x + z) * 0.02) * 1.1;
    }
    if (mapId === 'togli_hudud') {
      const r = Math.hypot(x, z);
      const ridge = r > 75 ? (r - 75) * 0.14 : 0;
      return Math.sin(x * 0.05) * 2.1 + Math.cos(z * 0.045) * 2.0 + ridge;
    }
    if (mapId === 'tropik_ormon') {
      const riverDip = Math.exp(-Math.pow((x - Math.sin(z * 0.03) * 18) / 10, 2)) * -1.4;
      return Math.sin(x * 0.04) * 1.1 + Math.cos(z * 0.04) * 1.1 + riverDip;
    }
    // Yashil Orol
    const dist = Math.hypot(x, z);
    const islandDrop = dist > 125 ? -(dist - 125) * 0.18 : 0;
    return Math.sin(x * 0.038) * 1.4 + Math.cos(z * 0.042) * 1.2 + islandDrop;
  };
}

function createProceduralGroundTexture(mapCfg, isToy) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const baseHex = '#' + new THREE.Color(isToy ? 0x4ade80 : mapCfg.groundColor).getHexString();
  const accHex = '#' + new THREE.Color(isToy ? 0x22c55e : mapCfg.accentColor).getHexString();
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = accHex;
  for (let i = 0; i < 360; i++) {
    const px = (i * 73) % 256;
    const py = (i * 137) % 256;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(px, py, 6, 6);
  }
  ctx.globalAlpha = 0.14;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  for (let g = 0; g <= 256; g += 64) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(256, g);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  return tex;
}

export class GameEngine {
  constructor(state, gameConfig, { onExit }) {
    this.state = state;
    this.config = gameConfig;
    this.onExit = onExit;

    this.stage = document.getElementById('game-stage');
    this.canvasHost = document.getElementById('game-canvas-host');
    this.loadingOverlay = document.getElementById('game-loading-overlay');
    this.hud = document.getElementById('game-hud');
    this.pauseModal = document.getElementById('pause-modal');
    this.inventoryModal = document.getElementById('inventory-modal');
    this.resultModal = document.getElementById('result-modal');

    this.isSoftwareGl = detectSoftwareGl();
    this.disposed = false;
    this.running = false;
    this.paused = false;
    this.ended = false;
    this.spectating = false;
    this.firstPerson = gameConfig.mode === 'sniper';
    this.frameId = 0;

    this.elapsed = 0;
    this.timeLeft = gameConfig.duration;
    this.fireCooldown = 0;
    this.inVehicle = false;
    this.vehicle = null;
    this.vehiclePos = new THREE.Vector3(6, 0, 6);
    this.vehicleYaw = 0;
    this.vehicleSpeed = 0;

    this.colliders = [];
    this.weatherParticles = null;
    this.disposables = [];

    this.setupBrief();
    this.initScene();
  }

  setupBrief() {
    this.stage.classList.remove('hidden');
    this.loadingOverlay.classList.remove('hidden');
    this.hud.classList.add('hidden');
    this.pauseModal.classList.add('hidden');
    this.inventoryModal.classList.add('hidden');
    this.resultModal.classList.add('hidden');

    const mapCfg = MAP_BY_ID[this.config.mapId];
    document.getElementById('brief-meta').textContent =
      `${this.config.ageGroup} yosh · ${this.config.genre} · Xarita: ${mapCfg.name} · Qiyinlik: ${this.config.difficulty}`;
    document.getElementById('brief-title').textContent = this.config.title;
    document.getElementById('brief-objective').textContent = this.config.objectiveText;
    document.getElementById('hud-game-name').textContent = this.config.title;
    document.getElementById('hud-objective').textContent = this.config.objectiveText;

    const startBtn = document.getElementById('start-match-btn');
    const cancelBtn = document.getElementById('cancel-match-btn');

    const onStart = () => {
      soundEngine.playSuccess();
      this.loadingOverlay.classList.add('hidden');
      this.hud.classList.remove('hidden');
      this.running = true;
      this.paused = false;
    };
    const onCancel = () => {
      soundEngine.playClick();
      this.destroy();
      this.onExit();
    };

    startBtn.onclick = onStart;
    cancelBtn.onclick = onCancel;
  }

  initScene() {
    const mapCfg = MAP_BY_ID[this.config.mapId];
    const isToy = this.config.ageGroup === '3-5';
    const isNight = this.config.weather === 'night';
    const isSunset = this.config.weather === 'sunset' || this.state.profile.equipped.theme === 'theme_golden';

    this.groundHeightAt = makeGroundHeightFn(this.config.mapId, this.config.mode);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.state.settings.graphics !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = isNight ? 0.9 : 1.1;

    const maxDpr = this.state.settings.graphics === 'high' ? 2 : 1.4;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, maxDpr));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.state.settings.graphics === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.canvasHost.innerHTML = '';
    this.canvasHost.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyHex = isNight ? 0x0b1020 : isSunset ? 0xe07a3d : isToy ? 0x67d3f7 : mapCfg.skyColor;
    const fogHex = isNight ? 0x0e1629 : isSunset ? 0xd98352 : isToy ? 0x99e2fa : mapCfg.fogColor;
    this.scene.background = new THREE.Color(skyHex);
    this.scene.fog = new THREE.FogExp2(fogHex, this.config.weather === 'sandstorm' ? 0.014 : mapCfg.fogDensity);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.15, 420);

    // 3-Point Outdoor Lighting
    this.sunLight = new THREE.DirectionalLight(isNight ? 0x7dd3fc : isSunset ? 0xffb36b : 0xfff3d6, isNight ? 0.85 : 1.65);
    this.sunLight.position.set(60, 85, 45);
    if (this.renderer.shadowMap.enabled) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      const d = 75;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(skyHex, mapCfg.groundColor, isNight ? 0.55 : 0.85);
    this.scene.add(this.hemiLight);

    // Terrain Mesh (extended beyond playable bounds)
    const segs = this.isSoftwareGl || this.state.settings.graphics === 'low' ? 48 : 80;
    const terrainGeo = new THREE.PlaneGeometry(380, 380, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      posAttr.setY(i, this.groundHeightAt(vx, vz));
    }
    terrainGeo.computeVertexNormals();

    const groundTex = createProceduralGroundTexture(mapCfg, isToy);
    groundTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const terrainMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.88,
      metalness: 0.04,
    });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);
    this.disposables.push(terrainGeo, terrainMat, groundTex);

    // Ocean / River Plane for Island & Jungle maps
    if (mapCfg.waterLevel > -10) {
      const waterGeo = new THREE.PlaneGeometry(460, 460);
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        roughness: 0.18,
        metalness: 0.35,
        transparent: true,
        opacity: 0.82,
      });
      const water = new THREE.Mesh(waterGeo, waterMat);
      water.position.y = mapCfg.waterLevel;
      this.scene.add(water);
      this.disposables.push(waterGeo, waterMat);
    }

    this.buildMapStructuresAndFoliage(mapCfg, isToy);
    this.buildWeatherEffects();

    // Player Rig (equipped shop skin + outfit)
    const equippedSkin = SHOP_ITEMS.find((i) => i.id === this.state.profile.equipped.skin);
    const equippedOutfit = SHOP_ITEMS.find((i) => i.id === this.state.profile.equipped.outfit);

    this.playerRig = createCharacterRig({
      primaryColor: equippedSkin?.color || 0x3b82f6,
      accentColor: equippedOutfit?.accent || 0xf97316,
      visorColor: 0x38bdf8,
      toyStyle: isToy,
      weaponStyle: this.config.weaponStyle,
    });
    const startY = this.groundHeightAt(0, 0);
    this.playerRig.root.position.set(0, startY, 0);
    this.scene.add(this.playerRig.root);

    this.playerState = {
      position: this.playerRig.root.position,
      velocityY: 0,
      grounded: true,
      hp: 100,
      maxHp: 100,
      armor: isToy ? 0 : 50,
      stamina: 100,
      inventory: new InventorySystem(this.config),
    };

    // Optional Vehicle
    if (this.config.vehicleEnabled) {
      const eqVeh = SHOP_ITEMS.find((i) => i.id === this.state.profile.equipped.vehicle);
      this.vehicle = createVehicleRig(eqVeh?.color || 0x4d7c0f);
      this.vehiclePos.set(7, this.groundHeightAt(7, 7), 7);
      this.vehicle.group.position.copy(this.vehiclePos);
      this.scene.add(this.vehicle.group);
    }

    // Battle System (AI, Loot, Safe Zone, Objectives)
    this.battle = new BattleSystem(this.scene, this.config, this.groundHeightAt, this.colliders);

    // Controls
    this.controls = new GameControls(this.renderer.domElement, this.state, {
      isPaused: () => this.paused || !this.running || this.ended,
      onToggleInventory: () => this.toggleInventory(),
      onEscape: () => this.togglePause(),
      onInteract: () => this.handleInteract(),
      onReload: () => {
        if (this.playerState.inventory.startReload()) {
          this.showToast("Qayta o'qlanmoqda...");
        }
      },
      onToggleCamera: () => {
        this.firstPerson = !this.firstPerson;
        this.playerRig.root.visible = !this.firstPerson && !this.inVehicle;
        this.showToast(this.firstPerson ? '1-shaxs kamerasi' : '3-shaxs kamerasi');
      },
      onEmote: () => {
        this.playerRig.emoteTimer = 1.6;
        soundEngine.playSuccess();
        this.showToast('Emote!');
      },
      onWeaponSlot: (idx) => {
        this.playerState.inventory.switchWeapon(idx);
      },
    });

    this.bindHudButtons();
    this.onResizeBound = () => this.handleResize();
    window.addEventListener('resize', this.onResizeBound);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.clock = new THREE.Clock();
    this.startLoop();
  }

  buildMapStructuresAndFoliage(mapCfg, isToy) {
    // 1. Maze walls if maze mode
    if (this.config.mode === 'maze') {
      const wallColors = [0x38bdf8, 0xfbbf24, 0x34d399, 0xf472b6, 0xa78bfa];
      for (let i = 0; i < 20; i++) {
        const angle = (i / 20) * Math.PI * 2;
        const r = 18 + (i % 3) * 16;
        const w = i % 2 === 0 ? 14 : 3;
        const d = i % 2 === 0 ? 3 : 14;
        const wallGeo = new THREE.BoxGeometry(w, 3.6, d);
        const wallMat = new THREE.MeshStandardMaterial({
          color: wallColors[i % wallColors.length],
          roughness: 0.45,
        });
        const wall = new THREE.Mesh(wallGeo, wallMat);
        const wx = Math.cos(angle) * r;
        const wz = Math.sin(angle) * r;
        wall.position.set(wx, 1.8, wz);
        this.scene.add(wall);
        this.colliders.push({ x: wx, z: wz, hw: w * 0.5 + 0.5, hd: d * 0.5 + 0.5 });
        this.disposables.push(wallGeo, wallMat);
      }
    }

    // 2. Composite Buildings / Watchtowers / Containers (3+ parts each)
    const structCount = this.config.mapId === 'katta_shahar' ? 18 : 10;
    const wallColor = this.config.mapId === 'katta_shahar' ? 0x475569 : this.config.mapId === 'chol_maydoni' ? 0xb47b48 : 0x64748b;
    const roofColor = isToy ? 0xf97316 : 0x1e293b;

    const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.8, metalness: 0.15 });
    const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.4, metalness: 0.45 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.5 });
    this.disposables.push(wallMat, roofMat, trimMat);

    for (let i = 0; i < structCount; i++) {
      const ang = (i / structCount) * Math.PI * 2 + 0.4;
      const dist = 24 + ((i * 23) % 72);
      const bx = Math.cos(ang) * dist;
      const bz = Math.sin(ang) * dist;
      const by = this.groundHeightAt(bx, bz);

      const width = this.config.mapId === 'katta_shahar' ? 7 + (i % 3) * 3 : 5 + (i % 2) * 2;
      const depth = this.config.mapId === 'katta_shahar' ? 7 + ((i + 1) % 3) * 3 : 5;
      const height = this.config.mapId === 'katta_shahar' ? 8 + (i % 4) * 4 : 4.5 + (i % 3) * 2.5;

      const group = new THREE.Group();
      const bodyGeo = new THREE.BoxGeometry(width, height, depth);
      const body = new THREE.Mesh(bodyGeo, wallMat);
      body.position.y = height * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;

      const roofGeo = new THREE.BoxGeometry(width + 0.6, 0.5, depth + 0.6);
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.y = height + 0.25;

      const trimGeo = new THREE.BoxGeometry(width + 0.2, 0.3, depth + 0.2);
      const trim = new THREE.Mesh(trimGeo, trimMat);
      trim.position.y = height * 0.72;

      group.add(body, roof, trim);
      group.position.set(bx, by, bz);
      this.scene.add(group);
      this.colliders.push({ x: bx, z: bz, hw: width * 0.5 + 0.5, hd: depth * 0.5 + 0.5 });
      this.disposables.push(bodyGeo, roofGeo, trimGeo);
    }

    // 3. Instanced Trees & Rocks (Natural outer perimeter + cover)
    const treeCount = this.config.mapId === 'katta_shahar' ? 28 : 90;
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
    const crownGeo = isToy ? new THREE.SphereGeometry(1.8, 10, 8) : new THREE.ConeGeometry(1.9, 4.4, 8);
    const crownColor = this.config.mapId === 'chol_maydoni' ? 0x65a30d : this.config.mapId === 'togli_hudud' ? 0x166534 : 0x22c55e;
    const crownMat = new THREE.MeshStandardMaterial({ color: crownColor, roughness: 0.75 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < treeCount; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const dist = 18 + (i / treeCount) * 120;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      const ty = this.groundHeightAt(tx, tz);
      const scale = 0.85 + (i % 5) * 0.14;

      dummy.position.set(tx, ty + 1.6 * scale, tz);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, ty + 4.4 * scale, tz);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);
      color.setHex(crownColor).offsetHSL(0, 0, ((i % 5) - 2) * 0.03);
      crowns.setColorAt(i, color);
    }
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    this.scene.add(trunks, crowns);
    this.disposables.push(trunkGeo, trunkMat, crownGeo, crownMat);

    // Rocks
    const rockCount = 45;
    const rockGeo = new THREE.DodecahedronGeometry(1.4, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    for (let i = 0; i < rockCount; i++) {
      const ang = (i * 1.9) % (Math.PI * 2);
      const dist = 16 + (i / rockCount) * 115;
      const rx = Math.cos(ang) * dist;
      const rz = Math.sin(ang) * dist;
      const ry = this.groundHeightAt(rx, rz);
      const s = 0.7 + (i % 4) * 0.45;
      dummy.position.set(rx, ry + s * 0.4, rz);
      dummy.rotation.set(i, i * 0.5, 0);
      dummy.scale.set(s * 1.2, s * 0.8, s);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.computeBoundingSphere();
    this.scene.add(rocks);
    this.disposables.push(rockGeo, rockMat);
  }

  buildWeatherEffects() {
    if (this.config.weather !== 'rain' && this.config.weather !== 'sandstorm' && this.config.weather !== 'dynamic') {
      return;
    }
    const count = this.isSoftwareGl ? 180 : 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 90;
      positions[i * 3 + 1] = Math.random() * 35;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: this.config.weather === 'sandstorm' ? 0xfbbf24 : 0xbae6fd,
      size: this.config.weather === 'sandstorm' ? 0.38 : 0.22,
      transparent: true,
      opacity: 0.65,
    });
    this.weatherParticles = new THREE.Points(geo, mat);
    this.scene.add(this.weatherParticles);
    this.disposables.push(geo, mat);
  }

  bindHudButtons() {
    document.getElementById('hud-pause-btn').onclick = () => this.togglePause();
    document.getElementById('hud-restart-btn').onclick = () => this.restartMatch();
    document.getElementById('hud-exit-btn').onclick = () => {
      soundEngine.playClick();
      this.destroy();
      this.onExit();
    };
    document.getElementById('hud-camera-btn').onclick = () => {
      this.firstPerson = !this.firstPerson;
      this.playerRig.root.visible = !this.firstPerson && !this.inVehicle;
    };
    document.getElementById('hud-emote-btn').onclick = () => {
      this.playerRig.emoteTimer = 1.6;
      soundEngine.playSuccess();
    };
    document.getElementById('hud-sound-btn').onclick = () => {
      this.state.settings.soundEnabled = !this.state.settings.soundEnabled;
      saveState(this.state);
      soundEngine.configure(this.state.settings);
      this.showToast(this.state.settings.soundEnabled ? 'Ovoz yoqildi' : "Ovoz o'chirildi");
    };
    document.getElementById('hud-fullscreen-btn').onclick = () => {
      if (!document.fullscreenElement) {
        this.stage.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    };
    document.getElementById('hud-inventory-btn').onclick = () => this.toggleInventory();
    document.getElementById('hud-reload-btn').onclick = () => this.playerState.inventory.startReload();
    document.getElementById('close-inventory-btn').onclick = () => this.toggleInventory();

    document.getElementById('resume-match-btn').onclick = () => this.togglePause();
    document.getElementById('pause-restart-btn').onclick = () => this.restartMatch();
    document.getElementById('pause-exit-btn').onclick = () => {
      this.destroy();
      this.onExit();
    };

    document.getElementById('result-replay-btn').onclick = () => this.restartMatch();
    document.getElementById('result-spectate-btn').onclick = () => {
      this.resultModal.classList.add('hidden');
      this.spectating = true;
      this.paused = false;
      this.showToast("Kuzatish rejimi faol");
    };
    document.getElementById('result-exit-btn').onclick = () => {
      this.destroy();
      this.onExit();
    };
  }

  togglePause() {
    if (this.ended || !this.running) return;
    this.paused = !this.paused;
    this.pauseModal.classList.toggle('hidden', !this.paused);
    if (this.paused && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  toggleInventory() {
    if (this.ended || !this.running) return;
    const isOpen = !this.inventoryModal.classList.contains('hidden');
    if (isOpen) {
      this.inventoryModal.classList.add('hidden');
      this.paused = false;
    } else {
      this.paused = true;
      if (document.pointerLockElement) document.exitPointerLock?.();
      const grid = document.getElementById('inventory-grid');
      const refresh = (msg) => {
        if (msg) this.showToast(msg);
        this.playerState.inventory.renderModal(grid, this.playerState, refresh);
      };
      refresh();
      this.inventoryModal.classList.remove('hidden');
    }
  }

  handleInteract() {
    if (!this.running || this.paused || this.ended) return;
    if (this.vehicle) {
      if (this.inVehicle) {
        this.inVehicle = false;
        this.playerRig.root.visible = !this.firstPerson;
        this.playerState.position.set(this.vehiclePos.x + 2.4, this.groundHeightAt(this.vehiclePos.x + 2.4, this.vehiclePos.z), this.vehiclePos.z);
        this.showToast('Mashinadan tushdingiz');
        return;
      }
      if (this.playerState.position.distanceTo(this.vehiclePos) < 4.5) {
        this.inVehicle = true;
        this.battle.droveVehicle = true;
        this.playerRig.root.visible = false;
        soundEngine.playPickup();
        this.showToast('Mashinaga o\'tirdingiz! (W/S/A/D)');
      }
    }
  }

  showToast(text) {
    const toast = document.getElementById('hud-toast');
    toast.textContent = text;
    toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => toast.classList.add('hidden'), 1800);
  }

  showHitMarker() {
    const hm = document.getElementById('hud-hitmarker');
    hm.classList.remove('hidden');
    clearTimeout(this.hmTimer);
    this.hmTimer = window.setTimeout(() => hm.classList.add('hidden'), 130);
  }

  startLoop() {
    const afterDraw = (cb) => {
      const gl = this.renderer.getContext();
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.clock.getDelta());

      if (this.running && !this.paused) {
        this.updateSimulation(dt);
      }
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) afterDraw(tick);
      else this.frameId = requestAnimationFrame(tick);
    };

    tick();
  }

  updateSimulation(dt) {
    this.elapsed += dt;
    if (!this.ended) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
    }

    const input = this.controls.getInputState();

    // Dynamic day-night weather rotation
    if (this.config.weather === 'dynamic') {
      const cycle = Math.sin(this.elapsed * 0.08);
      this.sunLight.intensity = 1.15 + cycle * 0.55;
      this.sunLight.position.x = Math.cos(this.elapsed * 0.08) * 70;
    }

    // Weather particles
    if (this.weatherParticles) {
      const attr = this.weatherParticles.geometry.attributes.position;
      const isSand = this.config.weather === 'sandstorm';
      for (let i = 0; i < attr.count; i++) {
        let px = attr.getX(i);
        let py = attr.getY(i);
        if (isSand) {
          px += dt * 18;
          if (px > 45) px = -45;
          attr.setX(i, px);
        } else {
          py -= dt * 24;
          if (py < 0) py = 35;
          attr.setY(i, py);
        }
      }
      attr.needsUpdate = true;
      this.weatherParticles.position.set(this.playerState.position.x, 0, this.playerState.position.z);
    }

    if (this.spectating) {
      const orbitA = this.elapsed * 0.35;
      this.camera.position.set(Math.cos(orbitA) * 32, 22, Math.sin(orbitA) * 32);
      this.camera.lookAt(0, 2, 0);
      return;
    }

    // Movement: Vehicle vs On-Foot
    let moveSpeed = 0;
    if (this.inVehicle && this.vehicle) {
      const accel = input.forward * 22;
      this.vehicleSpeed = THREE.MathUtils.damp(this.vehicleSpeed, accel, 3.2, dt);
      this.vehicleYaw -= input.strafe * dt * (Math.abs(this.vehicleSpeed) > 0.5 ? 2.1 : 0.7);
      const vx = Math.sin(this.vehicleYaw) * this.vehicleSpeed * dt;
      const vz = Math.cos(this.vehicleYaw) * this.vehicleSpeed * dt;
      this.vehiclePos.x = THREE.MathUtils.clamp(this.vehiclePos.x + vx, -128, 128);
      this.vehiclePos.z = THREE.MathUtils.clamp(this.vehiclePos.z + vz, -128, 128);
      this.vehiclePos.y = this.groundHeightAt(this.vehiclePos.x, this.vehiclePos.z);

      this.vehicle.group.position.copy(this.vehiclePos);
      this.vehicle.group.rotation.y = this.vehicleYaw;
      this.vehicle.wheels.forEach((w) => {
        w.rotation.x += this.vehicleSpeed * dt * 1.4;
      });

      this.playerState.position.copy(this.vehiclePos);
      if (Math.abs(this.vehicleSpeed) > 2) soundEngine.playVehiclePulse();
    } else {
      const sprinting = input.sprint && this.playerState.stamina > 2 && input.forward > 0.1;
      const baseSpeed = input.crouch ? 4.4 : sprinting ? 12.2 : 7.8;

      if (sprinting) {
        this.playerState.stamina = Math.max(0, this.playerState.stamina - dt * 22);
      } else {
        this.playerState.stamina = Math.min(100, this.playerState.stamina + dt * 16);
      }

      _fwd.set(Math.sin(input.yaw), 0, Math.cos(input.yaw));
      _right.set(-Math.cos(input.yaw), 0, Math.sin(input.yaw));

      const moveX = _fwd.x * input.forward + _right.x * input.strafe;
      const moveZ = _fwd.z * input.forward + _right.z * input.strafe;
      const mag = Math.hypot(moveX, moveZ);

      if (mag > 0.05) {
        const nx = moveX / mag;
        const nz = moveZ / mag;
        moveSpeed = baseSpeed * Math.min(1, mag);

        let nextX = THREE.MathUtils.clamp(this.playerState.position.x + nx * moveSpeed * dt, -128, 128);
        let nextZ = THREE.MathUtils.clamp(this.playerState.position.z + nz * moveSpeed * dt, -128, 128);

        // AABB Building Collision Pushback
        for (const c of this.colliders) {
          if (Math.abs(nextX - c.x) < c.hw && Math.abs(nextZ - c.z) < c.hd) {
            const overlapX = c.hw - Math.abs(nextX - c.x);
            const overlapZ = c.hd - Math.abs(nextZ - c.z);
            if (overlapX < overlapZ) {
              nextX += nextX > c.x ? overlapX : -overlapX;
            } else {
              nextZ += nextZ > c.z ? overlapZ : -overlapZ;
            }
          }
        }

        this.playerState.position.x = nextX;
        this.playerState.position.z = nextZ;
        if (this.playerState.grounded) {
          soundEngine.playFootstep(sprinting);
        }
      }

      // Gravity & Jumping
      const floorY = this.groundHeightAt(this.playerState.position.x, this.playerState.position.z);
      if (input.jump && this.playerState.grounded) {
        this.playerState.velocityY = this.config.ageGroup === '3-5' ? 10.5 : 8.8;
        this.playerState.grounded = false;
        soundEngine.playJump();
      }

      this.playerState.velocityY -= 22 * dt;
      this.playerState.position.y += this.playerState.velocityY * dt;
      if (this.playerState.position.y <= floorY) {
        this.playerState.position.y = floorY;
        this.playerState.velocityY = 0;
        this.playerState.grounded = true;
      }

      this.playerRig.root.rotation.y = input.yaw;
      animateCharacterRig(this.playerRig, {
        speed: moveSpeed,
        crouching: input.crouch,
        grounded: this.playerState.grounded,
        dt,
      });
    }

    // Weapon update & Firing
    this.playerState.inventory.update(dt);
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);

    if (input.firing && !this.inVehicle && this.fireCooldown <= 0 && !this.ended) {
      const w = this.playerState.inventory.activeWeapon;
      if (this.playerState.inventory.canFire() && this.playerState.inventory.consumeAmmo()) {
        this.fireCooldown = w.fireInterval;
        soundEngine.playShot(w.style);

        const eqFx = SHOP_ITEMS.find((i) => i.id === this.state.profile.equipped.fx);
        const boltColor = w.style === 'toy' ? 0x38bdf8 : eqFx?.color || 0xfbbf24;

        _rayDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
        _rayOrigin.copy(this.playerState.position).add(new THREE.Vector3(0, 1.45, 0));

        this.battle.fireProjectile({
          origin: _rayOrigin,
          direction: _rayDir,
          ownerTeam: 'player',
          ownerId: 'player',
          color: boltColor,
          speed: w.style === 'sniper' ? 115 : w.style === 'toy' ? 34 : 68,
          damage: w.damage,
          isToy: w.style === 'toy',
        });
      }
    }

    // Battle System update
    this.battle.update(
      dt,
      this.elapsed,
      this.playerState,
      (msg) => this.showToast(msg),
      () => this.showHitMarker(),
    );

    // Camera Follow + ADS/Sniper FOV Smooth Damping
    const targetFov = input.aiming ? (this.config.weaponStyle === 'sniper' ? 28 : 48) : moveSpeed > 9 ? 74 : 68;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
      this.camera.updateProjectionMatrix();
    }

    const headH = this.inVehicle ? 2.1 : input.crouch ? 1.15 : 1.65;
    _camTarget.set(this.playerState.position.x, this.playerState.position.y + headH, this.playerState.position.z);

    if (this.firstPerson || (input.aiming && this.config.weaponStyle === 'sniper')) {
      _camPos.copy(_camTarget);
      const lookX = _camTarget.x + Math.sin(input.yaw) * Math.cos(input.pitch) * 20;
      const lookY = _camTarget.y + Math.sin(input.pitch) * 20;
      const lookZ = _camTarget.z + Math.cos(input.yaw) * Math.cos(input.pitch) * 20;
      this.camera.position.lerp(_camPos, 0.7);
      this.camera.lookAt(lookX, lookY, lookZ);
    } else {
      const dist = this.inVehicle ? 7.5 : 4.8;
      _camPos.set(
        _camTarget.x - Math.sin(input.yaw) * Math.cos(input.pitch) * dist,
        Math.max(this.groundHeightAt(_camTarget.x, _camTarget.z) + 0.6, _camTarget.y - Math.sin(input.pitch) * dist + 0.7),
        _camTarget.z - Math.cos(input.yaw) * Math.cos(input.pitch) * dist,
      );
      this.camera.position.lerp(_camPos, 1 - Math.exp(-14 * dt));
      const aheadX = _camTarget.x + Math.sin(input.yaw) * 14;
      const aheadY = _camTarget.y + Math.sin(input.pitch) * 10;
      const aheadZ = _camTarget.z + Math.cos(input.yaw) * 14;
      this.camera.lookAt(aheadX, aheadY, aheadZ);
    }

    // Vehicle Interact Prompt
    const promptEl = document.getElementById('hud-interact-prompt');
    if (this.vehicle && !this.inVehicle && this.playerState.position.distanceTo(this.vehiclePos) < 4.5) {
      promptEl.textContent = 'E — Transportga chiqish';
      promptEl.classList.remove('hidden');
    } else if (this.inVehicle) {
      promptEl.textContent = 'E — Transportdan tushish';
      promptEl.classList.remove('hidden');
    } else {
      promptEl.classList.add('hidden');
    }

    this.updateHud();
    this.checkWinLoss();
  }

  updateHud() {
    const mins = String(Math.floor(this.timeLeft / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.timeLeft % 60)).padStart(2, '0');
    document.getElementById('hud-timer').textContent = `${mins}:${secs}`;
    document.getElementById('hud-score').textContent = String(this.battle.score);

    const aliveCount = this.config.mode === 'br' || this.config.mode === 'friendly_br'
      ? this.battle.getRemainingEnemies()
      : Math.max(0, this.config.targetScore - this.battle.kills);
    document.getElementById('hud-alive').textContent = String(aliveCount);

    const hpPct = Math.round((this.playerState.hp / this.playerState.maxHp) * 100);
    document.getElementById('hud-hp-fill').style.width = `${hpPct}%`;
    document.getElementById('hud-hp-text').textContent = String(Math.ceil(this.playerState.hp));

    document.getElementById('hud-armor-row').style.display = this.config.ageGroup === '3-5' ? 'none' : 'grid';
    document.getElementById('hud-armor-fill').style.width = `${Math.round(this.playerState.armor)}%`;
    document.getElementById('hud-armor-text').textContent = String(Math.ceil(this.playerState.armor));

    document.getElementById('hud-stamina-fill').style.width = `${Math.round(this.playerState.stamina)}%`;
    document.getElementById('hud-stamina-text').textContent = String(Math.round(this.playerState.stamina));

    const w = this.playerState.inventory.activeWeapon;
    document.getElementById('hud-weapon-name').textContent = this.playerState.inventory.reloading
      ? `${w.name} (O'qlanmoqda...)`
      : w.name;
    document.getElementById('hud-weapon-ammo').textContent = w.style === 'toy'
      ? 'Cheksiz'
      : `${w.ammo} / ${w.reserve}`;

    // Draw Radar Minimap
    const radar = document.getElementById('hud-radar-canvas');
    const ctx = radar.getContext('2d');
    const size = radar.width;
    const cx = size / 2;
    const scale = size / 270;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(11, 14, 20, 0.88)';
    ctx.beginPath();
    ctx.arc(cx, cx, cx - 2, 0, Math.PI * 2);
    ctx.fill();

    if (this.battle.zoneEnabled) {
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cx, this.battle.zoneRadius * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Objectives & Bots
    for (const obj of this.battle.objectives) {
      if (!obj.active) continue;
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(cx + obj.x * scale - 2, cx + obj.z * scale - 2, 4, 4);
    }

    for (const bot of this.battle.bots) {
      if (!bot.alive) continue;
      ctx.fillStyle = bot.team === 'ally' ? '#38bdf8' : '#ef4444';
      ctx.beginPath();
      ctx.arc(cx + bot.rig.root.position.x * scale, cx + bot.rig.root.position.z * scale, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player dot
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(cx + this.playerState.position.x * scale, cx + this.playerState.position.z * scale, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  checkWinLoss() {
    if (this.ended) return;

    if (this.playerState.hp <= 0) {
      this.finishMatch(false, "Joningiz tugadi! Qayta urinib ko'ring.");
      return;
    }

    const brWin = (this.config.mode === 'br' || this.config.mode === 'friendly_br') && this.battle.getRemainingEnemies() === 0;
    const targetWin = this.battle.kills >= this.config.targetScore;
    const survivalTimerWin = this.config.mode === 'survival' && this.timeLeft <= 0 && this.playerState.hp > 0;

    if (brWin || targetWin || survivalTimerWin) {
      this.finishMatch(true, "Ajoyib natija! Barcha vazifalarni muvaffaqiyatli bajardingiz.");
      return;
    }

    if (this.timeLeft <= 0) {
      this.finishMatch(false, 'Ajratilgan vaqt tugadi.');
    }
  }

  finishMatch(won, reasonText) {
    this.ended = true;
    this.paused = true;
    if (document.pointerLockElement) document.exitPointerLock?.();

    if (won) soundEngine.playVictory();
    else soundEngine.playDefeat();

    const coinsEarned = won ? this.config.rewardCoins + Math.round(this.battle.score * 0.05) : Math.max(10, Math.round(this.battle.score * 0.04));

    const newAchievements = [];
    if (won) newAchievements.push('first_win');
    if (this.state.profile.gamesPlayed + 1 >= 5) newAchievements.push('veteran_5');
    if (this.battle.kills >= 10) newAchievements.push('sharpshooter');
    if (this.battle.score >= 500) newAchievements.push('collector');
    if (this.battle.droveVehicle) newAchievements.push('driver');
    if (won && this.config.genre === 'Battle Royale') newAchievements.push('br_champion');

    // Bonus coins for newly unlocked achievements
    let achBonus = 0;
    for (const id of newAchievements) {
      if (!this.state.profile.achievements.includes(id)) {
        const ach = ACHIEVEMENTS.find((a) => a.id === id);
        if (ach) achBonus += ach.reward;
      }
    }

    recordMatchResult(this.state, {
      gameId: this.config.id,
      won,
      score: this.battle.score,
      coinsEarned: coinsEarned + achBonus,
      newAchievements,
    });

    document.getElementById('result-kicker').textContent = this.config.title;
    const titleEl = document.getElementById('result-title');
    titleEl.textContent = won ? "G'alaba!" : "Mag'lubiyat";
    titleEl.style.color = won ? '#22c55e' : '#ef4444';
    document.getElementById('result-desc').textContent = reasonText;

    document.getElementById('result-stats').innerHTML = `
      <div class="stat-cell">
        <span class="stat-cell-label">To'plangan ball</span>
        <span class="stat-cell-val tabular-nums">${this.battle.score}</span>
      </div>
      <div class="stat-cell">
        <span class="stat-cell-label">Natija / Nishonlar</span>
        <span class="stat-cell-val tabular-nums">${this.battle.kills}</span>
      </div>
      <div class="stat-cell">
        <span class="stat-cell-label">Olingan tangalar</span>
        <span class="stat-cell-val tabular-nums" style="color:#f97316">+${coinsEarned + achBonus}</span>
      </div>
    `;

    const spectateBtn = document.getElementById('result-spectate-btn');
    spectateBtn.classList.toggle('hidden', won || this.config.genre !== 'Battle Royale');

    this.resultModal.classList.remove('hidden');
  }

  restartMatch() {
    soundEngine.playClick();
    const cfg = this.config;
    const st = this.state;
    const exitCb = this.onExit;
    this.destroy(false);
    // Relaunch fresh instance
    const nextEngine = new GameEngine(st, cfg, { onExit: exitCb });
    nextEngine.loadingOverlay.classList.add('hidden');
    nextEngine.hud.classList.remove('hidden');
    nextEngine.running = true;
    window.__activeGameEngine = nextEngine;
  }

  handleResize() {
    if (this.disposed) return;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  destroy(hideStage = true) {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    clearTimeout(this.toastTimer);
    clearTimeout(this.hmTimer);
    window.removeEventListener('resize', this.onResizeBound);
    this.controls?.dispose();
    this.battle?.dispose();
    this.disposables.forEach((d) => d.dispose?.());
    this.renderer?.dispose();
    if (hideStage) {
      this.stage.classList.add('hidden');
    }
  }
}
