/**
 * Regras puras de combate: hitboxes, combo, Sentido-Aranha, Web-Shot, Web-Zip e Foco.
 */
import {
  WORLD,
  type Box,
  type BulletProjectile,
  type Enemy,
  type Hero,
  type SenseSource,
} from './entities';

export const RULES = {
  RUN_SPEED: 102,
  JUMP_VELOCITY: -325,

  // Combo de 3 golpes: soco, chute, chute giratório
  PUNCH_TIME: 0.22,
  PUNCH_ACTIVE_START: 0.04,
  PUNCH_ACTIVE_END: 0.14,
  PUNCH_CHAIN: 0.12,
  PUNCH_DAMAGE: [9, 10, 17],
  PUNCH_REACH: 14,
  KNOCKBACK: 84,

  COMBO_WINDOW: 1.75,

  // Disparo de Teia
  WEB_SPEED: 295,
  WEB_STUN: 2.5,

  // Sentido-Aranha & Esquiva Perfeita
  DODGE_TIME: 0.32,
  DODGE_SPEED: 220,
  DODGE_VAULT_VY: -185,
  PERFECT_SLOWMO: 0.45,
  PERFECT_TIMESCALE: 0.28,

  // Puxão de Teia (Web-Zip)
  ZIP_SPEED: 450,
  ZIP_DAMAGE: 13,
  ZIP_COOLDOWN: 1.15,
  ZIP_RANGE: 290,

  // Bomba de Teia (Web-Bomb)
  BOMB_COOLDOWN: 8.0,
  BOMB_VX: 145,
  BOMB_VY: -210,
  BOMB_RADIUS: 52,
  BOMB_STUN: 3.0,

  // Combate Aéreo & Bate-Estaca
  AIR_SPIN_TIME: 0.24,
  AIR_SPIN_RADIUS: 22,
  AIR_SPIN_DAMAGE: 11,
  SLAM_VY: 540,
  SLAM_RADIUS: 46,
  SLAM_DAMAGE: 22,

  // Balanço de Teia (Web-Swing Kick)
  SWING_TIME: 0.44,
  SWING_SPEED: 295,
  SWING_DAMAGE: 15,

  // Foco & Finalizador
  FOCUS_PER_HIT: 10,
  FOCUS_PERFECT: 30,
  FOCUS_MAX: 100,
  FINISHER_RADIUS: 84,
  FINISHER_TIME: 0.65,
} as const;

export type DamageSource = 'punch' | 'zip' | 'finisher';

export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function heroAttackBox(h: Hero): Box {
  const isSpinKick = h.comboStep === 2;
  const reach = RULES.PUNCH_REACH + (isSpinKick ? 6 : h.comboStep === 1 ? 3 : 0);
  if (isSpinKick) {
    return {
      x: h.facing === 1 ? h.x - 2 : h.x - reach + 2,
      y: h.y - 12,
      w: reach,
      h: 9,
    };
  }
  return {
    x: h.facing === 1 ? h.x : h.x - reach,
    y: h.y - (h.comboStep === 1 ? 10 : 14),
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

export function meleeReach(e: Enemy): number {
  return e.stats.range + e.stats.w / 2 - 2;
}

/** Quanto maior o combo, mais rápido o Foco enche. */
export function comboMultiplier(count: number): number {
  return 1 + Math.min(count, 25) * 0.08;
}

export function registerHit(
  combo: { count: number; timer: number; best: number },
  focus: number,
  gain: number,
): number {
  combo.count += 1;
  combo.timer = RULES.COMBO_WINDOW;
  combo.best = Math.max(combo.best, combo.count);
  return Math.min(RULES.FOCUS_MAX, focus + gain * comboMultiplier(combo.count));
}

export function isBehindEnemy(h: Hero, e: Enemy): boolean {
  return e.facing === 1 ? h.x < e.x : h.x > e.x;
}

/**
 * Brutamontes e Líder Blindado bloqueiam ataques frontais comuns;
 * perdem a guarda quando presos por Teia (`webbed`) ou atingidos pelas costas.
 */
export function canDamage(h: Hero, e: Enemy, source: DamageSource): boolean {
  if (!e.alive) return false;
  if (source !== 'punch') return true;
  if (!e.stats.armored) return true;
  return e.state === 'webbed' || e.webbed > 0 || isBehindEnemy(h, e);
}

function onScreen(e: Enemy): boolean {
  return e.x > 4 && e.x < WORLD.W - 4;
}

export function findZipTarget(h: Hero, enemies: Enemy[]): Enemy | null {
  let best: Enemy | null = null;
  let bestScore = Infinity;
  for (const e of enemies) {
    if (!e.alive || !onScreen(e)) continue;
    const dx = e.x - h.x;
    const dist = Math.abs(dx);
    if (dist > RULES.ZIP_RANGE || dist < 14) continue;
    const behind = Math.sign(dx) !== h.facing;
    const score = dist + (behind ? 80 : 0);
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
 * Sentido-Aranha: dispara `senseLead` segundos (0.50s / 0.42s / 0.36s)
 * antes de golpe corpo a corpo ou disparo/projétil.
 */
export function detectThreat(
  h: Hero,
  enemies: Enemy[],
  bullets: BulletProjectile[],
  senseLead: number,
): SenseSource | null {
  for (const e of enemies) {
    if (e.state !== 'windup' || e.sensed) continue;
    if (e.stateTimer > senseLead) continue;

    if (e.kind === 'atirador') {
      const alignedY = h.y - h.h <= e.y - 10 && h.y >= e.y - 14;
      const facingHero = (h.x - e.x) * e.facing > 0;
      if (alignedY && facingHero) {
        e.sensed = true;
        return { type: 'enemy', id: e.id };
      }
      continue;
    }

    if (Math.abs(h.x - e.x) <= meleeReach(e) + h.w / 2 + 6) {
      e.sensed = true;
      return { type: 'enemy', id: e.id };
    }
  }

  for (const b of bullets) {
    if (!b.alive || b.sensed) continue;
    const dx = h.x - b.x;
    if (Math.sign(dx) !== Math.sign(b.vx)) continue;
    const t = (Math.abs(dx) - h.w / 2) / Math.abs(b.vx);
    const verticalHit = b.y >= h.y - h.h && b.y <= h.y;
    if (t >= 0 && t <= senseLead && verticalHit) {
      b.sensed = true;
      return { type: 'bullet' };
    }
  }

  return null;
}
