/**
 * Motor isolado de combate 2D arcade.
 * Roda em TypeScript puro via requestAnimationFrame com delta time limitado.
 * A UI React apenas monta o canvas, recebe snapshots leves do HUD e envia comandos.
 */
import {
  RULES,
  canDamage,
  comboMultiplier,
  detectThreat,
  enemyAttackBox,
  findFinisherTarget,
  findZipTarget,
  heroAttackBox,
  meleeReach,
  overlaps,
  registerHit,
  type DamageSource,
} from './combatRules';
import {
  BulletProjectile,
  Enemy,
  THREAT_PROFILES,
  WORLD,
  WebBombProjectile,
  WebProjectile,
  buildWavesForThreat,
  createGameState,
  type EnemyKind,
  type GameState,
  type ThreatLevel,
} from './entities';
import { render } from './renderer';

export type HeldKey = 'left' | 'right';
export type ActionKey = 'jump' | 'attack' | 'web' | 'dodge' | 'zip' | 'focus' | 'bomb' | 'swing';
export type SfxName =
  | 'swing'
  | 'hit'
  | 'block'
  | 'hurt'
  | 'whoosh'
  | 'web'
  | 'webHit'
  | 'sense'
  | 'perfect'
  | 'shoot'
  | 'finisher'
  | 'wave'
  | 'victory'
  | 'defeat'
  | 'heartbeat';

export interface CombatResult {
  victory: boolean;
  score: number;
  bestCombo: number;
  perfectDodges: number;
  hits: number;
  time: number;
  xpEarned: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  webCharges: number;
  maxWebCharges: number;
  focus: number;
  focusReady: boolean;
  zipReady: boolean;
  bombCooldown: number;
  bombMaxCooldown: number;
  combo: number;
  wave: number;
  totalWaves: number;
  senseActive: boolean;
  criticalDanger: boolean;
}

