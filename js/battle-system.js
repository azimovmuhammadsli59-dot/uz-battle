/* Battle Royale Safe Zone, AI Opponents, Loot Crates, Mode Objectives & Projectiles */
import * as THREE from 'three';
import { createCharacterRig, animateCharacterRig } from './player.js';
import { soundEngine } from './audio.js';

const _dir = new THREE.Vector3();
const _toTarget = new THREE.Vector3();

export class BattleSystem {
  constructor(scene, gameConfig, groundHeightAt, colliders) {
    this.scene = scene;
    this.config = gameConfig;
    this.groundHeightAt = groundHeightAt;
    this.colliders = colliders;

    this.bots = [];
    this.projectiles = [];
    this.lootCrates = [];
    this.objectives = [];
    this.paintPads = [];

    this.score = 0;
    this.kills = 0;
    this.teamScore = 0;
    this.enemyTeamScore = 0;
    this.droveVehicle = false;

    // Safe Zone
    this.zoneEnabled = Boolean(gameConfig.safeZone);
    this.zoneRadius = 112;
    this.zoneMinRadius = 16;
    this.zoneCenter = new THREE.Vector2(0, 0);
    this.zoneMesh = null;

    // Rising tide for Super Escape
    this.tideLevel = -4.5;
    this.tideMesh = null;

    this.spawnEnvironmentObjects();
  }

