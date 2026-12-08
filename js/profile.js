/* User Profile, Virtual Coin Shop, Achievements & Settings UI */
import { GAMES, SHOP_ITEMS, ACHIEVEMENTS } from './games.js';
import { saveState } from './storage.js';
import { soundEngine } from './audio.js';

const AGE_LABELS = {
  '3-5': '3–5 yosh',
  '6-9': '6–9 yosh',
  '10-15': '10–15 yosh',
  '16-20': '16–20 yosh',
};

const CATEGORY_LABELS = {
  skin: 'Qahramon Skinlari',
  outfit: 'Taktik Kiyimlar',
  emote: 'Emotelar',
  vehicle: 'Transport Ko\'rinishlari',
  fx: 'Vizual Effektlar',
  theme: 'Xarita Mavzulari',
};

export function renderProfileView(container, state, { onPlayGame, onHeaderRefresh }) {
  const { profile } = state;
  const winRate = profile.gamesPlayed > 0
    ? Math.round((profile.wins / profile.gamesPlayed) * 100)
    : 0;

  const favoriteGames = GAMES.filter((g) => profile.favorites.includes(g.id));
  const bestEntries = Object.entries(profile.bestScores)
    .map(([id, score]) => ({ game: GAMES.find((g) => g.id === id), score }))
    .filter((x) => x.game)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  container.innerHTML = `
    <div class="profile-layout">
      <section class="profile-summary-card">
        <div class="section-header">
          <div>
            <p class="section-meta">Shaxsiy o'yinchi profili · ${AGE_LABELS[profile.ageGroup] || profile.ageGroup}</p>
            <h2 class="section-title">${escapeHtml(profile.name)}</h2>
          </div>
          <div class="coin-action-btn" style="cursor:default">
            <span class="tabular-nums">${profile.coins}</span>
            <span class="coin-word">Virtual Tanga</span>
          </div>
        </div>

        <div class="stats-row">
          <div class="stat-cell">
            <span class="stat-cell-label">O'ynalgan o'yinlar</span>
            <span class="stat-cell-val tabular-nums">${profile.gamesPlayed}</span>
          </div>
          <div class="stat-cell">
            <span class="stat-cell-label">G'alabalar</span>
            <span class="stat-cell-val tabular-nums" style="color:#22C55E">${profile.wins}</span>
          </div>
          <div class="stat-cell">
            <span class="stat-cell-label">Mag'lubiyatlar</span>
            <span class="stat-cell-val tabular-nums" style="color:#EF4444">${profile.losses}</span>
          </div>
          <div class="stat-cell">
            <span class="stat-cell-label">G'alaba darajasi</span>
            <span class="stat-cell-val tabular-nums">${winRate}%</span>
          </div>
          <div class="stat-cell">
            <span class="stat-cell-label">Yutuqlar</span>
            <span class="stat-cell-val tabular-nums">${profile.achievements.length} / ${ACHIEVEMENTS.length}</span>
          </div>
        </div>
      </section>

      <section>
        <div class="section-header">
          <div>
            <h3 class="section-title">Virtual Do'kon va Mukofotlar</h3>
            <p class="section-meta">O'yinlarda topilgan virtual tangalar evaziga skin, kiyim, emote va transport ko'rinishlarini oching (haqiqiy pul ishlatilmaydi)</p>
          </div>
        </div>
        <div class="shop-grid" id="virtual-shop-grid">
          ${SHOP_ITEMS.map((item) => {
            const owned = profile.ownedItems.includes(item.id);
            const equipped = profile.equipped[item.category] === item.id;
            return `
              <div class="shop-item ${equipped ? 'equipped' : ''}">
                <div>
                  <p class="section-meta">${CATEGORY_LABELS[item.category]}</p>
                  <h4 style="margin:4px 0 6px;font-family:var(--font-display);font-size:1.1rem">${item.name}</h4>
                  <p style="margin:0;color:var(--text-muted);font-size:0.86rem">${item.desc}</p>
                </div>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
                  <span class="tabular-nums" style="color:${owned ? '#22C55E' : '#F97316'};font-weight:700">
                    ${owned ? (equipped ? 'Tanlangan' : 'Ochilgan') : `${item.price} tanga`}
                  </span>
                  ${
                    equipped
                      ? `<button type="button" class="secondary-btn" disabled style="min-height:36px;padding:6px 12px;opacity:0.7">Faol</button>`
                      : owned
                        ? `<button type="button" class="play-card-btn shop-equip-btn" data-item-id="${item.id}">Tanlash</button>`
                        : `<button type="button" class="primary-btn shop-buy-btn" data-item-id="${item.id}" style="min-height:36px;padding:6px 14px">Olish</button>`
                  }
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <section>
        <div class="section-header">
          <div>
            <h3 class="section-title">Yutuqlar</h3>
            <p class="section-meta">Vazifalarni bajarib qo'shimcha mukofot tangalariga ega bo'ling</p>
          </div>
        </div>
        <div class="achievements-grid">
          ${ACHIEVEMENTS.map((ach) => {
            const unlocked = profile.achievements.includes(ach.id);
            return `
              <div class="achievement-item ${unlocked ? 'unlocked' : ''}">
                <div>
                  <p class="section-meta" style="color:${unlocked ? '#22C55E' : '#9aa4b2'}">${unlocked ? 'Ochilgan' : 'Qulflangan'} · +${ach.reward} tanga</p>
                  <h4 style="margin:4px 0 6px;font-family:var(--font-display)">${ach.title}</h4>
                  <p style="margin:0;color:var(--text-muted);font-size:0.86rem">${ach.desc}</p>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <section>
        <div class="section-header">
          <div>
            <h3 class="section-title">Eng Yuqori Natijalar va Sevimlilar</h3>
            <p class="section-meta">Sevimli o'yinlaringiz (${favoriteGames.length}) va rekord ballaringiz</p>
          </div>
        </div>
        ${
          bestEntries.length === 0 && favoriteGames.length === 0
            ? `<div class="empty-state"><p style="margin:0;color:var(--text-muted)">Hali rekordlar qayd etilmagan. Biror 3D o'yinni ishga tushiring!</p></div>`
            : `<div class="shop-grid">
                ${bestEntries.map(({ game, score }) => `
                  <div class="shop-item">
                    <div>
                      <p class="section-meta">${game.genre} · Rekord</p>
                      <h4 style="margin:4px 0 4px;font-family:var(--font-display)">${game.title}</h4>
                      <p class="tabular-nums" style="margin:0;color:#22C55E;font-weight:700">${score} ball</p>
                    </div>
                    <button type="button" class="play-card-btn quick-launch-btn" data-game-id="${game.id}">O'ynash</button>
                  </div>
                `).join('')}
                ${favoriteGames.map((game) => `
                  <div class="shop-item">
                    <div>
                      <p class="section-meta">Sevimli · ${game.genre}</p>
                      <h4 style="margin:4px 0 4px;font-family:var(--font-display)">${game.title}</h4>
                    </div>
                    <button type="button" class="play-card-btn quick-launch-btn" data-game-id="${game.id}">O'ynash</button>
                  </div>
                `).join('')}
              </div>`
        }
      </section>
    </div>
  `;

  container.querySelectorAll('.shop-buy-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = SHOP_ITEMS.find((i) => i.id === btn.dataset.itemId);
      if (!item) return;
      if (state.profile.coins < item.price) {
        soundEngine.playError();
        btn.textContent = 'Tanga yetarli emas';
        window.setTimeout(() => { btn.textContent = 'Olish'; }, 1200);
        return;
      }
      soundEngine.playSuccess();
      state.profile.coins -= item.price;
      state.profile.ownedItems.push(item.id);
      state.profile.equipped[item.category] = item.id;
      saveState(state);
      onHeaderRefresh();
      renderProfileView(container, state, { onPlayGame, onHeaderRefresh });
    });
  });

  container.querySelectorAll('.shop-equip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = SHOP_ITEMS.find((i) => i.id === btn.dataset.itemId);
      if (!item) return;
      soundEngine.playClick();
      state.profile.equipped[item.category] = item.id;
      saveState(state);
      renderProfileView(container, state, { onPlayGame, onHeaderRefresh });
    });
  });

  container.querySelectorAll('.quick-launch-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const game = GAMES.find((g) => g.id === btn.dataset.gameId);
      if (game) onPlayGame(game);
    });
  });
}

export function renderSettingsView(container, state, { onStateChanged, onLockApp }) {
  container.innerHTML = `
    <div class="settings-card">
      <div class="section-header">
        <div>
          <h2 class="section-title">Platforma Sozlamalari</h2>
          <p class="section-meta">Ism, yosh toifasi, grafika sifati va boshqaruv sozlamalarini o'zgartiring</p>
        </div>
      </div>

      <form id="settings-form" class="settings-form">
        <div class="form-field">
          <label for="set-name">O'yinchi ismi</label>
          <input id="set-name" type="text" maxlength="24" value="${escapeHtml(state.profile.name)}" required />
        </div>

        <div class="form-field">
          <label for="set-age">Yosh toifasi</label>
          <select id="set-age">
            <option value="3-5" ${state.profile.ageGroup === '3-5' ? 'selected' : ''}>3–5 yosh</option>
            <option value="6-9" ${state.profile.ageGroup === '6-9' ? 'selected' : ''}>6–9 yosh</option>
            <option value="10-15" ${state.profile.ageGroup === '10-15' ? 'selected' : ''}>10–15 yosh</option>
            <option value="16-20" ${state.profile.ageGroup === '16-20' ? 'selected' : ''}>16–20 yosh</option>
          </select>
        </div>

        <div class="form-field">
          <label for="set-graphics">3D Grafika sifati</label>
          <select id="set-graphics">
            <option value="low" ${state.settings.graphics === 'low' ? 'selected' : ''}>Past (Tezkor)</option>
            <option value="medium" ${state.settings.graphics === 'medium' ? 'selected' : ''}>O'rta (Tavsiya etiladi)</option>
            <option value="high" ${state.settings.graphics === 'high' ? 'selected' : ''}>Yuqori (Soyalar bilan)</option>
          </select>
        </div>

        <div class="form-field">
          <label for="set-sensitivity">Kamera sezgirligi (${state.settings.sensitivity.toFixed(1)}x)</label>
          <input id="set-sensitivity" type="range" min="0.4" max="2.2" step="0.1" value="${state.settings.sensitivity}" />
        </div>

        <div class="form-field">
          <label for="set-sound">Ovoz effektlari</label>
          <select id="set-sound">
            <option value="on" ${state.settings.soundEnabled ? 'selected' : ''}>Yoqilgan</option>
            <option value="off" ${!state.settings.soundEnabled ? 'selected' : ''}>O'chirilgan</option>
          </select>
        </div>

        <div class="form-field">
          <label for="set-music">Fon musiqasi</label>
          <select id="set-music">
            <option value="on" ${state.settings.musicEnabled ? 'selected' : ''}>Yoqilgan</option>
            <option value="off" ${!state.settings.musicEnabled ? 'selected' : ''}>O'chirilgan</option>
          </select>
        </div>

        <div class="form-field">
          <label for="set-touch">Mobil sensor tugmalar</label>
          <select id="set-touch">
            <option value="auto" ${state.settings.touchControls === 'auto' ? 'selected' : ''}>Avtomatik aniqlash</option>
            <option value="on" ${state.settings.touchControls === 'on' ? 'selected' : ''}>Har doim ko'rsatish</option>
            <option value="off" ${state.settings.touchControls === 'off' ? 'selected' : ''}>O'chirish</option>
          </select>
        </div>

        <div class="form-field" style="justify-content:flex-end">
          <p id="settings-saved-msg" style="margin:0;color:#22C55E;font-weight:600;min-height:22px"></p>
          <div style="display:flex;flex-wrap:wrap;gap:10px">
            <button type="submit" class="primary-btn">Saqlash</button>
            <button type="button" id="lock-session-btn" class="danger-btn">Saytni qulflash</button>
          </div>
        </div>
      </form>
    </div>
  `;

  const form = container.querySelector('#settings-form');
  const sensInput = container.querySelector('#set-sensitivity');
  const sensLabel = container.querySelector('label[for="set-sensitivity"]');
  const savedMsg = container.querySelector('#settings-saved-msg');

  sensInput.addEventListener('input', () => {
    sensLabel.textContent = `Kamera sezgirligi (${parseFloat(sensInput.value).toFixed(1)}x)`;
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const nextName = container.querySelector('#set-name').value.trim().replace(/\s+/g, ' ');
    if (nextName.length < 2) {
      soundEngine.playError();
      savedMsg.style.color = '#ef4444';
      savedMsg.textContent = 'Ism kamida 2 ta harf bo\'lishi kerak.';
      return;
    }

    state.profile.name = nextName;
    state.profile.ageGroup = container.querySelector('#set-age').value;
    state.settings.graphics = container.querySelector('#set-graphics').value;
    state.settings.sensitivity = parseFloat(sensInput.value);
    state.settings.soundEnabled = container.querySelector('#set-sound').value === 'on';
    state.settings.musicEnabled = container.querySelector('#set-music').value === 'on';
    state.settings.touchControls = container.querySelector('#set-touch').value;

    saveState(state);
    soundEngine.configure(state.settings);
    soundEngine.playSuccess();
    savedMsg.style.color = '#22c55e';
    savedMsg.textContent = 'Sozlamalar muvaffaqiyatli saqlandi!';
    onStateChanged();
  });

  container.querySelector('#lock-session-btn').addEventListener('click', () => {
    soundEngine.playClick();
    onLockApp();
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
