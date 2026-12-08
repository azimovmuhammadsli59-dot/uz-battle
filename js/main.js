/* Main Portal Controller & 3D Hero Showcase for UZ BATTLE GAMES */
import * as THREE from 'three';
import { loadState, saveState, toggleFavoriteGame } from './storage.js';
import { soundEngine } from './audio.js';
import { runAuthAndOnboarding } from './auth.js';
import { GAMES, MAPS, MAP_BY_ID } from './games.js';
import { createCharacterRig, animateCharacterRig } from './player.js';
import { renderProfileView, renderSettingsView } from './profile.js';
import { GameEngine } from './game-engine.js';

const AGE_DISPLAY = {
  '3-5': '3–5 yosh',
  '6-9': '6–9 yosh',
  '10-15': '10–15 yosh',
  '16-20': '16–20 yosh',
};

let state = loadState();
soundEngine.configure(state.settings);

let activeNav = 'home';
let activeAgeFilter = 'mine';
let activeGenre = 'all';
let searchQuery = '';
let heroCleanup = null;

function initHero3DShowcase() {
  const canvas = document.getElementById('hero-3d-canvas');
  const container = document.getElementById('hero-section');
  if (!canvas || !container) return () => {};

  let disposed = false;
  let frameId = 0;

  try {
    const glProbe = document.createElement('canvas').getContext('webgl2');
    let isSoftwareGl = !glProbe;
    if (glProbe) {
      const ext = glProbe.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(glProbe.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : glProbe.RENDERER));
      glProbe.getExtension('WEBGL_lose_context')?.loseContext();
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    }

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !isSoftwareGl });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.8));
    renderer.setSize(container.clientWidth, container.clientHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, container.clientWidth / Math.max(1, container.clientHeight), 0.1, 100);
    camera.position.set(1.6, 2.0, 6.2);
    camera.lookAt(1.8, 1.15, 0);

    const key = new THREE.DirectionalLight(0xffb86c, 2.1);
    key.position.set(5, 8, 6);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x22c55e, 1.3);
    rim.position.set(-4, 4, -5);
    scene.add(rim);

    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0b0e14, 0.9));

    const rig = createCharacterRig({
      primaryColor: 0x1e293b,
      accentColor: 0xf97316,
      visorColor: 0x22c55e,
      weaponStyle: 'tactical',
    });
    rig.root.position.set(2.55, 0, 0);
    rig.root.rotation.y = -0.55;
    scene.add(rig.root);

    // Pedestal + Supply Crate
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.5, 0.22, 24),
      new THREE.MeshStandardMaterial({ color: 0x131822, metalness: 0.7, roughness: 0.3 }),
    );
    base.position.set(2.55, -0.11, 0);
    scene.add(base);

    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.55, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.4 }),
    );
    crate.position.set(3.65, 0.28, -0.6);
    crate.rotation.y = 0.4;
    scene.add(crate);

    const onResize = () => {
      if (disposed) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    const afterDraw = (cb) => {
      const gl = renderer.getContext();
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.getElapsedTime();
      rig.root.rotation.y = -0.55 + Math.sin(t * 0.7) * 0.25;
      crate.position.y = 0.32 + Math.sin(t * 2.1) * 0.08;
      animateCharacterRig(rig, { speed: 0, dt });
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      base.geometry.dispose();
      base.material.dispose();
      crate.geometry.dispose();
      crate.material.dispose();
      renderer.dispose();
    };
  } catch {
    return () => {};
  }
}

function getGameCardThumbnailHtml(game) {
  const map = MAP_BY_ID[game.mapId];
  const [c1, c2] = game.palette || ['#F97316', '#22C55E'];

  if (game.ageGroup === '10-15' || game.ageGroup === '16-20') {
    return `
      <img src="${map.image}" alt="${game.title}" referrerpolicy="no-referrer" loading="lazy" />
      <div class="game-thumb-scrim"></div>
    `;
  }

  // Stylized custom SVG game artwork for kids & juniors cards
  return `
    <div class="game-thumb-art" style="background:linear-gradient(135deg, ${c1} 0%, ${c2} 100%)">
      <svg width="72" height="72" viewBox="0 0 80 80" fill="none" aria-hidden="true">
        <circle cx="40" cy="40" r="30" fill="rgba(11,14,20,0.22)" stroke="rgba(255,255,255,0.75)" stroke-width="3"/>
        <polygon points="40,18 47,33 63,35 51,46 54,62 40,54 26,62 29,46 17,35 33,33" fill="#FFFBEB"/>
      </svg>
    </div>
    <div class="game-thumb-scrim"></div>
  `;
}