  spawnEnvironmentObjects() {
    if (this.zoneEnabled) {
      const geo = new THREE.CylinderGeometry(1, 1, 46, 48, 1, true);
      const mat = new THREE.MeshBasicMaterial({
        color: this.config.ageGroup === '3-5' ? 0x38bdf8 : 0x22c55e,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.zoneMesh = new THREE.Mesh(geo, mat);
      this.zoneMesh.position.set(0, 18, 0);
      this.zoneMesh.scale.set(this.zoneRadius, 1, this.zoneRadius);
      this.scene.add(this.zoneMesh);
    }

    if (this.config.mode === 'rising_tide') {
      const tideGeo = new THREE.PlaneGeometry(340, 340);
      tideGeo.rotateX(-Math.PI / 2);
      const tideMat = new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.72,
        roughness: 0.15,
        metalness: 0.2,
      });
      this.tideMesh = new THREE.Mesh(tideGeo, tideMat);
      this.tideMesh.position.y = this.tideLevel;
      this.scene.add(this.tideMesh);
    }

    // Spawn Loot Crates (Ammo, Medkit, Shield, Energy)
    const crateTypes = ['ammo', 'medkit', 'shield', 'energy'];
    const crateColors = {
      ammo: 0xf97316,
      medkit: 0x22c55e,
      shield: 0x38bdf8,
      energy: 0xfacc15,
    };
    const crateCount = this.config.ageGroup === '3-5' ? 8 : 16;

    for (let i = 0; i < crateCount; i++) {
      const angle = (i / crateCount) * Math.PI * 2 + 0.3;
      const dist = 16 + ((i * 19) % 72);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const y = this.groundHeightAt(x, z);
      const type = this.config.ageGroup === '3-5' ? 'energy' : crateTypes[i % crateTypes.length];

      const group = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.8, 1.1),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.35 }),
      );
      box.position.y = 0.4;
      box.castShadow = true;
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(1.16, 0.22, 1.16),
        new THREE.MeshStandardMaterial({
          color: crateColors[type],
          emissive: crateColors[type],
          emissiveIntensity: 0.6,
        }),
      );
      strip.position.y = 0.52;
      group.add(box, strip);
      group.position.set(x, y, z);
      this.scene.add(group);
      this.lootCrates.push({ mesh: group, type, active: true, respawn: 0 });
    }

    // Mode-specific objectives (stars, relics, chests, keys, beacons, paint pads)
    const collectModes = ['collect_race', 'adventure', 'maze', 'vehicle_explore', 'rising_tide', 'friendly_team', 'friendly_br', 'bumper_arena'];
    if (collectModes.includes(this.config.mode)) {
      const count = this.config.targetScore + 4;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + 0.15;
        const dist = this.config.mode === 'vehicle_explore' ? 34 + (i % 4) * 18 : 12 + ((i * 13) % 62);
        const x = Math.cos(angle) * dist;
        const z = Math.sin(angle) * dist;
        const y = this.groundHeightAt(x, z);

        const group = new THREE.Group();
        const isTower = this.config.mode === 'vehicle_explore' || this.config.mode === 'rising_tide';
        const gemColor = i % 2 === 0 ? 0xfbbf24 : 0x38bdf8;
        const orb = new THREE.Mesh(
          isTower ? new THREE.CylinderGeometry(0.65, 0.85, 3.2, 8) : new THREE.OctahedronGeometry(0.65, 0),
          new THREE.MeshStandardMaterial({
            color: gemColor,
            emissive: gemColor,
            emissiveIntensity: 0.65,
            roughness: 0.2,
            metalness: 0.5,
          }),
        );
        orb.position.y = isTower ? 1.6 : 1.1;
        group.add(orb);
        group.position.set(x, y, z);
        this.scene.add(group);
        this.objectives.push({ mesh: group, orb, active: true, x, z, radius: isTower ? 3.5 : 2.1 });
      }
    }

    // Paint Arena Pads
    if (this.config.mode === 'paint_arena') {
      const gridN = 4;
      for (let gx = 0; gx < gridN; gx++) {
        for (let gz = 0; gz < gridN; gz++) {
          const x = (gx - 1.5) * 18;
          const z = (gz - 1.5) * 18;
          const y = this.groundHeightAt(x, z) + 0.08;
          const pad = new THREE.Mesh(
            new THREE.CylinderGeometry(3.8, 3.8, 0.25, 20),
            new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }),
          );
          pad.position.set(x, y, z);
          this.scene.add(pad);
          this.paintPads.push({ mesh: pad, owner: 'none', x, z });
        }
      }
    }

    // Spawn AI Opponents (and teammates in team modes)
    this.spawnBots();
  }

  spawnBots() {
    const isTeam = this.config.mode === 'team' || this.config.mode === 'friendly_team';
    const isZombie = this.config.botBehavior === 'zombie';
    const isFriendly = this.config.ageGroup === '3-5';
    const count = this.config.aiCount;

    for (let i = 0; i < count; i++) {
      const team = isTeam && i < Math.floor(count / 2) ? 'ally' : 'enemy';
      const angle = (i / count) * Math.PI * 2 + 0.5;
      const dist = this.config.mode === 'sniper' ? 48 + (i % 4) * 14 : 26 + (i % 5) * 14;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const y = this.groundHeightAt(x, z);

      const rig = createCharacterRig({
        primaryColor: team === 'ally' ? 0x3b82f6 : isFriendly ? [0xfbbf24, 0xa855f7, 0x34d399][i % 3] : 0xdc2626,
        accentColor: team === 'ally' ? 0x1d4ed8 : 0x1e293b,
        visorColor: team === 'ally' ? 0x38bdf8 : 0xf97316,
        toyStyle: isFriendly,
        weaponStyle: this.config.weaponStyle,
        isZombie,
      });
      rig.root.position.set(x, y, z);
      this.scene.add(rig.root);

      this.bots.push({
        id: `bot_${i}`,
        name: team === 'ally' ? `Sherik-${i + 1}` : isZombie ? `Zombi-${i + 1}` : `AI-${i + 1}`,
        team,
        rig,
        hp: isZombie ? 80 : this.config.ageGroup === '16-20' ? 110 : 90,
        maxHp: 110,
        alive: true,
        speed: isZombie ? 6.2 : isFriendly ? 3.8 : 5.4,
        fireCooldown: 1 + Math.random() * 1.8,
        wanderAngle: Math.random() * Math.PI * 2,
        wanderTimer: 1 + Math.random() * 3,
        respawnTimer: 0,
      });
    }
  }

  fireProjectile({ origin, direction, ownerTeam, ownerId, color, speed = 58, damage = 25, isToy = false }) {
    const geo = isToy ? new THREE.SphereGeometry(0.24, 10, 8) : new THREE.SphereGeometry(0.12, 8, 6);
    const mat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      velocity: direction.clone().normalize().multiplyScalar(speed),
      ownerTeam,
      ownerId,
      damage,
      life: 1.9,
      isToy,
    });
  }

  update(dt, elapsed, playerState, onToast, onHitMarker) {
    // 1. Safe Zone shrinking
    if (this.zoneEnabled && this.zoneMesh) {
      const shrinkRate = this.config.ageGroup === '16-20' ? 0.55 : 0.42;
      this.zoneRadius = Math.max(this.zoneMinRadius, this.zoneRadius - dt * shrinkRate);
      this.zoneMesh.scale.set(this.zoneRadius, 1, this.zoneRadius);

      const distFromCenter = Math.hypot(
        playerState.position.x - this.zoneCenter.x,
        playerState.position.z - this.zoneCenter.y,
      );
      const zoneBanner = document.getElementById('hud-zone-banner');
      if (distFromCenter > this.zoneRadius) {
        zoneBanner.classList.remove('hidden');
        zoneBanner.textContent = 'Xavfsiz zona tashqarisidasiz! Markazga qayting!';
        if (this.config.ageGroup !== '3-5') {
          playerState.hp = Math.max(0, playerState.hp - dt * 6.5);
        }
      } else {
        zoneBanner.classList.add('hidden');
      }
    }

    // 2. Rising tide for Super Escape
    if (this.tideMesh) {
      this.tideLevel += dt * 0.045;
      this.tideMesh.position.y = this.tideLevel;
      if (playerState.position.y < this.tideLevel + 0.4) {
        playerState.hp = Math.max(0, playerState.hp - dt * 12);
      }
    }

    // 3. Loot crates pickup
    for (const crate of this.lootCrates) {
      if (!crate.active) {
        crate.respawn -= dt;
        if (crate.respawn <= 0) {
          crate.active = true;
          crate.mesh.visible = true;
        }
        continue;
      }
      crate.mesh.rotation.y += dt * 0.9;
      const dist = crate.mesh.position.distanceTo(playerState.position);
      if (dist < 2.3) {
        crate.active = false;
        crate.mesh.visible = false;
        crate.respawn = 18;
        const label = playerState.inventory.addSupply(crate.type);
        this.score += 25;
        onToast(label);
      }
    }

    // 4. Mode objectives pickup (stars, relics, maze keys, beacons)
    for (const obj of this.objectives) {
      if (!obj.active) continue;
      obj.orb.rotation.y += dt * 1.8;
      obj.orb.position.y += Math.sin(elapsed * 3 + obj.x) * 0.004;
      const dist = Math.hypot(playerState.position.x - obj.x, playerState.position.z - obj.z);
      if (dist < obj.radius) {
        obj.active = false;
        obj.mesh.visible = false;
        this.kills += 1;
        this.score += 100;
        soundEngine.playPickup();
        onToast(`Topildi! (${this.kills} / ${this.config.targetScore})`);
      }
    }

    // 5. Paint pads
    if (this.paintPads.length > 0) {
      for (const pad of this.paintPads) {
        const dist = Math.hypot(playerState.position.x - pad.x, playerState.position.z - pad.z);
        if (dist < 3.8 && pad.owner !== 'player') {
          pad.owner = 'player';
          pad.mesh.material.color.setHex(0x22c55e);
          this.kills += 1;
          this.score += 80;
          soundEngine.playPickup();
          onToast(`Hudud egallandi (${this.kills}/${this.config.targetScore})`);
        }
      }
    }

    // 6. AI Bots update
    const canRespawn = ['team', 'friendly_team', 'arena', 'zombie', 'paint_arena'].includes(this.config.mode);

    for (const bot of this.bots) {
      if (!bot.alive) {
        if (canRespawn && this.kills < this.config.targetScore) {
          bot.respawnTimer -= dt;
          if (bot.respawnTimer <= 0) {
            bot.alive = true;
            bot.hp = bot.maxHp;
            const ang = Math.random() * Math.PI * 2;
            const r = 34 + Math.random() * 35;
            const bx = Math.cos(ang) * r;
            const bz = Math.sin(ang) * r;
            bot.rig.root.position.set(bx, this.groundHeightAt(bx, bz), bz);
            bot.rig.root.visible = true;
          }
        }
        continue;
      }

      const pos = bot.rig.root.position;
      const distToPlayer = pos.distanceTo(playerState.position);

      // Move inside safe zone if outside
      const distFromZone = Math.hypot(pos.x, pos.z);
      if (this.zoneEnabled && distFromZone > this.zoneRadius - 6) {
        _toTarget.set(-pos.x, 0, -pos.z).normalize();
      } else if (bot.team === 'enemy' && (this.config.botBehavior === 'zombie' || distToPlayer < 45)) {
        _toTarget.subVectors(playerState.position, pos);
        _toTarget.y = 0;
        if (_toTarget.lengthSq() > 0.01) _toTarget.normalize();
        // Strafe if tactical/elite and at combat range
        if (this.config.botBehavior !== 'zombie' && distToPlayer < 16 && this.config.ageGroup !== '3-5') {
          _toTarget.set(-_toTarget.z, 0, _toTarget.x);
        }
      } else {
        bot.wanderTimer -= dt;
        if (bot.wanderTimer <= 0) {
          bot.wanderAngle += (Math.random() - 0.5) * 2.2;
          bot.wanderTimer = 1.5 + Math.random() * 2.5;
        }
        _toTarget.set(Math.cos(bot.wanderAngle), 0, Math.sin(bot.wanderAngle));
      }

      const step = bot.speed * dt;
      const nextX = THREE.MathUtils.clamp(pos.x + _toTarget.x * step, -125, 125);
      const nextZ = THREE.MathUtils.clamp(pos.z + _toTarget.z * step, -125, 125);
      pos.x = nextX;
      pos.z = nextZ;
      pos.y = this.groundHeightAt(pos.x, pos.z);

      if (_toTarget.lengthSq() > 0.001) {
        const targetYaw = Math.atan2(_toTarget.x, _toTarget.z);
        bot.rig.root.rotation.y = targetYaw;
      }
      animateCharacterRig(bot.rig, { speed: bot.speed, dt });

      // Bot attacking logic
      if (bot.team === 'enemy' && this.config.ageGroup !== '3-5') {
        if (this.config.botBehavior === 'zombie') {
          if (distToPlayer < 2.2) {
            bot.fireCooldown -= dt;
            if (bot.fireCooldown <= 0) {
              bot.fireCooldown = 1.0;
              this.damagePlayer(playerState, 12);
            }
          }
        } else if (distToPlayer < 48 && this.config.mode !== 'sniper') {
          bot.fireCooldown -= dt;
          if (bot.fireCooldown <= 0) {
            bot.fireCooldown = this.config.botBehavior === 'elite' ? 1.15 : 1.85;
            _dir.subVectors(playerState.position, pos);
            _dir.y += 0.25;
            // Slight inaccuracy so player can dodge
            _dir.x += (Math.random() - 0.5) * 3.5;
            _dir.z += (Math.random() - 0.5) * 3.5;
            this.fireProjectile({
              origin: new THREE.Vector3(pos.x, pos.y + 1.35, pos.z),
              direction: _dir,
              ownerTeam: 'enemy',
              ownerId: bot.id,
              color: 0xef4444,
              speed: 36,
              damage: this.config.botBehavior === 'elite' ? 11 : 7,
            });
          }
        }
      }

      // Friendly 3-5 tag bounce
      if (this.config.ageGroup === '3-5' && distToPlayer < 1.8 && this.config.mode === 'friendly_tag_arena') {
        bot.alive = false;
        bot.rig.root.visible = false;
        this.kills += 1;
        this.score += 100;
        soundEngine.playPickup();
        onToast(`Do'stona belgi! (${this.kills}/${this.config.targetScore})`);
      }
    }

    // 7. Projectiles update & collisions
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.velocity, dt);

      let remove = p.life <= 0;
      const groundY = this.groundHeightAt(p.mesh.position.x, p.mesh.position.z);
      if (p.mesh.position.y < groundY) remove = true;

      if (!remove && p.ownerTeam === 'player') {
        for (const bot of this.bots) {
          if (!bot.alive || bot.team === 'ally') continue;
          const bPos = bot.rig.root.position;
          const dx = p.mesh.position.x - bPos.x;
          const dz = p.mesh.position.z - bPos.z;
          const dy = p.mesh.position.y - (bPos.y + 1.0);
          if (dx * dx + dz * dz < 1.0 && Math.abs(dy) < 1.35) {
            remove = true;
            soundEngine.playHit();
            onHitMarker();

            if (this.config.ageGroup === '3-5') {
              // Friendly tag burst
              bot.rig.emoteTimer = 1.2;
              this.score += 40;
              if (this.config.mode === 'friendly_tag_arena') {
                bot.alive = false;
                bot.rig.root.visible = false;
                this.kills += 1;
                onToast(`To'xtatildi! (${this.kills}/${this.config.targetScore})`);
              }
            } else {
              bot.hp -= p.damage;
              if (bot.hp <= 0) {
                bot.alive = false;
                bot.rig.root.visible = false;
                bot.respawnTimer = 4.5;
                this.kills += 1;
                this.teamScore += 1;
                this.score += 120;
                onToast(`${bot.name} yengildi! (+120 ball)`);
              }
            }
            break;
          }
        }
      } else if (!remove && p.ownerTeam === 'enemy') {
        const dx = p.mesh.position.x - playerState.position.x;
        const dz = p.mesh.position.z - playerState.position.z;
        const dy = p.mesh.position.y - (playerState.position.y + 1.0);
        if (dx * dx + dz * dz < 0.85 && Math.abs(dy) < 1.2) {
          remove = true;
          this.damagePlayer(playerState, p.damage);
        }
      }

      if (remove) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  damagePlayer(playerState, amount) {
    if (this.config.ageGroup === '3-5') return;
    if (playerState.armor > 0) {
      const absorbed = Math.min(playerState.armor, amount * 0.65);
      playerState.armor -= absorbed;
      amount -= absorbed;
    }
    playerState.hp = Math.max(0, playerState.hp - amount);
  }

  getRemainingEnemies() {
    return this.bots.filter((b) => b.alive && b.team === 'enemy').length;
  }

  dispose() {
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
    }
    this.projectiles = [];
  }
}
