/**
 * Entidades da arena 2D de combate. TypeScript puro — sem React, sem DOM.
 * Convenção de coordenadas: (x, y) representa o centro dos PÉS no mundo lógico 320×180.
 */

export const WORLD = {
  W: 320,
  H: 180,
  GROUND: 154,
  GRAVITY: 920,
} as const;

export type EnemyKind = 'capanga' | 'atirador' | 'brutamontes' | 'agil' | 'lider';
export type ThreatLevel = 1 | 2 | 3;

export interface ThreatProfile {
  level: ThreatLevel;
  speedMult: number;
  dmgMult: number;
  senseLead: number;
  senseWindow: number;
  webRecharge: number;
  xpReward: number;
}

export const THREAT_PROFILES: Record<ThreatLevel, ThreatProfile> = {
  1: { level: 1, speedMult: 1.0, dmgMult: 1.0, senseLead: 0.5, senseWindow: 0.55, webRecharge: 2.0, xpReward: 150 },
  2: { level: 2, speedMult: 1.2, dmgMult: 1.0, senseLead: 0.42, senseWindow: 0.42, webRecharge: 2.0, xpReward: 250 },
  3: { level: 3, speedMult: 1.35, dmgMult: 1.25, senseLead: 0.36, senseWindow: 0.36, webRecharge: 2.4, xpReward: 400 },
};

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type HeroState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'attack'
  | 'airSpin'
  | 'slam'
  | 'dodge'
  | 'zip'
  | 'swing'
  | 'webshot'
  | 'hurt'
  | 'finisher'
  | 'down';

export interface Afterimage {
  x: number;
  y: number;
  state: HeroState;
  facing: 1 | -1;
  comboStep: number;
  life: number;
}

export class Hero {
  x = 76;
  y: number = WORLD.GROUND;
  vx = 0;
  vy = 0;
  readonly w = 10;
  readonly h = 18;
  facing: 1 | -1 = 1;
  hp = 100;
  maxHp = 100;
  onGround = true;

  state: HeroState = 'idle';
  stateTimer = 0;
  invuln = 0;
  animTime = 0;

  /** 0 = soco, 1 = chute, 2 = chute giratório com knockback. */
  comboStep = 0;
  airCombo = 0;
  attackHasHit = false;
  lastAttackAt = -10;

  dodgeDir: 1 | -1 = -1;
  zipTargetId: number | null = null;
  swingAnchorX = 0;
  swingHits = new Set<number>();
  finisherDone = false;
  trail: Afterimage[] = [];

  /** 4 cargas de teia que recarregam automaticamente. */
  webCharges = 4;
  readonly maxWebCharges = 4;
  webRechargeTimer = 0;

  get box(): Box {
    return { x: this.x - this.w / 2, y: this.y - this.h, w: this.w, h: this.h };
  }
}

export type EnemyState = 'spawn' | 'approach' | 'windup' | 'attack' | 'recover' | 'webbed' | 'hurt' | 'dead';

export interface EnemyStats {
  hp: number;
  speed: number;
  damage: number;
  w: number;
  h: number;
  range: number;
  windup: number;
  attackTime: number;
  recover: number;
  cooldown: number;
  armored: boolean;
  preferredDist: number;
  score: number;
  isBoss?: boolean;
}

