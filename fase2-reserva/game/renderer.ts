/**
 * Renderização em pixel art usando apenas retângulos.
 * Cada personagem é uma lista de "peças" (x, y, w, h, cor) em coordenadas
 * locais — para trocar por sprites depois, basta substituir drawHero/drawEnemy
 * por ctx.drawImage de uma spritesheet mantendo a mesma assinatura.
 */
import { WORLD, type Enemy, type GameState, type Hero } from './entities';
import { RULES } from './combatRules';

type Part = [x: number, y: number, w: number, h: number, color: string];

const C = {
  red: '#d62828',
  redDark: '#8f1414',
  blue: '#1d3fbf',
  blueDark: '#122a80',
  white: '#f4f4f4',
  black: '#0b0b0f',
  skin: '#e0b48a',
  web: '#e8f4ff',
  hud: '#39ff6a',
  yellow: '#ffe066',
};

const FONT = '8px "Press Start 2P", ui-monospace, monospace';

// ----------------------------------------------------------------- helpers
function drawParts(ctx: CanvasRenderingContext2D, ox: number, oy: number, w: number, facing: number, parts: Part[], tint?: string) {
  for (const [x, y, pw, ph, color] of parts) {
    const rx = facing === 1 ? x : w - x - pw;
    ctx.fillStyle = tint ?? color;
    ctx.fillRect(Math.round(ox + rx), Math.round(oy + y), pw, ph);
  }
}

