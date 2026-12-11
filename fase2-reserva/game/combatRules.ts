/**
 * Regras de combate: hitboxes, combo, Sentido-Aranha, Web-Zip e Foco.
 * Funções puras sempre que possível, para facilitar testes e balanceamento.
 */
import { WORLD, type Box, type Enemy, type Hero, type Projectile, type SenseSource } from './entities';

export const RULES = {
  RUN_SPEED: 95,
  JUMP_VELOCITY: -320,

  PUNCH_TIME: 0.24,
  PUNCH_ACTIVE_START: 0.05,
  PUNCH_ACTIVE_END: 0.15,
  /** Janela final do golpe em que outro toque já encadeia o próximo. */
  PUNCH_CHAIN: 0.12,
  PUNCH_DAMAGE: [8, 8, 15],
  PUNCH_REACH: 14,
  KNOCKBACK: 80,

  COMBO_WINDOW: 1.5,

  DODGE_TIME: 0.32,
  DODGE_SPEED: 210,

  /** Antecedência (tempo de mundo) com que o Sentido-Aranha dispara. */
  SENSE_LEAD: 0.32,
  /** Duração (tempo real) da janela de esquiva perfeita em câmera lenta. */
  SENSE_WINDOW: 0.6,
  SENSE_TIMESCALE: 0.25,
  PERFECT_STUN: 1.8,

  ZIP_SPEED: 430,
  ZIP_DAMAGE: 12,
  ZIP_STUN: 1.5,
  ZIP_COOLDOWN: 1.4,
  ZIP_RANGE: 280,

  FOCUS_PER_HIT: 7,
  FOCUS_PERFECT: 25,
  FOCUS_MAX: 100,
  FINISHER_RADIUS: 52,
  FINISHER_TIME: 0.7,
} as const;

export type DamageSource = 'punch' | 'zip' | 'finisher';

export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function heroAttackBox(h: Hero): Box {
  const kick = h.comboStep === 2;
  const reach = RULES.PUNCH_REACH + (kick ? 4 : 0);
  return {
    x: h.facing === 1 ? h.x : h.x - reach,
    y: h.y - (kick ? 9 : 14),
    w: reach,
    h: 8,
  };
}

export function enemyAttackBox(e: Enemy): Box {
  const { w, h, range } = e.stats;
  const len = w / 2 + range;
  return {
    x: e.facing === 1 ? e.x : e.x - len,
    y: e.y - h * 0.8,
    w: len,
    h: h * 0.55,
  };
}

/** Distância (centro a centro) em que um inimigo corpo a corpo para e ataca. */
export function meleeReach(e: Enemy): number {
  return e.stats.range + e.stats.w / 2 - 2;
}

export function comboMultiplier(count: number): number {
  return 1 + Math.min(count, 20) * 0.05;
}

/** Registra um acerto no combo e devolve o novo valor de Foco. */
export function registerHit(combo: { count: number; timer: number; best: number }, focus: number, gain: number): number {
  combo.count += 1;
  combo.timer = RULES.COMBO_WINDOW;
  combo.best = Math.max(combo.best, combo.count);
  return Math.min(RULES.FOCUS_MAX, focus + gain * comboMultiplier(combo.count));
}

/** Brutamontes bloqueia socos, a menos que esteja atordoado. */
export function canDamage(e: Enemy, source: DamageSource): boolean {
  if (!e.alive) return false;
  if (source !== 'punch') return true;
  return !e.stats.armored || e.state === 'stunned';
}

function onScreen(e: Enemy) {
  return e.x > 0 && e.x < WORLD.W;
}

export function findZipTarget(h: Hero, enemies: Enemy[]): Enemy | null {
  let best: Enemy | null = null;
  let bestScore = Infinity;
  for (const e of enemies) {
    if (!e.alive || !onScreen(e)) continue;
    const dx = e.x - h.x;
    const dist = Math.abs(dx);
    if (dist > RULES.ZIP_RANGE || dist < 12) continue;
    const behind = Math.sign(dx) !== h.facing;
    const score = dist + (behind ? 90 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

export function findFinisherTarget(h: Hero, enemies: Enemy[]): Enemy | null {
  let best: Enemy | null = null;
  for (const e of enemies) {
    if (!e.alive || !onScreen(e)) continue;
    if (!best || Math.abs(e.x - h.x) < Math.abs(best.x - h.x)) best = e;
  }
  return best;
}

/**
 * Sentido-Aranha: retorna a fonte de um golpe que vai acertar o herói
 * em até SENSE_LEAD segundos (inimigo terminando o preparo ou projétil chegando).
 */
export function detectThreat(h: Hero, enemies: Enemy[], projectiles: Projectile[]): SenseSource | null {
  for (const e of enemies) {
    if (e.state !== 'windup' || e.sensed || e.kind === 'atirador') continue;
    if (e.stateTimer > RULES.SENSE_LEAD) continue;
    if (Math.abs(h.x - e.x) <= meleeReach(e) + h.w / 2 + 4) {
      e.sensed = true;
      return { type: 'enemy', id: e.id };
    }
  }
  for (const p of projectiles) {
    if (!p.alive || p.sensed) continue;
    const dx = h.x - p.x;
    if (Math.sign(dx) !== Math.sign(p.vx)) continue;
    const t = (Math.abs(dx) - h.w / 2) / Math.abs(p.vx);
    const verticalHit = p.y >= h.y - h.h && p.y <= h.y;
    if (t >= 0 && t <= RULES.SENSE_LEAD && verticalHit) {
      p.sensed = true;
      return { type: 'projectile' };
    }
  }
  return null;
}