export const ENEMY_STATS: Record<EnemyKind, EnemyStats> = {
  capanga: {
    hp: 34,
    speed: 48,
    damage: 10,
    w: 10,
    h: 18,
    range: 14,
    windup: 0.58,
    attackTime: 0.14,
    recover: 0.48,
    cooldown: 0.5,
    armored: false,
    preferredDist: 0,
    score: 100,
  },
  atirador: {
    hp: 26,
    speed: 36,
    damage: 12,
    w: 10,
    h: 18,
    range: 0,
    windup: 0.6,
    attackTime: 0.12,
    recover: 0.42,
    cooldown: 1.85,
    armored: false,
    preferredDist: 124,
    score: 160,
  },
  brutamontes: {
    hp: 96,
    speed: 30,
    damage: 22,
    w: 18,
    h: 26,
    range: 16,
    windup: 0.78,
    attackTime: 0.22,
    recover: 0.8,
    cooldown: 0.65,
    armored: true,
    preferredDist: 0,
    score: 350,
  },
  agil: {
    hp: 32,
    speed: 82,
    damage: 11,
    w: 10,
    h: 17,
    range: 15,
    windup: 0.42,
    attackTime: 0.16,
    recover: 0.32,
    cooldown: 0.35,
    armored: false,
    preferredDist: 0,
    score: 220,
  },
  lider: {
    hp: 175,
    speed: 40,
    damage: 26,
    w: 20,
    h: 28,
    range: 18,
    windup: 0.68,
    attackTime: 0.24,
    recover: 0.65,
    cooldown: 0.55,
    armored: true,
    preferredDist: 0,
    score: 750,
    isBoss: true,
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
  maxHp: number;
  facing: 1 | -1 = -1;
  state: EnemyState = 'spawn';
  stateTimer = 0;
  attackCooldown: number;
  attackHasHit = false;
  hurtFlash = 0;
  webbed = 0;
  sensed = false;
  animTime = Math.random() * 10;
  deadTimer = 0;
  onGround = true;
  dashCooldown = 1.2 + Math.random() * 0.8;

  constructor(kind: EnemyKind, x: number, initialCooldown?: number) {
    this.kind = kind;
    this.stats = ENEMY_STATS[kind];
    this.x = x;
    this.hp = this.stats.hp;
    this.maxHp = this.stats.hp;
    this.attackCooldown =
      initialCooldown ?? (kind === 'atirador' ? 0.85 + Math.random() * 0.65 : 0.35);
  }

  get alive(): boolean {
    return this.state !== 'dead';
  }

  get box(): Box {
    const { w, h } = this.stats;
    return { x: this.x - w / 2, y: this.y - h, w, h };
  }
}

export class BulletProjectile {
  alive = true;
  sensed = false;
  life = 3;
  readonly w = 6;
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

export class WebProjectile {
  alive = true;
  life = 1.1;
  readonly w = 7;
  readonly h = 4;

  constructor(
    public x: number,
    public y: number,
    public vx: number,
  ) {}

  get box(): Box {
    return { x: this.x - this.w / 2, y: this.y - this.h / 2, w: this.w, h: this.h };
  }
}

export class WebBombProjectile {
  alive = true;
  readonly w = 6;
  readonly h = 6;

  constructor(
    public x: number,
    public y: number,
    public vx: number,
    public vy: number,
  ) {}

  get box(): Box {
    return { x: this.x - this.w / 2, y: this.y - this.h / 2, w: this.w, h: this.h };
  }
}

export interface WebAreaEffect {
  x: number;
  y: number;
  radius: number;
  life: number;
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

export type SenseSource = { type: 'enemy'; id: number } | { type: 'bullet' };

export function buildWavesForThreat(threatLevel: ThreatLevel): EnemyKind[][] {
  return [
    // Onda 1 (Aquecimento)
    ['capanga', 'capanga', 'atirador'],
    // Onda 2 (Pressão)
    ['capanga', 'atirador', 'atirador', 'brutamontes'],
    // Onda 3 (Clímax)
    threatLevel === 3
      ? ['lider', 'agil', 'brutamontes', 'agil']
      : ['brutamontes', 'agil', 'capanga', 'agil'],
  ];
}

export interface GameState {
  hero: Hero;
  enemies: Enemy[];
  bullets: BulletProjectile[];
  webs: WebProjectile[];
  webBombs: WebBombProjectile[];
  webAreas: WebAreaEffect[];
  particles: Particle[];
  texts: FloatingText[];
  combo: { count: number; timer: number; best: number };
  focus: number;
  senseTimer: number;
  senseCooldown: number;
  senseSource: SenseSource | null;
  slowMoTimer: number;
  timeScale: number;
  shake: number;
  wave: number;
  totalWaves: number;
  time: number;
  zipCooldown: number;
  webBombCooldown: number;
  threat: ThreatProfile;
  criticalDanger: boolean;
  banner: { text: string; timer: number; color: string } | null;
  phase: 'fight' | 'victory' | 'defeat';
  phaseTimer: number;
  stats: { hits: number; perfectDodges: number; damageTaken: number; score: number };
}

export function createGameState(totalWaves: number, threat: ThreatProfile): GameState {
  return {
    hero: new Hero(),
    enemies: [],
    bullets: [],
    webs: [],
    webBombs: [],
    webAreas: [],
    particles: [],
    texts: [],
    combo: { count: 0, timer: 0, best: 0 },
    focus: 0,
    senseTimer: 0,
    senseCooldown: 0,
    senseSource: null,
    slowMoTimer: 0,
    timeScale: 1,
    shake: 0,
    wave: 0,
    totalWaves,
    time: 0,
    zipCooldown: 0,
    webBombCooldown: 0,
    threat,
    criticalDanger: false,
    banner: null,
    phase: 'fight',
    phaseTimer: 0,
    stats: { hits: 0, perfectDodges: 0, damageTaken: 0, score: 0 },
  };
}