function pixelLine(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string) {
  ctx.fillStyle = color;
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let i = 0; i < 600; i++) {
    ctx.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

function text(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left') {
  ctx.font = FONT;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#000';
  ctx.fillText(str, Math.round(x) + 1, Math.round(y) + 1);
  ctx.fillStyle = color;
  ctx.fillText(str, Math.round(x), Math.round(y));
}

function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ----------------------------------------------------------------- cenário
let bgCache: HTMLCanvasElement | null = null;

function background(): HTMLCanvasElement {
  if (bgCache) return bgCache;
  const { W, H, GROUND } = WORLD;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const rand = mulberry(42);

  const sky = g.createLinearGradient(0, 0, 0, GROUND);
  sky.addColorStop(0, '#060a1c');
  sky.addColorStop(0.6, '#1a1036');
  sky.addColorStop(1, '#3a1838');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  for (let i = 0; i < 70; i++) {
    g.fillStyle = rand() < 0.3 ? '#ffffff' : '#8890b8';
    g.fillRect(Math.floor(rand() * W), Math.floor(rand() * 90), 1, 1);
  }
  // lua
  g.fillStyle = '#f2ecd0';
  g.fillRect(256, 18, 14, 14);
  g.fillRect(254, 20, 18, 10);
  g.fillStyle = '#d8d0b0';
  g.fillRect(260, 22, 3, 3);
  g.fillRect(265, 27, 2, 2);

  const skyline = (base: number, minH: number, maxH: number, color: string, lit: string, chance: number) => {
    let x = -4;
    while (x < W) {
      const bw = 14 + Math.floor(rand() * 18);
      const bh = minH + Math.floor(rand() * (maxH - minH));
      g.fillStyle = color;
      g.fillRect(x, base - bh, bw, bh);
      if (rand() < 0.25) g.fillRect(x + Math.floor(bw / 2), base - bh - 8, 1, 8); // antena
      for (let wy = base - bh + 4; wy < base - 4; wy += 5) {
        for (let wx = x + 2; wx < x + bw - 2; wx += 4) {
          if (rand() < chance) {
            g.fillStyle = lit;
            g.fillRect(wx, wy, 2, 2);
          }
        }
      }
      x += bw + 1;
    }
  };
  skyline(GROUND - 10, 40, 100, '#121831', '#3d4a7a', 0.25);
  skyline(GROUND, 24, 64, '#0b0f20', '#f7d774', 0.18);

  // telhado
  g.fillStyle = '#2a2a33';
  g.fillRect(0, GROUND, W, H - GROUND);
  g.fillStyle = '#4a4a57';
  g.fillRect(0, GROUND, W, 2);
  g.fillStyle = '#1e1e26';
  for (let x = 0; x < W; x += 24) g.fillRect(x, GROUND + 6, 1, H - GROUND);
  // caixa d'água
  g.fillStyle = '#3b2f2a';
  g.fillRect(20, GROUND - 22, 18, 16);
  g.fillRect(22, GROUND - 6, 2, 6);
  g.fillRect(34, GROUND - 6, 2, 6);
  g.fillStyle = '#4e3d35';
  g.fillRect(20, GROUND - 24, 18, 3);

  bgCache = c;
  return c;
}

// ----------------------------------------------------------------- herói
function heroParts(h: Hero): { parts: Part[]; dy: number } {
  const frame = Math.floor(h.animTime * 10) % 2;
  const head: Part[] = [
    [3, 0, 6, 6, C.red],
    [4, 2, 2, 2, C.white],
    [7, 2, 2, 2, C.white],
    [6, 1, 1, 5, C.redDark],
  ];
  const torso: Part[] = [
    [3, 6, 6, 6, C.red],
    [2, 6, 1, 6, C.blue],
    [9, 6, 1, 6, C.blue],
    [5, 8, 2, 2, C.black],
    [3, 12, 6, 1, C.redDark],
  ];
  const armBack: Part = [1, 7, 1, 5, C.red];
  const armIdle: Part = [10, 7, 1, 5, C.red];
  const legsIdle: Part[] = [
    [3, 13, 2, 5, C.blue], [7, 13, 2, 5, C.blue],
    [3, 17, 2, 1, C.red], [7, 17, 2, 1, C.red],
  ];
  const legsRun: Part[] = frame
    ? [[2, 13, 2, 4, C.blue], [8, 13, 2, 5, C.blue], [2, 16, 2, 1, C.red], [8, 17, 2, 1, C.red]]
    : [[4, 13, 2, 5, C.blue], [6, 13, 2, 4, C.blue], [4, 17, 2, 1, C.red], [6, 16, 2, 1, C.red]];
  const legsJump: Part[] = [[3, 13, 2, 3, C.blue], [7, 13, 2, 3, C.blue], [3, 15, 2, 1, C.red], [7, 15, 2, 1, C.red]];

  switch (h.state) {
    case 'run':
      return { parts: [...head, ...torso, armBack, [10, 7 + frame, 1, 5, C.red], ...legsRun], dy: 0 };
    case 'jump':
      return { parts: [...head, ...torso, [1, 4, 1, 4, C.red], [10, 4, 1, 4, C.red], ...legsJump], dy: 0 };
    case 'attack':
      if (h.comboStep === 2) {
        return {
          parts: [...head, ...torso, armBack, armIdle, [3, 13, 2, 5, C.blue], [9, 11, 7, 2, C.blue], [16, 11, 2, 2, C.red], [3, 17, 2, 1, C.red]],
          dy: 0,
        };
      }
      return { parts: [...head, ...torso, armBack, [10, 7, 5, 2, C.red], [15, 6, 3, 3, C.red], ...legsIdle], dy: 0 };
    case 'dodge':
      return { parts: [...head, ...torso, [1, 9, 2, 3, C.red], [9, 9, 2, 3, C.red], [2, 13, 3, 2, C.blue], [7, 13, 3, 2, C.blue]], dy: 3 };
    case 'zip':
      return { parts: [...head, ...torso, armBack, [10, 3, 2, 5, C.red], [10, 1, 2, 2, C.red], ...legsJump], dy: 0 };
    case 'finisher':
      return { parts: [...head, ...torso, [10, 7, 6, 2, C.red], [16, 6, 3, 4, C.yellow], [-3, 8, 4, 2, C.red], ...legsRun], dy: 0 };
    case 'hurt':
      return { parts: [...head, ...torso, [0, 4, 2, 4, C.red], [10, 4, 2, 4, C.red], ...legsIdle], dy: 0 };
    default:
      // respiração leve em idle
      return { parts: [...head, ...torso, armBack, armIdle, ...legsIdle], dy: h.state === 'idle' && h.animTime % 1.2 < 0.6 ? 0 : 0.01 };
  }
}

function drawHero(ctx: CanvasRenderingContext2D, s: GameState) {
  const h = s.hero;
  const ox = h.x - 6;
  const oy = h.y - 18;

  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(Math.round(h.x - 6), WORLD.GROUND, 12, 2);

  if (h.state === 'down') {
    drawParts(ctx, h.x - 10, h.y - 5, 22, h.facing, [
      [0, 1, 6, 4, C.blue], [6, 0, 10, 5, C.red], [16, 0, 6, 5, C.red], [18, 1, 2, 2, C.white],
    ]);
    return;
  }

  // piscar durante invencibilidade pós-dano
  if (h.invuln > 0 && h.state === 'hurt' && Math.floor(s.time * 20) % 2 === 0) return;

  const { parts, dy } = heroParts(h);
  if (h.state === 'dodge') {
    ctx.globalAlpha = 0.3;
    drawParts(ctx, ox - h.dodgeDir * 10, oy + dy, 12, h.facing, parts, '#7df9ff');
    drawParts(ctx, ox - h.dodgeDir * 5, oy + dy, 12, h.facing, parts, '#7df9ff');
    ctx.globalAlpha = 1;
  }
  const tint = h.state === 'hurt' && h.stateTimer > 0.25 ? '#ffffff' : undefined;
  drawParts(ctx, ox, oy + dy, 12, h.facing, parts, tint);

  // Teia durante o Web-Zip
  if (h.state === 'zip' && h.zipTargetId !== null) {
    const t = s.enemies.find((e) => e.id === h.zipTargetId);
    if (t) pixelLine(ctx, h.x + h.facing * 5, h.y - 17, t.x, t.y - t.stats.h * 0.6, C.web);
  }

  // Sentido-Aranha: "zigue-zagues" sobre a cabeça
  if (s.senseTimer > 0) {
    const top = h.y - 22;
    const flick = Math.floor(s.time * 16) % 2;
    ctx.fillStyle = flick ? C.yellow : '#ff5050';
    for (let i = -1; i <= 1; i++) {
      const bx = h.x + i * 6;
      ctx.fillRect(bx, top - 2 - (i === 0 ? 3 : 0), 1, 2);
      ctx.fillRect(bx + (i || 0), top - 4 - (i === 0 ? 3 : 0), 1, 2);
    }
  }
}

// ----------------------------------------------------------------- inimigos
function enemyParts(e: Enemy): { parts: Part[]; w: number } {
  const frame = Math.floor(e.animTime * 8) % 2;
  const walking = Math.abs(e.vx) > 5;
  const winding = e.state === 'windup';
  const striking = e.state === 'attack';

  if (e.kind === 'brutamontes') {
    const hide = '#7d8590';
    const tank = '#5b2a86';
    const parts: Part[] = [
      [6, 0, 9, 8, hide],
      [15, 3, 3, 2, '#e8e2c8'], // chifre
      [17, 1, 2, 2, '#e8e2c8'],
      [11, 3, 2, 1, '#ff3030'], // olho
      [3, 8, 15, 12, hide],
      [5, 9, 11, 10, tank],
      [4, 20, 5, 6, '#3a3f47'],
      [12, 20, 5, 6, '#3a3f47'],
    ];
    if (striking) parts.push([18, 10, 9, 5, hide], [26, 9, 3, 7, hide]);
    else if (winding) parts.push([0, 2, 4, 9, hide], [17, 1, 4, 9, hide]);
    else parts.push([0, 9, 4, 10, hide], [17, 9, 4, 10 - (walking && frame ? 1 : 0), hide]);
    return { parts, w: 20 };
  }

  const isShooter = e.kind === 'atirador';
  const top = isShooter ? '#2f7d4a' : '#6b6b7a';
  const hat = isShooter ? '#1d4f2e' : '#333340';
  const pants = '#2d2d3a';
  const parts: Part[] = [
    [3, 0, 6, 6, C.skin],
    [3, 0, 6, 2, hat],
    [7, 2, 1, 1, C.black],
    [2, 6, 8, 7, top],
  ];
  if (isShooter) {
    if (winding || striking) parts.push([9, 8, 3, 2, C.skin], [11, 7, 6, 2, '#222'], [11, 9, 2, 2, '#222']);
    else parts.push([9, 7, 1, 5, top], [9, 11, 2, 2, '#222']);
  } else if (striking) {
    parts.push([10, 7, 6, 2, top], [16, 6, 3, 3, C.skin]);
  } else if (winding) {
    parts.push([0, 5, 2, 5, top], [0, 3, 2, 2, C.skin]);
  } else {
    parts.push([10, 7, 1, 5, top], [1, 7, 1, 5, top]);
  }
  if (walking && frame) parts.push([2, 13, 2, 4, pants], [8, 13, 2, 5, pants], [2, 17, 2, 1, C.black], [8, 17, 2, 1, C.black]);
  else parts.push([3, 13, 2, 5, pants], [7, 13, 2, 5, pants], [3, 17, 2, 1, C.black], [7, 17, 2, 1, C.black]);
  return { parts, w: 12 };
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, s: GameState) {
  const { h: eh } = e.stats;
  const { parts, w } = enemyParts(e);
  const ox = e.x - w / 2;
  const oy = e.y - eh;

  if (e.state === 'dead') {
    if (e.deadTimer > 0.6 && Math.floor(s.time * 20) % 2 === 0) return;
    ctx.fillStyle = e.kind === 'brutamontes' ? '#7d8590' : e.kind === 'atirador' ? '#2f7d4a' : '#6b6b7a';
    ctx.fillRect(Math.round(e.x - eh / 2), Math.round(e.y - 5), eh, 5);
    ctx.fillStyle = e.kind === 'brutamontes' ? '#7d8590' : C.skin;
    ctx.fillRect(Math.round(e.x + (e.facing === 1 ? -eh / 2 - 5 : eh / 2)), Math.round(e.y - 6), 5, 5);
    return;
  }

  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(Math.round(e.x - w / 2), WORLD.GROUND, w, 2);

  const tint = e.hurtFlash > 0 ? '#ffffff' : undefined;
  drawParts(ctx, ox, oy, w, e.facing, parts, tint);

  // Teia prendendo o inimigo
  if (e.webbed > 0) {
    ctx.fillStyle = C.web;
    for (let i = 0; i < eh; i += 4) {
      ctx.fillRect(Math.round(ox), Math.round(oy + i), w, 1);
    }
    pixelLine(ctx, ox, oy + 2, ox + w, oy + eh - 2, C.web);
    pixelLine(ctx, ox + w, oy + 2, ox, oy + eh - 2, C.web);
  }

  // Telegrafia de ataque: "!" e mira laser
  if (e.state === 'windup') {
    if (Math.floor(s.time * 12) % 2 === 0) {
      ctx.fillStyle = C.yellow;
      ctx.fillRect(Math.round(e.x - 1), Math.round(oy - 11), 2, 5);
      ctx.fillRect(Math.round(e.x - 1), Math.round(oy - 5), 2, 2);
    }
    if (e.kind === 'atirador') {
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(s.time * 40);
      ctx.fillStyle = '#ff2040';
      const ly = Math.round(e.y - 12);
      if (e.facing === 1) ctx.fillRect(Math.round(e.x + 9), ly, WORLD.W, 1);
      else ctx.fillRect(0, ly, Math.round(e.x - 9), 1);
      ctx.globalAlpha = 1;
    }
  }

  // Atordoado: estrelinhas girando
  if (e.state === 'stunned') {
    for (let i = 0; i < 3; i++) {
      const a = s.time * 6 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = i % 2 ? C.yellow : C.white;
      ctx.fillRect(Math.round(e.x + Math.cos(a) * 7), Math.round(oy - 4 + Math.sin(a) * 2), 2, 2);
    }
  }

  // Barra de vida
  if (e.hp < e.stats.hp) {
    const bw = Math.max(12, w);
    ctx.fillStyle = '#300';
    ctx.fillRect(Math.round(e.x - bw / 2), Math.round(oy - 4), bw, 2);
    ctx.fillStyle = e.stats.armored && e.state !== 'stunned' ? '#9aa3ad' : '#ff4040';
    ctx.fillRect(Math.round(e.x - bw / 2), Math.round(oy - 4), Math.ceil((bw * Math.max(0, e.hp)) / e.stats.hp), 2);
  }
}

// ----------------------------------------------------------------- HUD
function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, pct: number, fill: string, back: string) {
  ctx.fillStyle = '#000';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = back;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, pct))), h);
}

