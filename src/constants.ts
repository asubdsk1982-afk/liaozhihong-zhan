
export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 600;

export const INITIAL_CITIES = 6;
export const INITIAL_BATTERIES = 3;

export const BATTERY_CONFIG = {
  left: { ammo: 30, x: 50 },
  middle: { ammo: 50, x: 400 },
  right: { ammo: 30, x: 750 }
};

export const SCORES = {
  MISSILE_DESTROYED: 20,
  WIN_THRESHOLD: 1000
};

export const COLORS = {
  ENEMY_TRAIL: '#ff4444',
  PLAYER_TRAIL: '#44ff44',
  EXPLOSION: 'rgba(255, 200, 50, 0.7)',
  CITY: '#4a90e2',
  BATTERY: '#555',
  BACKGROUND: '#050505'
};

export const LEVEL_CONFIG = (level: number) => ({
  missileCount: 10 + Math.floor(level * 3.5),
  missileSpeed: 0.5 + level * 0.12,
  spawnRate: Math.max(300, 2000 - level * 120) // ms
});