export interface EngineConfig {
  threatLevel?: ThreatLevel;
  waves?: EnemyKind[][];
  onEnd?: (result: CombatResult) => void;
  onHud?: (hud: HudSnapshot) => void;
  onSfx?: (name: SfxName) => void;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export class CombatEngine {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly waves: EnemyKind[][];
  private readonly config: EngineConfig;
  readonly state: GameState;

  private raf = 0;
  private last = 0;
  private running = false;
  private ended = false;
  private held: Record<HeldKey, boolean> = { left: false, right: false };
  private presses: ActionKey[] = [];
  private hudTimer = 0;
  private waveDelay = 0;
  private hitStop = 0;
  private heartbeatTimer = 0;
  private trailTimer = 0;

  constructor(canvas: HTMLCanvasElement, config: EngineConfig = {}) {
    canvas.width = WORLD.W;
    canvas.height = WORLD.H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível');
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;
    this.config = config;
    const profile = THREAT_PROFILES[config.threatLevel ?? 1];
    this.waves = config.waves ?? buildWavesForThreat(profile.level);
    this.state = createGameState(this.waves.length, profile);
  }

  // ------------------------------------------------------------ API pública
  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    if (this.state.wave === 0) this.spawnWave(0);
    this.emitHud();
    this.raf = requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  setHeld(key: HeldKey, value: boolean) {
    this.held[key] = value;
  }

  press(action: ActionKey) {
    if (this.presses.length < 10) this.presses.push(action);
  }

  // ------------------------------------------------------------ Loop
  private loop = (now: number) => {
    if (!this.running) return;
    const realDt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    this.update(realDt);
    render(this.ctx, this.state);
    this.raf = requestAnimationFrame(this.loop);
  };

  private update(realDt: number) {
    const s = this.state;

    if (s.slowMoTimer > 0) s.slowMoTimer = Math.max(0, s.slowMoTimer - realDt);
    const targetScale =
      s.slowMoTimer > 0
        ? RULES.PERFECT_TIMESCALE
        : s.hero.state === 'finisher'
          ? 0.4
          : 1;
    s.timeScale += (targetScale - s.timeScale) * Math.min(1, realDt * 18);

    if (s.senseTimer > 0) {
      s.senseTimer -= realDt;
      if (s.senseTimer <= 0) s.senseSource = null;
    }
    if (s.senseCooldown > 0) s.senseCooldown -= realDt;

    let dt = realDt * s.timeScale;
    if (this.hitStop > 0) {
      this.hitStop -= realDt;
      dt = 0;
    }

    s.time += realDt;
    if (s.shake > 0) s.shake = Math.max(0, s.shake - realDt);
    if (s.banner) {
      s.banner.timer -= realDt;
      if (s.banner.timer <= 0) s.banner = null;
    }

    if (s.time > 0) {
      if (s.webBombCooldown > 0) s.webBombCooldown = Math.max(0, s.webBombCooldown - realDt);
    }

    // Recarga automática das 4 cargas de teia (2.0s normal, 2.4s no Nível 3)
    const h = s.hero;
    if (h.webCharges < h.maxWebCharges) {
      h.webRechargeTimer += realDt;
      if (h.webRechargeTimer >= s.threat.webRecharge) {
        h.webRechargeTimer -= s.threat.webRecharge;
        h.webCharges += 1;
      }
    } else {
      h.webRechargeTimer = 0;
    }

    // Estado PERIGO CRÍTICO (< 30% de vida)
    s.criticalDanger = h.hp > 0 && h.hp < h.maxHp * 0.3;
    if (s.criticalDanger && s.phase === 'fight') {
      this.heartbeatTimer -= realDt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = 0.85;
        this.sfx('heartbeat');
      }
    }

    if (s.phase === 'fight') {
      this.handleInput();
      this.updateHero(dt);
      this.updateEnemies(dt);
      this.updateProjectiles(dt);
      this.checkSpiderSense();
      this.updateWaves(realDt);
    } else {
      this.presses = [];
      this.updateHero(dt);
      this.updateDeadEnemies(dt);
      s.phaseTimer -= realDt;
      if (s.phaseTimer <= 0 && !this.ended) this.finish();
    }

    if (s.combo.count > 0) {
      s.combo.timer -= dt;
      if (s.combo.timer <= 0) s.combo.count = 0;
    }
    this.updateFx(dt);

    this.hudTimer += realDt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  // ------------------------------------------------------------ Input
  private heroFree(): boolean {
    const st = this.state.hero.state;
    return st === 'idle' || st === 'run' || st === 'jump' || st === 'webshot';
  }

  private handleInput() {
    const queue = this.presses;
    this.presses = [];
    for (const action of queue) {
      if (action === 'jump') this.tryJump();
      else if (action === 'attack') this.tryAttack();
      else if (action === 'web') this.tryWebShot();
      else if (action === 'dodge') this.tryDodge();
      else if (action === 'zip') this.tryZip();
      else if (action === 'focus') this.tryFinisher();
      else if (action === 'bomb') this.tryWebBomb();
      else if (action === 'swing') this.trySwing();
    }
  }

  private tryJump() {
    const h = this.state.hero;
    if (h.onGround && this.heroFree()) {
      h.vy = RULES.JUMP_VELOCITY;
      h.onGround = false;
      h.airCombo = 0;
    }
  }

  private tryAttack() {
    const s = this.state;
    const h = s.hero;

    // Combate aéreo: 1º toque = giro aéreo (suspende), 2º toque = Bate-Estaca!
    if (!h.onGround) {
      if (h.state === 'jump' || h.state === 'airSpin') {
        if (h.airCombo === 0) {
          h.airCombo = 1;
          h.state = 'airSpin';
          h.stateTimer = RULES.AIR_SPIN_TIME;
          h.vy = -115;
          h.attackHasHit = false;
          this.sfx('swing');
        } else {
          h.state = 'slam';
          h.stateTimer = 0.6;
          h.vy = RULES.SLAM_VY;
          h.vx = 0;
          this.sfx('whoosh');
        }
      }
      return;
    }

    const canChain = h.state === 'attack' && h.stateTimer <= RULES.PUNCH_CHAIN;
    if (!this.heroFree() && !canChain) return;

    const recent = s.time - h.lastAttackAt < 0.75;
    h.comboStep = canChain || recent ? (h.comboStep + 1) % 3 : 0;
    if (this.held.left) h.facing = -1;
    else if (this.held.right) h.facing = 1;

    h.state = 'attack';
    h.stateTimer = RULES.PUNCH_TIME;
    h.attackHasHit = false;
    h.lastAttackAt = s.time;
    this.sfx('swing');
  }

  private tryWebShot() {
    const s = this.state;
    const h = s.hero;
    if (h.webCharges <= 0) return;
    if (!(this.heroFree() || h.state === 'attack')) return;

    if (this.held.left) h.facing = -1;
    else if (this.held.right) h.facing = 1;

    h.webCharges -= 1;
    if (h.onGround) {
      h.state = 'webshot';
      h.stateTimer = 0.16;
    }
    s.webs.push(new WebProjectile(h.x + h.facing * 7, h.y - 11, h.facing * RULES.WEB_SPEED));
    this.sfx('web');
    this.emitHud();
  }

  private tryWebBomb() {
    const s = this.state;
    const h = s.hero;
    if (s.webBombCooldown > 0) return;
    if (!(this.heroFree() || h.state === 'attack')) return;

    if (this.held.left) h.facing = -1;
    else if (this.held.right) h.facing = 1;

    s.webBombCooldown = RULES.BOMB_COOLDOWN;
    if (h.onGround) {
      h.state = 'webshot';
      h.stateTimer = 0.18;
    }
    s.webBombs.push(
      new WebBombProjectile(
        h.x + h.facing * 6,
        h.y - 14,
        h.facing * RULES.BOMB_VX,
        RULES.BOMB_VY,
      ),
    );
    this.sfx('web');
    this.emitHud();
  }

  private trySwing() {
    const s = this.state;
    const h = s.hero;
    if (h.state === 'hurt' || h.state === 'finisher' || h.state === 'down' || h.state === 'swing') return;

    if (this.held.left) h.facing = -1;
    else if (this.held.right) h.facing = 1;

    h.state = 'swing';
    h.stateTimer = RULES.SWING_TIME;
    h.invuln = Math.max(h.invuln, 0.34);
    h.swingAnchorX = clamp(h.x + h.facing * 75, 24, WORLD.W - 24);
    h.swingHits.clear();
    h.onGround = false;
    this.sfx('whoosh');
  }

  private tryDodge() {
    const s = this.state;
    const h = s.hero;
    if (
      h.state === 'hurt' ||
      h.state === 'zip' ||
      h.state === 'finisher' ||
      h.state === 'down' ||
      h.state === 'dodge'
    ) {
      return;
    }

    const perfect = s.senseTimer > 0;
    const nearestEnemy = s.enemies
      .filter((e) => e.alive)
      .sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];

    if (perfect && nearestEnemy) {
      h.dodgeDir = nearestEnemy.x >= h.x ? 1 : -1;
      h.vy = RULES.DODGE_VAULT_VY;
      h.onGround = false;
    } else {
      h.dodgeDir = this.held.left ? -1 : this.held.right ? 1 : h.facing === 1 ? -1 : 1;
    }

    h.state = 'dodge';
    h.stateTimer = RULES.DODGE_TIME;
    h.invuln = Math.max(h.invuln, RULES.DODGE_TIME + (perfect ? 0.35 : 0));
    this.sfx('whoosh');

    if (perfect) {
      s.stats.perfectDodges += 1;
      s.stats.score += 180;
      s.focus = Math.min(RULES.FOCUS_MAX, s.focus + RULES.FOCUS_PERFECT);
      s.slowMoTimer = RULES.PERFECT_SLOWMO;
      s.senseTimer = 0;
      s.senseSource = null;
      this.text(h.x, h.y - 26, 'PERFEITO!', '#ffe066');
      this.sfx('perfect');
      this.emitHud();
    }
  }