function drawHud(ctx: CanvasRenderingContext2D, s: GameState) {
  const h = s.hero;
  text(ctx, 'HP', 6, 6, C.white);
  bar(ctx, 26, 6, 80, 6, h.hp / h.maxHp, h.hp > 30 ? '#ff3b3b' : Math.floor(s.time * 6) % 2 ? '#ff3b3b' : '#ffffff', '#3a0a0a');

  const ready = s.focus >= RULES.FOCUS_MAX;
  text(ctx, 'FC', 6, 16, ready ? C.yellow : '#7df9ff');
  bar(ctx, 26, 17, 80, 4, s.focus / RULES.FOCUS_MAX, ready ? (Math.floor(s.time * 8) % 2 ? C.yellow : '#ffffff') : '#2fc6ff', '#0a2030');
  if (ready) text(ctx, 'FOCO!', 110, 15, C.yellow);

  text(ctx, `ONDA ${s.wave}/${s.totalWaves}`, WORLD.W / 2, 6, C.hud, 'center');

  if (s.combo.count >= 2) {
    const color = s.combo.count >= 10 ? C.yellow : s.combo.count >= 5 ? '#ffb000' : C.white;
    text(ctx, `${s.combo.count}x`, WORLD.W - 6, 6, color, 'right');
    text(ctx, 'COMBO', WORLD.W - 6, 16, color, 'right');
  }

  // Indicador de Web-Zip
  ctx.fillStyle = s.zipCooldown <= 0 ? C.web : '#445';
  ctx.fillRect(WORLD.W - 14, 28, 8, 1);
  ctx.fillRect(WORLD.W - 10, 26, 1, 5);
}

