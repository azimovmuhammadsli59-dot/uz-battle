/* Tactical & Toy Inventory Management System (Weapons, Medkits, Shields, Relics) */
import { soundEngine } from './audio.js';

export class InventorySystem {
  constructor(gameConfig) {
    this.gameConfig = gameConfig;
    const isToy = gameConfig.weaponStyle === 'toy';
    const isFoam = gameConfig.weaponStyle === 'foam';
    const isSniper = gameConfig.weaponStyle === 'sniper';

    this.weapons = [
      {
        id: 'primary',
        name: gameConfig.weaponName,
        style: gameConfig.weaponStyle,
        damage: isToy ? 100 : isFoam ? 35 : isSniper ? 95 : 28,
        magSize: isToy ? 99 : isSniper ? 6 : isFoam ? 16 : 30,
        ammo: isToy ? 99 : isSniper ? 6 : isFoam ? 16 : 30,
        reserve: isToy ? 999 : isSniper ? 30 : 120,
        fireInterval: isToy ? 0.35 : isSniper ? 0.72 : isFoam ? 0.25 : 0.13,
        range: isSniper ? 170 : isToy ? 24 : 95,
      },
      {
        id: 'sidearm',
        name: isToy ? 'Yulduzcha Nuri' : isFoam ? 'Mini Purkagich' : 'Taktik To\'pponcha',
        style: gameConfig.weaponStyle,
        damage: isToy ? 100 : isFoam ? 28 : 22,
        magSize: 15,
        ammo: 15,
        reserve: 75,
        fireInterval: 0.26,
        range: 60,
      },
    ];

    this.activeWeaponIdx = 0;
    this.reloading = false;
    this.reloadTimer = 0;

    this.items = {
      medkit: isToy ? 0 : 2,
      shield: isToy ? 0 : 1,
      energy: 2,
      collectibles: 0,
    };
  }

  get activeWeapon() {
    return this.weapons[this.activeWeaponIdx];
  }

  switchWeapon(index) {
    if (index >= 0 && index < this.weapons.length && index !== this.activeWeaponIdx) {
      this.activeWeaponIdx = index;
      this.reloading = false;
      soundEngine.playClick();
      return true;
    }
    return false;
  }

  canFire() {
    if (this.reloading) return false;
    return this.activeWeapon.ammo > 0;
  }

  consumeAmmo() {
    const w = this.activeWeapon;
    if (w.style === 'toy') return true;
    if (w.ammo <= 0) return false;
    w.ammo -= 1;
    if (w.ammo === 0 && w.reserve > 0) {
      this.startReload();
    }
    return true;
  }

  startReload() {
    const w = this.activeWeapon;
    if (this.reloading || w.style === 'toy' || w.ammo >= w.magSize || w.reserve <= 0) {
      return false;
    }
    this.reloading = true;
    this.reloadTimer = 1.05;
    soundEngine.playReload();
    return true;
  }

  update(dt) {
    if (!this.reloading) return;
    this.reloadTimer -= dt;
    if (this.reloadTimer <= 0) {
      const w = this.activeWeapon;
      const needed = w.magSize - w.ammo;
      const take = Math.min(needed, w.reserve);
      w.ammo += take;
      w.reserve -= take;
      this.reloading = false;
    }
  }

  addSupply(type) {
    soundEngine.playPickup();
    if (type === 'ammo') {
      this.weapons[0].reserve += 30;
      this.weapons[1].reserve += 15;
      return '+30 O\'q-dori';
    }
    if (type === 'medkit') {
      this.items.medkit += 1;
      return '+1 Tibbiyot qutisi';
    }
    if (type === 'shield') {
      this.items.shield += 1;
      return '+1 Qalqon plitasi';
    }
    if (type === 'energy') {
      this.items.energy += 1;
      return '+1 Energiya';
    }
    this.items.collectibles += 1;
    return '+1 Nishon';
  }

  useConsumable(type, playerState) {
    if (type === 'medkit' && this.items.medkit > 0 && playerState.hp < playerState.maxHp) {
      this.items.medkit -= 1;
      playerState.hp = Math.min(playerState.maxHp, playerState.hp + 45);
      soundEngine.playPickup();
      return 'Jon tiklandi (+45)';
    }
    if (type === 'shield' && this.items.shield > 0 && playerState.armor < 100) {
      this.items.shield -= 1;
      playerState.armor = Math.min(100, playerState.armor + 50);
      soundEngine.playPickup();
      return 'Qalqon tiklandi (+50)';
    }
    if (type === 'energy' && this.items.energy > 0) {
      this.items.energy -= 1;
      playerState.stamina = 100;
      playerState.hp = Math.min(playerState.maxHp, playerState.hp + 15);
      soundEngine.playPickup();
      return 'Quvvat to\'ldirildi!';
    }
    return null;
  }

  renderModal(gridEl, playerState, onAfterUse) {
    gridEl.innerHTML = `
      ${this.weapons.map((w, idx) => `
        <div class="inv-slot ${idx === this.activeWeaponIdx ? 'active' : ''}">
          <span class="section-meta">Qurol #${idx + 1}</span>
          <strong>${w.name}</strong>
          <span class="tabular-nums" style="color:#9aa4b2">${w.style === 'toy' ? 'Cheksiz' : `${w.ammo} / ${w.reserve}`}</span>
          <button type="button" class="play-card-btn inv-equip-weapon" data-idx="${idx}">
            ${idx === this.activeWeaponIdx ? 'Qo\'lda' : 'Olish'}
          </button>
        </div>
      `).join('')}

      <div class="inv-slot">
        <span class="section-meta">Davolash</span>
        <strong>Tibbiyot qutisi</strong>
        <span class="tabular-nums" style="color:#22C55E">${this.items.medkit} dona</span>
        <button type="button" class="secondary-btn inv-use-item" data-item="medkit" ${this.items.medkit === 0 ? 'disabled' : ''}>Ishlatish</button>
      </div>

      <div class="inv-slot">
        <span class="section-meta">Himoya</span>
        <strong>Qalqon plitasi</strong>
        <span class="tabular-nums" style="color:#38BDF8">${this.items.shield} dona</span>
        <button type="button" class="secondary-btn inv-use-item" data-item="shield" ${this.items.shield === 0 ? 'disabled' : ''}>Kiyish</button>
      </div>

      <div class="inv-slot">
        <span class="section-meta">Tezlik</span>
        <strong>Energiya ichimligi</strong>
        <span class="tabular-nums" style="color:#F97316">${this.items.energy} dona</span>
        <button type="button" class="secondary-btn inv-use-item" data-item="energy" ${this.items.energy === 0 ? 'disabled' : ''}>Ichish</button>
      </div>
    `;

    gridEl.querySelectorAll('.inv-equip-weapon').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.switchWeapon(parseInt(btn.dataset.idx, 10));
        onAfterUse('Qurol almashtirildi');
      });
    });

    gridEl.querySelectorAll('.inv-use-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const msg = this.useConsumable(btn.dataset.item, playerState);
        if (msg) onAfterUse(msg);
      });
    });
  }
}