  private tryZip() {
    const s = this.state;
    const h = s.hero;
    if (s.zipCooldown > 0 || !(this.heroFree() || h.state === 'attack')) return;
    const target = findZipTarget(h, s.enemies);
    if (!target) return;

    h.state = 'zip';
    h.zipTargetId = target.id;
    h.stateTimer = 0.55;
    h.facing = target.x >= h.x ? 1 : -1;
    h.invuln = Math.max(h.invuln, 0.2);
    s.zipCooldown = RULES.ZIP_COOLDOWN;
    this.sfx('web');
  }

  private tryFinisher() {
    const s = this.state;
    const h = s.hero;
    if (s.focus < RULES.FOCUS_MAX || !(this.heroFree() || h.state === 'attack')) return;
    const target = findFinisherTarget(h, s.enemies);
    if (!target) return;

    s.focus = 0;
    const side = h.x <= target.x ? -1 : 1;
    h.x = clamp(target.x + side * (target.stats.w / 2 + 10), 10, WORLD.W - 10);
    h.facing = side === -1 ? 1 : -1;
    h.state = 'finisher';
    h.stateTimer = RULES.FINISHER_TIME;
    h.finisherDone = false;
    h.invuln = RULES.FINISHER_TIME + 0.4;
    s.shake = 0.32;
    s.banner = { text: 'EXPLOSÃO DE TEIA!', timer: 0.9, color: '#ffe066' };
    this.sfx('finisher');
    this.emitHud();
  }

