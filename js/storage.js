/* LocalStorage Persistence Layer for UZ BATTLE GAMES */
const STORAGE_KEY = 'uz_battle_games_state_v1';

const DEFAULT_OWNED = [
  'skin_default',
  'outfit_default',
  'emote_wave',
  'vehicle_default',
  'fx_default',
  'theme_default',
];

export function createDefaultState() {
  return {
    verified: false,
    profile: {
      name: '',
      ageGroup: '',
      coins: 150,
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      bestScores: {},
      favorites: [],
      achievements: [],
      ownedItems: [...DEFAULT_OWNED],
      equipped: {
        skin: 'skin_default',
        outfit: 'outfit_default',
        emote: 'emote_wave',
        vehicle: 'vehicle_default',
        fx: 'fx_default',
        theme: 'theme_default',
      },
    },
    settings: {
      soundEnabled: true,
      musicEnabled: false,
      graphics: 'medium',
      sensitivity: 1.0,
      touchControls: 'auto',
    },
  };
}

export function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const base = createDefaultState();
    return {
      verified: Boolean(parsed.verified),
      profile: {
        ...base.profile,
        ...(parsed.profile || {}),
        bestScores: { ...(parsed.profile?.bestScores || {}) },
        favorites: Array.isArray(parsed.profile?.favorites) ? parsed.profile.favorites : [],
        achievements: Array.isArray(parsed.profile?.achievements) ? parsed.profile.achievements : [],
        ownedItems: Array.isArray(parsed.profile?.ownedItems)
          ? Array.from(new Set([...DEFAULT_OWNED, ...parsed.profile.ownedItems]))
          : [...DEFAULT_OWNED],
        equipped: {
          ...base.profile.equipped,
          ...(parsed.profile?.equipped || {}),
        },
      },
      settings: {
        ...base.settings,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return createDefaultState();
  }
}

export function saveState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function recordMatchResult(state, { gameId, won, score, coinsEarned, newAchievements = [] }) {
  state.profile.gamesPlayed += 1;
  if (won) state.profile.wins += 1;
  else state.profile.losses += 1;

  state.profile.coins += Math.max(0, Math.round(coinsEarned));

  const prevBest = state.profile.bestScores[gameId] || 0;
  if (score > prevBest) {
    state.profile.bestScores[gameId] = score;
  }

  for (const achId of newAchievements) {
    if (!state.profile.achievements.includes(achId)) {
      state.profile.achievements.push(achId);
    }
  }

  saveState(state);
  return state;
}

export function toggleFavoriteGame(state, gameId) {
  const idx = state.profile.favorites.indexOf(gameId);
  if (idx >= 0) {
    state.profile.favorites.splice(idx, 1);
  } else {
    state.profile.favorites.push(gameId);
  }
  saveState(state);
  return idx < 0;
}
