
export interface Point {
  x: number;
  y: number;
}

export enum EntityType {
  ENEMY_MISSILE = 'ENEMY_MISSILE',
  PLAYER_MISSILE = 'PLAYER_MISSILE',
  EXPLOSION = 'EXPLOSION',
  CITY = 'CITY',
  BATTERY = 'BATTERY',
  POWER_UP = 'POWER_UP'
}

export interface GameEntity {
  id: string;
  type: EntityType;
  x: number;
  y: number;
}

export interface Missile extends GameEntity {
  targetX: number;
  targetY: number;
  startX: number;
  startY: number;
  speed: number;
  progress: number; // 0 to 1
  trail: Point[];
  color: string;
  batteryId?: string;
}

export interface Explosion extends GameEntity {
  radius: number;
  maxRadius: number;
  growthRate: number;
  isShrinking: boolean;
  color: string;
}

export interface City extends GameEntity {
  isDestroyed: boolean;
  width: number;
  height: number;
}

export interface Battery extends GameEntity {
  ammo: number;
  maxAmmo: number;
  isDestroyed: boolean;
  width: number;
  height: number;
  position: 'left' | 'middle' | 'right';
}

export interface PowerUp extends GameEntity {
  powerType: 'speed' | 'firepower' | 'shield' | 'nuke' | 'ammo' | 'slow';
  radius: number;
  dy: number;
}

export interface Particle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface GameState {
  score: number;
  level: number;
  isGameOver: boolean;
  isWin: boolean;
  isPaused: boolean;
  language: 'zh' | 'en';
  missiles: Missile[];
  explosions: Explosion[];
  particles: Particle[];
  cities: City[];
  batteries: Battery[];
  powerUps: PowerUp[];
  enemyMissilesToSpawn: number;
  spawnTimer: number;
  fireRateMultiplier: number;
  explosionRadiusMultiplier: number;
  shieldHits: number;
  firepowerTimer: number;
  slowTimer: number;
  screenShake: number; // Intensity of shake
}