  // ------------------------------------------------------------ Herói
  private updateHero(dt: number) {
    const s = this.state;
    const h = s.hero;
    h.animTime += dt;
    h.stateTimer -= dt;
    if (h.invuln > 0) h.invuln -= dt;
    if (s.zipCooldown > 0) s.zipCooldown -= dt;

    // Atualiza afterimages (rastros de movimento)
    for (const a of h.trail) a.life -= dt;
    h.trail = h.trail.filter((a) => a.life > 0);
    if (h.state === 'dodge' || h.state === 'zip' || h.state === 'swing') {
      this.trailTimer -= dt;
      if (this.trailTimer <= 0) {
        this.trailTimer = 0.04;
        h.trail.push({
          x: h.x,
          y: h.y,
          state: h.state,
          facing: h.facing,
          comboStep: h.comboStep,
          life: 0.2,
        });
      }
    }

    switch (h.state) {
      case 'attack': {
        h.vx *= 0.76;
        const elapsed = RULES.PUNCH_TIME - h.stateTimer;
        if (!h.attackHasHit && elapsed >= RULES.PUNCH_ACTIVE_START && elapsed <= RULES.PUNCH_ACTIVE_END) {
          const box = heroAttackBox(h);
          let hitAny = false;
          for (const e of s.enemies) {
            if (e.alive && overlaps(box, e.box)) {
              this.hitEnemy(e, 'punch', RULES.PUNCH_DAMAGE[h.comboStep]);
              hitAny = true;
            }
          }
          if (hitAny) h.attackHasHit = true;
        }
        if (h.stateTimer <= 0) h.state = 'idle';
        break;
      }

      case 'airSpin':
        h.vx = ((this.held.right ? 1 : 0) - (this.held.left ? 1 : 0)) * RULES.RUN_SPEED * 0.85;
        if (!h.attackHasHit) {
          h.attackHasHit = true;
          for (const e of s.enemies) {
            if (e.alive && Math.abs(e.x - h.x) <= RULES.AIR_SPIN_RADIUS + e.stats.w / 2 && Math.abs(e.y - h.y) <= 28) {
              this.hitEnemy(e, 'punch', RULES.AIR_SPIN_DAMAGE);
              if (e.alive && e.kind !== 'brutamontes' && e.kind !== 'lider') {
                e.vy = -170;
                e.onGround = false;
              }
            }
          }
        }
        if (h.stateTimer <= 0) h.state = h.onGround ? 'idle' : 'jump';
        break;

      case 'slam':
        h.vx = 0;
        h.vy = RULES.SLAM_VY;
        break;

      case 'swing': {
        const progress = 1 - Math.max(0, h.stateTimer) / RULES.SWING_TIME;
        h.vx = h.facing * RULES.SWING_SPEED;
        h.vy = (progress - 0.5) * 260;
        for (const e of s.enemies) {
          if (e.alive && !h.swingHits.has(e.id) && overlaps(h.box, e.box)) {
            h.swingHits.add(e.id);
            this.hitEnemy(e, 'zip', RULES.SWING_DAMAGE);
          }
        }
        if (h.stateTimer <= 0) h.state = h.onGround ? 'idle' : 'jump';
        break;
      }

      case 'webshot':
        h.vx *= 0.7;
        if (h.stateTimer <= 0) h.state = h.onGround ? 'idle' : 'jump';
        break;

      case 'dodge':
        h.vx = h.dodgeDir * RULES.DODGE_SPEED * (0.35 + Math.max(0, h.stateTimer) / RULES.DODGE_TIME);
        if (h.stateTimer <= 0) h.state = 'idle';
        break;

      case 'zip': {
        const target = s.enemies.find((e) => e.id === h.zipTargetId);
        if (!target || !target.alive || h.stateTimer <= 0) {
          h.state = 'idle';
          h.zipTargetId = null;
          break;
        }
        const dx = target.x - h.x;
        if (Math.abs(dx) <= target.stats.w / 2 + h.w / 2 + 4) {
          h.vx = 0;
          this.hitEnemy(target, 'zip', RULES.ZIP_DAMAGE);
          h.state = 'attack';
          h.comboStep = 2;
          h.stateTimer = 0.14;
          h.attackHasHit = true;
          h.zipTargetId = null;
        } else {
          h.facing = dx >= 0 ? 1 : -1;
          h.vx = h.facing * RULES.ZIP_SPEED;
          h.vy = (WORLD.GROUND - h.y) * 6;
        }
        break;
      }

      case 'hurt':
        h.vx *= 0.9;
        if (h.stateTimer <= 0) h.state = 'idle';
        break;

      case 'finisher':
        h.vx = 0;
        if (!h.finisherDone && h.stateTimer <= RULES.FINISHER_TIME * 0.55) {
          h.finisherDone = true;
          for (const e of s.enemies) {
            if (e.alive && Math.abs(e.x - h.x) <= RULES.FINISHER_RADIUS) {
              this.hitEnemy(e, 'finisher', 999);
            }
          }
          s.shake = 0.38;
        }
        if (h.stateTimer <= 0) h.state = 'idle';
        break;

      case 'down':
        h.vx *= 0.9;
        break;

      default: {
        const dir = s.phase === 'fight' ? (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0) : 0;
        h.vx = dir * RULES.RUN_SPEED;
        if (dir !== 0) h.facing = dir > 0 ? 1 : -1;
        h.state = !h.onGround ? 'jump' : dir !== 0 ? 'run' : 'idle';
      }
    }

    if (h.state !== 'zip' && h.state !== 'swing') h.vy += WORLD.GRAVITY * dt;
    h.x = clamp(h.x + h.vx * dt, 8, WORLD.W - 8);
    h.y += h.vy * dt;
    if (h.y >= WORLD.GROUND) {
      const wasSlam = h.state === 'slam';
      h.y = WORLD.GROUND;
      h.vy = 0;
      h.onGround = true;
      h.airCombo = 0;
      if (wasSlam) {
        h.state = 'idle';
        s.shake = Math.max(s.shake, 0.28);
        this.sparks(h.x, WORLD.GROUND - 2, '#eaf6ff', 10);
        this.text(h.x, h.y - 24, 'BATE-ESTACA!', '#ffe066');
        this.sfx('finisher');
        for (const e of s.enemies) {
          if (e.alive && Math.abs(e.x - h.x) <= RULES.SLAM_RADIUS) {
            this.hitEnemy(e, 'zip', RULES.SLAM_DAMAGE);
          }
        }
      }
    } else {
      h.onGround = false;
    }
  }