function getFilteredGames() {
  return GAMES.filter((g) => {
    if (activeNav === 'new' && !g.isNew) return false;
    if (activeNav === 'popular' && !g.isPopular) return false;
    if (activeNav === 'favorites' && !state.profile.favorites.includes(g.id)) return false;

    const targetAge = activeAgeFilter === 'mine' ? state.profile.ageGroup : activeAgeFilter;
    if (targetAge !== 'all' && g.ageGroup !== targetAge) return false;

    if (activeGenre !== 'all' && g.genre !== activeGenre) return false;

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const hit = g.title.toLowerCase().includes(q)
        || g.genre.toLowerCase().includes(q)
        || g.desc.toLowerCase().includes(q);
      if (!hit) return false;
    }

    return true;
  });
}

function renderCatalog() {
  const grid = document.getElementById('games-grid');
  const empty = document.getElementById('games-empty');
  const heading = document.getElementById('catalog-heading');
  const countEl = document.getElementById('catalog-count');

  const titles = {
    home: `Sizning yosh toifangizdagi o'yinlar (${AGE_DISPLAY[state.profile.ageGroup]})`,
    all: "Barcha 3D O'yinlar Katalogi",
    new: "Yangi Qo'shilgan O'yinlar",
    popular: "Eng Mashhur O'yinlar",
    favorites: "Sevimli O'yinlaringiz",
  };
  heading.textContent = titles[activeNav] || titles.home;

  const list = getFilteredGames();
  countEl.textContent = `${list.length} ta o'yin`;

  if (list.length === 0) {
    grid.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  grid.innerHTML = list.map((game) => {
    const isFav = state.profile.favorites.includes(game.id);
    const map = MAP_BY_ID[game.mapId];
    return `
      <article class="game-card">
        <div class="game-thumb">
          ${getGameCardThumbnailHtml(game)}
          <button
            type="button"
            class="fav-btn ${isFav ? 'active' : ''}"
            data-fav-id="${game.id}"
            title="Sevimlilarga qo'shish"
            aria-label="Sevimli"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
            </svg>
          </button>
        </div>
        <div class="game-body">
          <h3 class="game-title">${game.title}</h3>
          <p class="game-meta">
            <span>${game.genre}</span>
            <span aria-hidden="true">·</span>
            <span>${game.ageGroup} yosh</span>
            <span aria-hidden="true">·</span>
            <span>${map.name}</span>
          </p>
          <p class="game-desc">${game.desc}</p>
          <div class="game-footer">
            <span class="game-reward tabular-nums">+${game.rewardCoins} tanga</span>
            <button type="button" class="play-card-btn" data-play-id="${game.id}">O'ynash</button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('[data-play-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const game = GAMES.find((g) => g.id === btn.dataset.playId);
      if (game) launchGame(game);
    });
  });

  grid.querySelectorAll('[data-fav-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.playClick();
      toggleFavoriteGame(state, btn.dataset.favId);
      renderCatalog();
    });
  });
}

function renderMapsView() {
  const grid = document.getElementById('maps-grid');
  grid.innerHTML = MAPS.map((m) => {
    const sampleGame = GAMES.find((g) => g.mapId === m.id && g.ageGroup === state.profile.ageGroup)
      || GAMES.find((g) => g.mapId === m.id);
    return `
      <article class="map-card">
        <div class="map-card-img-wrap">
          <img src="${m.image}" alt="${m.name}" referrerpolicy="no-referrer" />
        </div>
        <div class="map-card-body">
          <p class="section-meta">${m.climate} · ${m.size}</p>
          <h3>${m.name}</h3>
          <p>${m.desc}</p>
          <div style="margin-top:auto;padding-top:8px">
            <button type="button" class="primary-btn launch-map-btn" data-game-id="${sampleGame.id}">
              Shu xaritada o'ynash (${sampleGame.title})
            </button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('.launch-map-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const game = GAMES.find((g) => g.id === btn.dataset.gameId);
      if (game) launchGame(game);
    });
  });
}

function refreshHeaderAndHero() {
  document.getElementById('header-coins').textContent = String(state.profile.coins);
  document.getElementById('hero-welcome').textContent = `Xush kelibsiz, ${state.profile.name}!`;
  document.getElementById('hero-age-label').textContent = `${AGE_DISPLAY[state.profile.ageGroup]} toifasi`;
}

