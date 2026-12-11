/**
 * Motor de combate isolado: loop com requestAnimationFrame, delta time,
 * câmera lenta (timeScale) e hit-stop. Não conhece React — a UI só
 * envia input (setHeld/press) e recebe callbacks (onHud/onEnd/onSfx).
 */
import {
  Enemy,
  Projectile,
  WORLD,
  createGameState,
  type EnemyKind,
  type GameState,
} from './entities';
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
import { render } from './renderer';

export type HeldKey = 'left' | 'right';
export type ActionKey = 'jump' | 'attack' | 'dodge' | 'web' | 'focus';
export type SfxName =
  | 'swing' | 'hit' | 'block' | 'hurt' | 'whoosh' | 'sense' | 'perfect'
  | 'shoot' | 'finisher' | 'wave' | 'victory' | 'defeat';

export interface CombatResult {
  victory: boolean;
  score: number;
  bestCombo: number;
  perfectDodges: number;
  hits: number;
  time: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  focus: number;
  focusReady: boolean;
  zipReady: boolean;
  combo: number;
  wave: number;
  totalWaves: number;
  senseActive: boolean;
}

export interface EngineConfig {
  waves: EnemyKind[][];
  onEnd?: (result: CombatResult) => void;
  onHud?: (hud: HudSnapshot) => void;
  onSfx?: (name: SfxName) => void;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export class CombatEngine {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly config: EngineConfig;
  private state: GameState;
  private raf = 0;
  private last = 0;
  private running = false;
  private ended = false;
  private held: Record<HeldKey, boolean> = { left: false, right: false };
  private presses: ActionKey[] = [];
  private hudTimer = 0;
  private waveDelay = 0;
  private hitStop = 0;

  constructor(canvas: HTMLCanvasElement, config: EngineConfig) {
    canvas.width = WORLD.W;
    canvas.height = WORLD.H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível');
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;
    this.config = config;
    this.state = createGameState(config.waves.length);
  }

  // ------------------------------------------------------------ API pública
  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    if (this.state.wave === 0) this.spawnWave(0);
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
    if (this.presses.length < 8) this.presses.push(action);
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

    // Câmera lenta suave: Sentido-Aranha e golpe final reduzem o timeScale.
    const target = s.senseTimer > 0 ? RULES.SENSE_TIMESCALE : s.hero.state === 'finisher' ? 0.35 : 1;
    s.timeScale += (target - s.timeScale) * Math.min(1, realDt * 14);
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
    if (this.hudTimer >= 0.1) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  // ------------------------------------------------------------ Input
  private heroFree() {
    const st = this.state.hero.state;
    return st === 'idle' || st === 'run' || st === 'jump';
  }

  private handleInput() {
    const presses = this.presses;
    this.presses = [];
    for (const a of presses) {
      if (a === 'jump') this.tryJump();
      else if (a === 'attack') this.tryAttack();
      else if (a === 'dodge') this.tryDodge();
      else if (a === 'web') this.tryZip();
      else if (a === 'focus') this.tryFinisher();
    }
  }

  private tryJump() {
    const h = this.state.hero;
    if (h.onGround && this.heroFree()) {
      h.vy = RULES.JUMP_VELOCITY;
      h.onGround = false;
    }
  }

  private tryAttack() {
    const s = this.state;
    const h = s.hero;
    const canChain = h.state === 'attack' && h.stateTimer <= RULES.PUNCH_CHAIN;
    if (!this.heroFree() && !canChain) return;
    const recent = s.time - h.lastAttackAt < 0.7;
    h.comboStep = canChain || recent ? (h.comboStep + 1) % 3 : 0;
    if (this.held.left) h.facing = -1;
    else if (this.held.right) h.facing = 1;
    h.state = 'attack';
    h.stateTimer = RULES.PUNCH_TIME;
    h.attackHasHit = false;
    h.lastAttackAt = s.time;
    this.sfx('swing');
  }

  private tryDodge() {
    const s = this.state;
    const h = s.hero;
    if (h.state === 'hurt' || h.state === 'zip' || h.state === 'finisher' || h.state === 'down' || h.state === 'dodge') return;
    h.dodgeDir = this.held.left ? -1 : this.held.right ? 1 : -h.facing;
    h.state = 'dodge';
    h.stateTimer = RULES.DODGE_TIME;
    h.invuln = Math.max(h.invuln, RULES.DODGE_TIME);
    this.sfx('whoosh');

    if (s.senseTimer > 0) {
      // ESQUIVA PERFEITA — atordoa o atacante e enche o Foco
      s.stats.perfectDodges++;
      s.stats.score += 150;
      s.focus = Math.min(RULES.FOCUS_MAX, s.focus + RULES.FOCUS_PERFECT);
      h.invuln = RULES.DODGE_TIME + 0.35;
      const src = s.senseSource;
      if (src?.type === 'enemy') {
        const e = s.enemies.find((en) => en.id === src.id);
        if (e?.alive) {
          e.state = 'stunned';
          e.stateTimer = RULES.PERFECT_STUN;
          e.vx = 0;
        }
      }
      s.senseTimer = Math.min(s.senseTimer, 0.12);
      this.text(h.x, h.y - 26, 'ESQUIVA PERFEITA!', '#7df9ff');
      this.sfx('perfect');
    }
  }

  private tryZip() {
    const s = this.state;
    const h = s.hero;
    if (s.zipCooldown > 0 || !(this.heroFree() || h.state === 'attack')) return;
    const t = findZipTarget(h, s.enemies);
    if (!t) return;
    h.state = 'zip';
    h.zipTargetId = t.id;
    h.stateTimer = 0.6;
    h.facing = t.x > h.x ? 1 : -1;
    h.invuln = Math.max(h.invuln, 0.15);
    s.zipCooldown = RULES.ZIP_COOLDOWN;
    this.sfx('whoosh');
  }

  private tryFinisher() {
    const s = this.state;
    const h = s.hero;
    if (s.focus < RULES.FOCUS_MAX || !(this.heroFree() || h.state === 'attack')) return;
    const t = findFinisherTarget(h, s.enemies);
    if (!t) return;
    s.focus = 0;
    const side = h.x <= t.x ? -1 : 1;
    h.x = clamp(t.x + side * (t.stats.w / 2 + 8), 8, WORLD.W - 8);
    h.facing = -side;
    h.state = 'finisher';
    h.stateTimer = RULES.FINISHER_TIME;
    h.finisherDone = false;
    h.invuln = RULES.FINISHER_TIME + 0.4;
    s.shake = 0.3;
    s.banner = { text: 'GOLPE FINAL!', timer: 1, color: '#ffe066' };
    this.sfx('finisher');
  }

  // ------------------------------------------------------------ Herói
  private updateHero(dt: number) {
    const s = this.state;
    const h = s.hero;
    h.animTime += dt;
    h.stateTimer -= dt;
    if (h.invuln > 0) h.invuln -= dt;
    if (s.zipCooldown > 0) s.zipCooldown -= dt;

    switch (h.state) {
      case 'attack': {
        h.vx *= 0.75;
        const elapsed = RULES.PUNCH_TIME - h.stateTimer;
        if (!h.attackHasHit && elapsed >= RULES.PUNCH_ACTIVE_START && elapsed <= RULES.PUNCH_ACTIVE_END) {
          const box = heroAttackBox(h);
          let any = false;
          for (const e of s.enemies) {
            if (e.alive && overlaps(box, e.box)) {
              this.hitEnemy(e, 'punch', RULES.PUNCH_DAMAGE[h.comboStep]);
              any = true;
            }
          }
          if (any) h.attackHasHit = true;
        }
        if (h.stateTimer <= 0) h.state = 'idle';
        break;
      }
      case 'dodge':
        h.vx = h.dodgeDir * RULES.DODGE_SPEED * (0.3 + Math.max(0, h.stateTimer) / RULES.DODGE_TIME);
        if (h.stateTimer <= 0) h.state = 'idle';
        break;
      case 'zip': {
        const t = s.enemies.find((e) => e.id === h.zipTargetId);
        if (!t || !t.alive || h.stateTimer <= 0) {
          h.state = 'idle';
          h.zipTargetId = null;
          break;
        }
        const dx = t.x - h.x;
        if (Math.abs(dx) <= t.stats.w / 2 + h.w / 2 + 2) {
          h.vx = 0;
          this.hitEnemy(t, 'zip', RULES.ZIP_DAMAGE);
          if (t.alive) {
            t.state = 'stunned';
            t.stateTimer = RULES.ZIP_STUN;
            t.webbed = RULES.ZIP_STUN;
          }
          h.state = 'attack';
          h.comboStep = 2;
          h.stateTimer = 0.14;
          h.attackHasHit = true;
          h.zipTargetId = null;
        } else {
          h.facing = Math.sign(dx);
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
        if (!h.finisherDone && h.stateTimer <= RULES.FINISHER_TIME / 2) {
          h.finisherDone = true;
          for (const e of s.enemies) {
            if (e.alive && Math.abs(e.x - h.x) <= RULES.FINISHER_RADIUS) this.hitEnemy(e, 'finisher', 999);
          }
          s.shake = 0.4;
        }
        if (h.stateTimer <= 0) h.state = 'idle';
        break;
      case 'down':
        h.vx *= 0.9;
        break;
      default: {
        const dir = s.phase === 'fight' ? (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0) : 0;
        h.vx = dir * RULES.RUN_SPEED;
        if (dir) h.facing = dir;
        h.state = !h.onGround ? 'jump' : dir ? 'run' : 'idle';
      }
    }

    if (h.state !== 'zip') h.vy += WORLD.GRAVITY * dt;
    h.x = clamp(h.x + h.vx * dt, 8, WORLD.W - 8);
    h.y += h.vy * dt;
    if (h.y >= WORLD.GROUND) {
      h.y = WORLD.GROUND;
      h.vy = 0;
      h.onGround = true;
    } else {
      h.onGround = false;
    }
  }

  private hitEnemy(e: Enemy, source: DamageSource, damage: number) {
    const s = this.state;
    const h = s.hero;
    const dir = e.x >= h.x ? 1 : -1;

    if (!canDamage(e, source)) {
      this.text(e.x, e.y - e.stats.h - 6, 'BLOQUEIO', '#aaaaaa');
      this.sparks(e.x - dir * 6, e.y - 14, '#cccccc', 4);
      e.vx = dir * 20;
      h.vx = -dir * 80;
      this.sfx('block');
      return;
    }

    e.hp -= damage;
    e.hurtFlash = 0.12;
    e.vx = dir * RULES.KNOCKBACK * (e.stats.armored ? 0.4 : 1);
    s.focus = registerHit(s.combo, s.focus, RULES.FOCUS_PER_HIT);
    s.stats.hits++;
    s.stats.score += Math.round(10 * comboMultiplier(s.combo.count));
    if (s.combo.count === 5 || s.combo.count === 10 || s.combo.count === 20) {
      s.banner = { text: `COMBO x${s.combo.count}!`, timer: 0.9, color: '#ffe066' };
    }

    // Golpe interrompe o preparo de inimigos não blindados.
    if (e.state !== 'stunned' && (!e.stats.armored || source !== 'punch')) {
      e.state = 'hurt';
      e.stateTimer = 0.25;
    }

    this.sparks(e.x - dir * 4, e.y - e.stats.h * 0.6, source === 'finisher' ? '#ffe066' : '#ffffff', 6);
    this.hitStop = source === 'finisher' ? 0.12 : 0.045;
    s.shake = Math.max(s.shake, 0.08);
    this.sfx('hit');

    if (e.hp <= 0) {
      e.state = 'dead';
      e.deadTimer = 0;
      e.vy = -160;
      e.vx = dir * 110;
      s.stats.score += e.stats.score;
      this.text(e.x, e.y - e.stats.h - 8, 'NOCAUTE!', '#ffb000');
    }
  }

  private damageHero(damage: number, dir: number): boolean {
    const s = this.state;
    const h = s.hero;
    if (h.invuln > 0 || h.state === 'dodge' || h.state === 'finisher' || h.state === 'down') return false;
    h.hp = Math.max(0, h.hp - damage);
    s.stats.damageTaken += damage;
    s.combo.count = 0;
    s.combo.timer = 0;
    h.vx = dir * 120;
    h.vy = -120;
    h.state = 'hurt';
    h.stateTimer = 0.35;
    h.invuln = 0.75;
    h.zipTargetId = null;
    s.shake = 0.25;
    this.sparks(h.x, h.y - 10, '#ff4040', 6);
    this.text(h.x, h.y - 24, `-${damage}`, '#ff4d4d');
    this.sfx('hurt');
    if (h.hp <= 0) {
      h.state = 'down';
      s.phase = 'defeat';
      s.phaseTimer = 1.8;
      s.banner = { text: 'DERROTA', timer: 3, color: '#ff4d4d' };
      this.sfx('defeat');
    }
    return true;
  }

  // ------------------------------------------------------------ Inimigos
  private updateEnemies(dt: number) {
    const s = this.state;
    const h = s.hero;

    for (const e of s.enemies) {
      e.animTime += dt;
      if (e.hurtFlash > 0) e.hurtFlash -= dt;
      if (e.webbed > 0) e.webbed -= dt;
      if (e.state === 'dead') {
        this.updateDead(e, dt);
        continue;
      }
      e.stateTimer -= dt;
      e.attackCooldown -= dt;
      const st = e.stats;
      const dx = h.x - e.x;
      const adx = Math.abs(dx);
      const heroTargetable = h.state !== 'down';

      switch (e.state) {
        case 'spawn':
          e.vx = e.facing * st.speed * 1.4;
          if (e.x > 18 && e.x < WORLD.W - 18) e.state = 'approach';
          break;
        case 'approach':
          e.facing = dx >= 0 ? 1 : -1;
          if (e.kind === 'atirador') {
            if (adx < st.preferredDist - 25) e.vx = -e.facing * st.speed;
            else if (adx > st.preferredDist + 25) e.vx = e.facing * st.speed;
            else e.vx = 0;
            if (e.attackCooldown <= 0 && heroTargetable) this.startWindup(e);
          } else if (adx > meleeReach(e) + h.w / 2 - 2) {
            e.vx = e.facing * st.speed;
          } else {
            e.vx = 0;
            if (e.attackCooldown <= 0 && heroTargetable) this.startWindup(e);
          }
          break;
        case 'windup':
          e.vx = 0;
          if (e.stateTimer <= 0) {
            e.state = 'attack';
            e.stateTimer = st.attackTime;
            e.attackHasHit = false;
            if (e.kind === 'atirador') {
              s.projectiles.push(new Projectile(e.x + e.facing * 9, e.y - 12, e.facing * 175, st.damage));
              this.sfx('shoot');
            }
          }
          break;
        case 'attack':
          if (e.kind === 'brutamontes') e.vx = e.facing * 70;
          if (e.kind !== 'atirador' && !e.attackHasHit && overlaps(enemyAttackBox(e), h.box)) {
            e.attackHasHit = true;
            this.damageHero(st.damage, e.facing);
          }
          if (e.stateTimer <= 0) {
            e.state = 'recover';
            e.stateTimer = st.recover;
            e.attackCooldown = st.recover + st.cooldown;
            e.vx = 0;
          }
          break;
        case 'recover':
        case 'stunned':
        case 'hurt':
          e.vx *= 0.85;
          if (e.stateTimer <= 0) e.state = 'approach';
          break;
      }

      e.x += e.vx * dt;
      if (e.state !== 'spawn') e.x = clamp(e.x, 8, WORLD.W - 8);
    }

    // Separação simples para os inimigos não se empilharem.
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

    s.enemies = s.enemies.filter((e) => !(e.state === 'dead' && e.deadTimer > 1.2));
  }

  private startWindup(e: Enemy) {
    e.state = 'windup';
    e.stateTimer = e.stats.windup;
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
    for (const p of s.projectiles) {
      p.x += p.vx * dt;
      p.life -= dt;
      if (p.life <= 0 || p.x < -10 || p.x > WORLD.W + 10) p.alive = false;
      else if (overlaps(p.box, h.box) && this.damageHero(p.damage, Math.sign(p.vx))) p.alive = false;
    }
    s.projectiles = s.projectiles.filter((p) => p.alive);
  }

  // ------------------------------------------------------------ Sentido-Aranha
  private checkSpiderSense() {
    const s = this.state;
    const h = s.hero;
    if (s.senseTimer > 0 || s.senseCooldown > 0) return;
    if (h.invuln > 0 || h.state === 'dodge' || h.state === 'finisher' || h.state === 'down') return;
    const threat = detectThreat(h, s.enemies, s.projectiles);
    if (!threat) return;
    s.senseTimer = RULES.SENSE_WINDOW;
    s.senseCooldown = RULES.SENSE_WINDOW + 0.5;
    s.senseSource = threat;
    this.sfx('sense');
  }

  // ------------------------------------------------------------ Ondas / fim
  private spawnWave(index: number) {
    const s = this.state;
    const kinds = this.config.waves[index] ?? [];
    s.wave = index + 1;
    kinds.forEach((kind, j) => {
      const fromRight = j % 2 === 0;
      const offset = 14 + Math.floor(j / 2) * 22;
      const e = new Enemy(kind, fromRight ? WORLD.W + offset : -offset);
      e.facing = fromRight ? -1 : 1;
      s.enemies.push(e);
    });
    s.banner = { text: `ONDA ${s.wave}/${s.totalWaves}`, timer: 1.3, color: '#39ff6a' };
    this.sfx('wave');
  }

  private updateWaves(realDt: number) {
    const s = this.state;
    if (s.enemies.some((e) => e.alive)) return;
    if (s.wave >= s.totalWaves) {
      s.phase = 'victory';
      s.phaseTimer = 1.8;
      s.banner = { text: 'VITÓRIA!', timer: 3, color: '#39ff6a' };
      this.sfx('victory');
      return;
    }
    this.waveDelay += realDt;
    if (this.waveDelay >= 1.2) {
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
      time: Math.round(s.time),
    });
  }

  // ------------------------------------------------------------ Efeitos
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
      t.y -= 22 * dt;
      t.life -= dt;
    }
    s.texts = s.texts.filter((t) => t.life > 0);
  }

  private sparks(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      this.state.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 160,
        vy: -Math.random() * 120,
        life: 0.25 + Math.random() * 0.2,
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
    this.config.onHud?.({
      hp: s.hero.hp,
      maxHp: s.hero.maxHp,
      focus: s.focus,
      focusReady: s.focus >= RULES.FOCUS_MAX,
      zipReady: s.zipCooldown <= 0,
      combo: s.combo.count,
      wave: s.wave,
      totalWaves: s.totalWaves,
      senseActive: s.senseTimer > 0,
    });
  }
}