  private hitEnemy(e: Enemy, source: DamageSource, damage: number) {
    const s = this.state;
    const h = s.hero;
    const dir = e.x >= h.x ? 1 : -1;

    if (!canDamage(h, e, source)) {
      this.text(e.x, e.y - e.stats.h - 6, 'BLOQUEIO!', '#9aa3ad');
      this.sparks(e.x - dir * 6, e.y - 14, '#cccccc', 4);
      e.vx = dir * 16;
      h.vx = -dir * 75;
      this.sfx('block');
      return;
    }

    e.hp -= damage;
    e.hurtFlash = 0.12;
    const isHeavy = source === 'finisher' || source === 'zip' || h.comboStep === 2;
    e.vx = dir * RULES.KNOCKBACK * (isHeavy ? 1.45 : 1) * (e.stats.armored ? 0.45 : 1);

    s.focus = registerHit(s.combo, s.focus, RULES.FOCUS_PER_HIT);
    s.stats.hits += 1;
    s.stats.score += Math.round(15 * comboMultiplier(s.combo.count));

    if (e.state !== 'webbed' && (!e.stats.armored || source !== 'punch')) {
      e.state = 'hurt';
      e.stateTimer = 0.24;
    }

    this.sparks(e.x - dir * 4, e.y - e.stats.h * 0.6, isHeavy ? '#ffe066' : '#ffffff', isHeavy ? 8 : 5);
    // Hitstop de 45ms no impacto forte, 110ms no Finalizador
    this.hitStop = source === 'finisher' ? 0.11 : isHeavy ? 0.045 : 0.025;
    s.shake = Math.max(s.shake, source === 'finisher' ? 0.34 : isHeavy ? 0.14 : 0.05);
    this.sfx('hit');

    if (e.hp <= 0) {
      e.state = 'dead';
      e.deadTimer = 0;
      e.vy = -155;
      e.vx = dir * 110;
      s.stats.score += e.stats.score;
      s.shake = Math.max(s.shake, 0.16);
      this.text(e.x, e.y - e.stats.h - 8, 'NOCAUTE!', '#39ff14');
    }
  }

  private damageHero(damage: number, dir: number): boolean {
    const s = this.state;
    const h = s.hero;
    if (h.invuln > 0 || h.state === 'dodge' || h.state === 'finisher' || h.state === 'down') return false;

    const scaledDamage = Math.round(damage * s.threat.dmgMult);
    h.hp = Math.max(0, h.hp - scaledDamage);
    s.stats.damageTaken += scaledDamage;
    s.combo.count = 0;
    s.combo.timer = 0;
    h.vx = dir * 115;
    h.vy = -115;
    h.state = 'hurt';
    h.stateTimer = 0.34;
    h.invuln = 0.75;
    h.zipTargetId = null;
    s.shake = 0.22;
    this.sparks(h.x, h.y - 10, '#ff2e4d', 6);
    this.text(h.x, h.y - 24, `-${scaledDamage}`, '#ff2e4d');
    this.sfx('hurt');

    if (h.hp <= 0) {
      h.state = 'down';
      s.phase = 'defeat';
      s.phaseTimer = 1.6;
      s.banner = { text: 'DERROTA', timer: 3, color: '#ff2e4d' };
      this.sfx('defeat');
    }
    return true;
  }