function drawSenseOverlay(ctx: CanvasRenderingContext2D, s: GameState) {
  const intensity = Math.max(0, (1 - s.timeScale) / (1 - RULES.SENSE_TIMESCALE));
  if (intensity < 0.05 || s.hero.state === 'finisher') return;
  const { W, H } = WORLD;
  ctx.globalAlpha = 0.45 * intensity;
  ctx.fillStyle = '#ff2a2a';
  for (let i = 0; i < 4; i++) {
    const t = 6 - i;
    ctx.globalAlpha = 0.12 * intensity * (i + 1);
    ctx.fillRect(0, i * t, W, t);
    ctx.fillRect(0, H - (i + 1) * t, W, t);
    ctx.fillRect(i * t, 0, t, H);
    ctx.fillRect(W - (i + 1) * t, 0, t, H);
  }
  ctx.globalAlpha = 1;
  if (s.senseTimer > 0 && Math.floor(s.time * 8) % 2 === 0) {
    text(ctx, 'SENTIDO-ARANHA!', W / 2, 34, C.yellow, 'center');
    text(ctx, 'ESQUIVE!', W / 2, 46, '#ffffff', 'center');
  }
}

// ----------------------------------------------------------------- frame
export function render(ctx: CanvasRenderingContext2D, s: GameState) {
  const { W, H } = WORLD;
  ctx.save();
  if (s.shake > 0) {
    const m = Math.ceil(s.shake * 10);
    ctx.translate(Math.round((Math.random() - 0.5) * m), Math.round((Math.random() - 0.5) * m));
  }
  ctx.drawImage(background(), 0, 0);

  // Dessatura levemente o mundo durante a câmera lenta
  if (s.timeScale < 0.9) {
    ctx.fillStyle = `rgba(20,0,30,${(1 - s.timeScale) * 0.35})`;
    ctx.fillRect(0, 0, W, H);
  }

  for (const e of s.enemies) if (e.state === 'dead') drawEnemy(ctx, e, s);
  for (const e of s.enemies) if (e.state !== 'dead') drawEnemy(ctx, e, s);

  for (const p of s.projectiles) {
    ctx.fillStyle = '#ffdd55';
    ctx.fillRect(Math.round(p.x - 2), Math.round(p.y), 4, 1);
    ctx.fillStyle = 'rgba(255,140,40,0.6)';
    ctx.fillRect(Math.round(p.x - 2 - Math.sign(p.vx) * 4), Math.round(p.y), 4, 1);
  }

  drawHero(ctx, s);

  if (s.hero.state === 'finisher') {
    const r = (RULES.FINISHER_TIME - s.hero.stateTimer) * 120;
    ctx.globalAlpha = Math.max(0, 1 - r / 90);
    ctx.strokeStyle = C.yellow;
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(s.hero.x - r / 2), Math.round(s.hero.y - 10 - r / 4), Math.round(r), Math.round(r / 2));
    ctx.globalAlpha = 1;
  }

  for (const p of s.particles) {
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  }
  for (const t of s.texts) {
    ctx.globalAlpha = Math.min(1, t.life * 2);
    text(ctx, t.text, t.x, t.y, t.color, 'center');
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  drawSenseOverlay(ctx, s);
  drawHud(ctx, s);

  if (s.banner) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, H / 2 - 14, W, 22);
    text(ctx, s.banner.text, W / 2, H / 2 - 7, s.banner.color, 'center');
  }
}