function switchNav(nav) {
  activeNav = nav;
  soundEngine.playClick();
  document.getElementById('mobile-nav-drawer').classList.add('hidden');

  document.querySelectorAll('.nav-link[data-nav]').forEach((el) => {
    el.classList.toggle('active', el.dataset.nav === nav);
  });

  const viewGames = document.getElementById('view-games');
  const viewMaps = document.getElementById('view-maps');
  const viewProfile = document.getElementById('view-profile');
  const viewSettings = document.getElementById('view-settings');
  const hero = document.getElementById('hero-section');

  viewGames.classList.add('hidden');
  viewMaps.classList.add('hidden');
  viewProfile.classList.add('hidden');
  viewSettings.classList.add('hidden');

  if (nav === 'maps') {
    viewMaps.classList.remove('hidden');
    renderMapsView();
  } else if (nav === 'profile') {
    viewProfile.classList.remove('hidden');
    renderProfileView(document.getElementById('profile-container'), state, {
      onPlayGame: launchGame,
      onHeaderRefresh: refreshHeaderAndHero,
    });
  } else if (nav === 'settings') {
    viewSettings.classList.remove('hidden');
    renderSettingsView(document.getElementById('settings-container'), state, {
      onStateChanged: () => {
        refreshHeaderAndHero();
        renderCatalog();
      },
      onLockApp: () => {
        state.verified = false;
        saveState(state);
        window.location.reload();
      },
    });
  } else {
    viewGames.classList.remove('hidden');
    hero.classList.toggle('hidden', nav !== 'home');
    if (nav === 'all') {
      activeAgeFilter = 'all';
      syncAgeTabs();
    } else if (nav === 'home') {
      activeAgeFilter = 'mine';
      syncAgeTabs();
    }
    renderCatalog();
  }
}

function syncAgeTabs() {
  document.querySelectorAll('#catalog-age-tabs .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.ageFilter === activeAgeFilter);
  });
}

function launchGame(gameConfig) {
  soundEngine.playClick();
  if (window.__activeGameEngine) {
    window.__activeGameEngine.destroy();
    window.__activeGameEngine = null;
  }

  window.__activeGameEngine = new GameEngine(state, gameConfig, {
    onExit: () => {
      window.__activeGameEngine = null;
      refreshHeaderAndHero();
      if (activeNav === 'profile') {
        renderProfileView(document.getElementById('profile-container'), state, {
          onPlayGame: launchGame,
          onHeaderRefresh: refreshHeaderAndHero,
        });
      } else {
        renderCatalog();
      }
    },
  });
}

function initPortal() {
  const portal = document.getElementById('portal-shell');
  portal.classList.remove('hidden');

  refreshHeaderAndHero();
  syncAgeTabs();
  renderCatalog();

  if (heroCleanup) heroCleanup();
  heroCleanup = initHero3DShowcase();

  // Navigation wiring
  document.querySelectorAll('.nav-link[data-nav], .brand-wordmark[data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      switchNav(el.dataset.nav);
    });
  });

  document.getElementById('mobile-menu-toggle').addEventListener('click', () => {
    soundEngine.playClick();
    document.getElementById('mobile-nav-drawer').classList.toggle('hidden');
  });

  document.getElementById('header-shop-btn').addEventListener('click', () => {
    switchNav('profile');
  });

  document.getElementById('hero-quick-play-btn').addEventListener('click', () => {
    const preferred = GAMES.find((g) => g.ageGroup === state.profile.ageGroup) || GAMES[0];
    launchGame(preferred);
  });

  document.getElementById('hero-maps-btn').addEventListener('click', () => {
    switchNav('maps');
  });

  // Search & Filter wiring
  const searchInput = document.getElementById('game-search-input');
  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value.trim();
    renderCatalog();
  });

  document.getElementById('catalog-age-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    soundEngine.playClick();
    activeAgeFilter = btn.dataset.ageFilter;
    syncAgeTabs();
    renderCatalog();
  });

  document.getElementById('genre-filter-row').addEventListener('click', (e) => {
    const btn = e.target.closest('.genre-btn');
    if (!btn) return;
    soundEngine.playClick();
    activeGenre = btn.dataset.genre;
    document.querySelectorAll('#genre-filter-row .genre-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.genre === activeGenre);
    });
    renderCatalog();
  });

  document.getElementById('reset-filters-btn').addEventListener('click', () => {
    soundEngine.playClick();
    searchQuery = '';
    searchInput.value = '';
    activeGenre = 'all';
    activeAgeFilter = 'mine';
    syncAgeTabs();
    document.querySelectorAll('#genre-filter-row .genre-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.genre === 'all');
    });
    renderCatalog();
  });
}

// Start App: Private Access Gate -> Onboarding -> Portal
runAuthAndOnboarding(state, initPortal);