  // ------------------------------------------------------------ Inimigos & Projéteis
  private updateEnemies(dt: number) {
    const s = this.state;
    const h = s.hero;
    const spdMult = s.threat.speedMult * (s.wave >= 2 ? 1.1 : 1.0);

    for (const e of s.enemies) {
      e.animTime += dt;
      if (e.hurtFlash > 0) e.hurtFlash -= dt;
      if (e.webbed > 0) e.webbed = Math.max(0, e.webbed - dt);

      if (e.state === 'dead') {
        this.updateDead(e, dt);
        continue;
      }

      e.stateTimer -= dt;
      e.attackCooldown -= dt * s.threat.speedMult;
      const st = e.stats;
      const dx = h.x - e.x;
      const adx = Math.abs(dx);
      const heroTargetable = h.state !== 'down';
      const moveSpeed = st.speed * spdMult;

      switch (e.state) {
        case 'spawn':
          e.vx = e.facing * moveSpeed * 1.35;
          if (e.x > 16 && e.x < WORLD.W - 16) e.state = 'approach';
          break;

        case 'approach':
          e.facing = dx >= 0 ? 1 : -1;
          if (e.kind === 'atirador') {
            if (adx < st.preferredDist - 22) e.vx = -e.facing * moveSpeed;
            else if (adx > st.preferredDist + 22) e.vx = e.facing * moveSpeed;
            else e.vx = 0;
            if (e.attackCooldown <= 0 && heroTargetable) this.startWindup(e);
          } else {
            // Inimigo Ágil faz dash rápido quando a distância é média
            if (e.kind === 'agil') {
              e.dashCooldown -= dt;
              if (e.dashCooldown <= 0 && adx > 38 && adx < 140 && e.onGround) {
                e.dashCooldown = 2.1;
                e.vx = e.facing * moveSpeed * 2.1;
                e.vy = -140;
                e.onGround = false;
              }
            }
            if (adx > meleeReach(e) + h.w / 2 - 2) {
              if (e.onGround) e.vx = e.facing * moveSpeed;
            } else {
              e.vx = 0;
              if (e.attackCooldown <= 0 && heroTargetable) this.startWindup(e);
            }
          }
          break;

        case 'windup':
          e.vx = 0;
          if (e.stateTimer <= 0) {
            e.state = 'attack';
            e.stateTimer = st.attackTime;
            e.attackHasHit = false;
            if (e.kind === 'atirador') {
              s.bullets.push(new BulletProjectile(e.x + e.facing * 9, e.y - 12, e.facing * 180, st.damage));
              this.sfx('shoot');
            }
          }
          break;

        case 'attack':
          if (e.kind === 'brutamontes' || e.kind === 'lider') e.vx = e.facing * 72 * s.threat.speedMult;
          if (e.kind !== 'atirador' && !e.attackHasHit && overlaps(enemyAttackBox(e), h.box)) {
            e.attackHasHit = true;
            this.damageHero(st.damage, e.facing);
          }
          if (e.stateTimer <= 0) {
            e.state = 'recover';
            e.stateTimer = st.recover / s.threat.speedMult;
            e.attackCooldown = (st.recover + st.cooldown) / s.threat.speedMult;
            e.vx = 0;
          }
          break;

        case 'webbed':
          e.vx *= 0.8;
          if (e.webbed <= 0) e.state = 'approach';
          break;

        case 'recover':
        case 'hurt':
          e.vx *= 0.85;
          if (e.stateTimer <= 0) e.state = e.webbed > 0 ? 'webbed' : 'approach';
          break;
      }

      // Gravidade para inimigos (usada no pulo do Ágil sobre tiros de teia)
      if (!e.onGround || e.vy !== 0) {
        e.vy += WORLD.GRAVITY * dt;
        e.y += e.vy * dt;
        if (e.y >= WORLD.GROUND) {
          e.y = WORLD.GROUND;
          e.vy = 0;
          e.onGround = true;
        }
      }

      e.x += e.vx * dt;
      if (e.state !== 'spawn') e.x = clamp(e.x, 8, WORLD.W - 8);
    }

    const living = s.enemies.filter((e) => e.alive && e.state !== 'spawn');
    for (let i = 0; i < living.length; i++) {
      for (let j = i + 1; j < living.length; j++) {
        const a = living[i];
        const b = living[j];
        const min = (a.stats.w + b.stats.w) / 2;
        const d = b.x - a.x;
        if (Math.abs(d) < min) {
          const push = (min - Math.abs(d)) / 2;
          const sgn = d === 0 ? 1 : Math.sign(d);
          a.x -= sgn * push;
          b.x += sgn * push;
        }
      }
    }

    s.enemies = s.enemies.filter((e) => !(e.state === 'dead' && e.deadTimer > 1.1));
  }

