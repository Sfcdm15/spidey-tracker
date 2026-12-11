/**
 * Entidades do combate. TypeScript puro — sem React, sem DOM.
 * Convenção: (x, y) = centro dos PÉS da entidade, em pixels do mundo (320×180).
 */
export const WORLD = {
  W: 320,
  H: 180,
  GROUND: 152,
  GRAVITY: 900,
} as const;

export type EnemyKind = 'capanga' | 'atirador' | 'brutamontes';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type HeroState = 'idle' | 'run' | 'jump' | 'attack' | 'dodge' | 'zip' | 'hurt' | 'finisher' | 'down';

export class Hero {
  x = 70;
  y: number = WORLD.GROUND;
  vx = 0;
  vy = 0;
  readonly w = 10;
  readonly h = 18;
  facing = 1;
  hp = 100;
  maxHp = 100;
  onGround = true;
  state: HeroState = 'idle';
  stateTimer = 0;
  invuln = 0;
  animTime = 0;
  /** 0 e 1 = socos, 2 = chute (finalizador do combo básico). */
  comboStep = 0;
  attackHasHit = false;
  lastAttackAt = -10;
  dodgeDir = -1;
  zipTargetId: number | null = null;
  finisherDone = false;

  get box(): Box {
    return { x: this.x - this.w / 2, y: this.y - this.h, w: this.w, h: this.h };
  }
}

export type EnemyState = 'spawn' | 'approach' | 'windup' | 'attack' | 'recover' | 'stunned' | 'hurt' | 'dead';

export interface EnemyStats {
  hp: number;
  speed: number;
  damage: number;
  w: number;
  h: number;
  /** Alcance do golpe a partir da borda do corpo (atirador: irrelevante). */
  range: number;
  windup: number;
  attackTime: number;
  recover: number;
  cooldown: number;
  /** Blindado: só sofre dano de socos quando atordoado. */
  armored: boolean;
  preferredDist: number;
  score: number;
}

export const ENEMY_STATS: Record<EnemyKind, EnemyStats> = {
  capanga: {
    hp: 30, speed: 46, damage: 10, w: 10, h: 18, range: 14,
    windup: 0.55, attackTime: 0.15, recover: 0.55, cooldown: 0.5,
    armored: false, preferredDist: 0, score: 100,
  },
  atirador: {
    hp: 22, speed: 36, damage: 12, w: 10, h: 18, range: 0,
    windup: 0.75, attackTime: 0.1, recover: 0.4, cooldown: 2.2,
    armored: false, preferredDist: 120, score: 150,
  },
  brutamontes: {
    hp: 110, speed: 30, damage: 24, w: 18, h: 26, range: 16,
    windup: 0.85, attackTime: 0.22, recover: 0.9, cooldown: 0.6,
    armored: true, preferredDist: 0, score: 400,
  },
};

let nextEnemyId = 1;

export class Enemy {
  readonly id = nextEnemyId++;
  readonly kind: EnemyKind;
  readonly stats: EnemyStats;
  x: number;
  y: number = WORLD.GROUND;
  vx = 0;
  vy = 0;
  hp: number;
  facing = -1;
  state: EnemyState = 'spawn';
  stateTimer = 0;
  attackCooldown: number;
  attackHasHit = false;
  hurtFlash = 0;
  webbed = 0;
  sensed = false;
  animTime = Math.random() * 10;
  deadTimer = 0;

  constructor(kind: EnemyKind, x: number) {
    this.kind = kind;
    this.stats = ENEMY_STATS[kind];
    this.x = x;
    this.hp = this.stats.hp;
    this.attackCooldown = kind === 'atirador' ? 1 + Math.random() : 0.3;
  }

  get alive() {
    return this.state !== 'dead';
  }

  get box(): Box {
    const { w, h } = this.stats;
    return { x: this.x - w / 2, y: this.y - h, w, h };
  }
}

export class Projectile {
  alive = true;
  sensed = false;
  life = 3;
  readonly w = 5;
  readonly h = 2;
  constructor(
    public x: number,
    public y: number,
    public vx: number,
    public damage: number,
  ) {}

  get box(): Box {
    return { x: this.x - this.w / 2, y: this.y - this.h / 2, w: this.w, h: this.h };
  }
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export type SenseSource = { type: 'enemy'; id: number } | { type: 'projectile' };

export interface GameState {
  hero: Hero;
  enemies: Enemy[];
  projectiles: Projectile[];
  particles: Particle[];
  texts: FloatingText[];
  combo: { count: number; timer: number; best: number };
  focus: number;
  senseTimer: number;
  senseCooldown: number;
  senseSource: SenseSource | null;
  timeScale: number;
  shake: number;
  wave: number;
  totalWaves: number;
  time: number;
  zipCooldown: number;
  banner: { text: string; timer: number; color: string } | null;
  phase: 'fight' | 'victory' | 'defeat';
  phaseTimer: number;
  stats: { hits: number; perfectDodges: number; damageTaken: number; score: number };
}

export function createGameState(totalWaves: number): GameState {
  return {
    hero: new Hero(),
    enemies: [],
    projectiles: [],
    particles: [],
    texts: [],
    combo: { count: 0, timer: 0, best: 0 },
    focus: 0,
    senseTimer: 0,
    senseCooldown: 0,
    senseSource: null,
    timeScale: 1,
    shake: 0,
    wave: 0,
    totalWaves,
    time: 0,
    zipCooldown: 0,
    banner: null,
    phase: 'fight',
    phaseTimer: 0,
    stats: { hits: 0, perfectDodges: 0, damageTaken: 0, score: 0 },
  };
}