  private startWindup(e: Enemy) {
    e.state = 'windup';
    e.stateTimer = e.stats.windup / this.state.threat.speedMult;
    e.vx = 0;
    e.sensed = false;
  }

  private updateDead(e: Enemy, dt: number) {
    e.deadTimer += dt;
    e.vy += WORLD.GRAVITY * dt;
    e.x += e.vx * dt;
    e.y = Math.min(WORLD.GROUND, e.y + e.vy * dt);
    if (e.y >= WORLD.GROUND) e.vx *= 0.85;
  }

  private updateDeadEnemies(dt: number) {
    for (const e of this.state.enemies) if (e.state === 'dead') this.updateDead(e, dt);
  }

  private updateProjectiles(dt: number) {
    const s = this.state;
    const h = s.hero;

    // Tiros inimigos
    for (const b of s.bullets) {
      b.x += b.vx * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < -10 || b.x > WORLD.W + 10) {
        b.alive = false;
      } else if (overlaps(b.box, h.box) && this.damageHero(b.damage, b.vx >= 0 ? 1 : -1)) {
        b.alive = false;
      }
    }
    s.bullets = s.bullets.filter((b) => b.alive);

    // Disparos de teia do herói
    for (const w of s.webs) {
      w.x += w.vx * dt;
      w.life -= dt;
      if (w.life <= 0 || w.x < -10 || w.x > WORLD.W + 10) {
        w.alive = false;
        continue;
      }

      // Inimigo Ágil pula tiros de teia se não estiver atordoado/preso
      for (const e of s.enemies) {
        if (
          e.kind === 'agil' &&
          e.alive &&
          e.onGround &&
          e.state !== 'webbed' &&
          e.state !== 'hurt' &&
          e.webbed <= 0
        ) {
          const approaching = (e.x - w.x) * w.vx > 0 && Math.abs(e.x - w.x) < 34;
          if (approaching) {
            e.vy = -255;
            e.onGround = false;
            this.text(e.x, e.y - 22, 'PULOU!', '#00f0ff');
          }
        }
      }

      for (const e of s.enemies) {
        if (e.alive && overlaps(w.box, e.box)) {
          w.alive = false;
          e.webbed = RULES.WEB_STUN;
          e.state = 'webbed';
          e.stateTimer = RULES.WEB_STUN;
          e.vx = 0;
          this.sparks(e.x, e.y - e.stats.h * 0.5, '#eaf6ff', 5);
          this.text(e.x, e.y - e.stats.h - 6, 'PRESO!', '#eaf6ff');
          this.sfx('webHit');
          break;
        }
      }
    }
    s.webs = s.webs.filter((w) => w.alive);

    // Bombas de teia em arco (explodem no chão ou inimigo, prendendo em área por 3s)
    for (const bomb of s.webBombs) {
      bomb.x += bomb.vx * dt;
      bomb.vy += WORLD.GRAVITY * 0.65 * dt;
      bomb.y += bomb.vy * dt;

      const hitGround = bomb.y >= WORLD.GROUND;
      const hitEnemy = s.enemies.some((e) => e.alive && overlaps(bomb.box, e.box));
      if (hitGround || hitEnemy || bomb.x < 0 || bomb.x > WORLD.W) {
        bomb.alive = false;
        const cx = clamp(bomb.x, 10, WORLD.W - 10);
        const cy = Math.min(WORLD.GROUND, bomb.y);
        s.webAreas.push({ x: cx, y: cy, radius: RULES.BOMB_RADIUS, life: 0.65 });
        this.sparks(cx, cy - 4, '#eaf6ff', 10);
        this.sfx('webHit');
        for (const e of s.enemies) {
          if (e.alive && Math.abs(e.x - cx) <= RULES.BOMB_RADIUS) {
            e.webbed = RULES.BOMB_STUN;
            e.state = 'webbed';
            e.stateTimer = RULES.BOMB_STUN;
            e.vx = 0;
            this.text(e.x, e.y - e.stats.h - 6, 'PRESO!', '#eaf6ff');
          }
        }
      }
    }
    s.webBombs = s.webBombs.filter((b) => b.alive);

    for (const area of s.webAreas) area.life -= dt;
    s.webAreas = s.webAreas.filter((a) => a.life > 0);
  }

  // ------------------------------------------------------------ Sentido-Aranha
  private checkSpiderSense() {
    const s = this.state;
    const h = s.hero;
    if (s.senseTimer > 0 || s.senseCooldown > 0) return;
    if (h.invuln > 0 || h.state === 'dodge' || h.state === 'finisher' || h.state === 'down') return;

    const threat = detectThreat(h, s.enemies, s.bullets, s.threat.senseLead);
    if (!threat) return;
    s.senseTimer = s.threat.senseWindow;
    s.senseCooldown = s.threat.senseWindow + 0.42;
    s.senseSource = threat;
    this.sfx('sense');
  }

  // ------------------------------------------------------------ Ondas & Fim
  private spawnWave(index: number) {
    const s = this.state;
    const kinds = this.waves[index] ?? [];
    s.wave = index + 1;

    let shooterCount = 0;
    kinds.forEach((kind, j) => {
      const fromRight = j % 2 === 0;
      const offset = 14 + Math.floor(j / 2) * 24;
      // Na Onda 2, os 2 Atiradores alternam os disparos
      const staggeredCooldown =
        kind === 'atirador' ? (shooterCount++ % 2 === 0 ? 0.6 : 1.7) : undefined;
      const enemy = new Enemy(kind, fromRight ? WORLD.W + offset : -offset, staggeredCooldown);
      enemy.facing = fromRight ? -1 : 1;
      s.enemies.push(enemy);
    });

    const bannerText =
      s.wave === 1
        ? `ONDA 1/${s.totalWaves} — AQUECIMENTO!`
        : s.wave === 2
          ? `ONDA 2/${s.totalWaves} — REFORÇOS CHEGANDO!`
          : s.threat.level === 3
            ? 'ONDA FINAL — LÍDER DETECTADO!'
            : 'ONDA FINAL — INVASÃO TOTAL!';

    s.banner = {
      text: bannerText,
      timer: 1.45,
      color: s.wave === s.totalWaves ? '#ffb703' : '#39ff14',
    };
    this.sfx('wave');
  }

  private updateWaves(realDt: number) {
    const s = this.state;
    if (s.enemies.some((e) => e.alive)) return;

    if (s.wave >= s.totalWaves) {
      s.phase = 'victory';
      s.phaseTimer = 1.4;
      s.banner = { text: 'OCORRÊNCIA NEUTRALIZADA!', timer: 2.5, color: '#39ff14' };
      this.sfx('victory');
      return;
    }

    this.waveDelay += realDt;
    if (this.waveDelay >= 1.1) {
      this.waveDelay = 0;
      this.spawnWave(s.wave);
    }
  }

  private finish() {
    const s = this.state;
    this.ended = true;
    const victory = s.phase === 'victory';
    const score = s.stats.score + s.combo.best * 20 + (victory ? 500 + s.hero.hp * 5 : 0);
    this.emitHud();
    this.config.onEnd?.({
      victory,
      score,
      bestCombo: s.combo.best,
      perfectDodges: s.stats.perfectDodges,
      hits: s.stats.hits,
      time: Math.max(1, Math.round(s.time)),
      xpEarned: victory ? s.threat.xpReward : 0,
    });
  }

  // ------------------------------------------------------------ FX & HUD
  private updateFx(dt: number) {
    const s = this.state;
    for (const p of s.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 300 * dt;
      p.life -= dt;
    }
    s.particles = s.particles.filter((p) => p.life > 0);

    for (const t of s.texts) {
      t.y -= 20 * dt;
      t.life -= dt;
    }
    s.texts = s.texts.filter((t) => t.life > 0);
  }

  private sparks(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      this.state.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 150,
        vy: -Math.random() * 115,
        life: 0.24 + Math.random() * 0.2,
        color,
        size: Math.random() < 0.5 ? 1 : 2,
      });
    }
  }

  private text(x: number, y: number, text: string, color: string) {
    this.state.texts.push({ x, y, text, color, life: 0.9 });
  }

  private sfx(name: SfxName) {
    this.config.onSfx?.(name);
  }

  private emitHud() {
    const s = this.state;
    const h = s.hero;
    this.config.onHud?.({
      hp: h.hp,
      maxHp: h.maxHp,
      webCharges: h.webCharges,
      maxWebCharges: h.maxWebCharges,
      focus: Math.round(s.focus),
      focusReady: s.focus >= RULES.FOCUS_MAX,
      zipReady: s.zipCooldown <= 0,
      bombCooldown: s.webBombCooldown,
      bombMaxCooldown: RULES.BOMB_COOLDOWN,
      combo: s.combo.count,
      wave: s.wave,
      totalWaves: s.totalWaves,
      senseActive: s.senseTimer > 0,
      criticalDanger: s.criticalDanger,
    });
  }
}
