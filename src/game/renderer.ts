/**
 * Renderizador modular em pixel art procedural (HTML5 Canvas).
 * O cenário (com grade tática sutil), o herói e os inimigos estão isolados em
 * funções próprias para permitir troca futura por sprite sheets PNG sem alterar a física.
 */
import { RULES } from './combatRules';
import { WORLD, type Enemy, type GameState, type Hero } from './entities';

type Part = [x: number, y: number, w: number, h: number, color: string];

const PALETTE = {
  red: '#e6243d',
  redBright: '#ff4757',
  redDark: '#8c1022',
  blue: '#1f51ff',
  blueDark: '#122b80',
  white: '#f4f8ff',
  black: '#050b14',
  skin: '#e0b48a',
  web: '#eaf6ff',
  hudGreen: '#39ff14',
  yellow: '#ffe066',
  cyan: '#48cae4',
};

const FONT = '7px "Press Start 2P", ui-monospace, monospace';

// ----------------------------------------------------------------- helpers
function drawParts(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  w: number,
  facing: 1 | -1,
  parts: Part[],
  tint?: string,
) {
  for (const [x, y, pw, ph, color] of parts) {
    const rx = facing === 1 ? x : w - x - pw;
    ctx.fillStyle = tint ?? color;
    ctx.fillRect(Math.round(ox + rx), Math.round(oy + y), pw, ph);
  }
}

function pixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
) {
  ctx.fillStyle = color;
  let cx = Math.round(x0);
  let cy = Math.round(y0);
  const tx = Math.round(x1);
  const ty = Math.round(y1);
  const dx = Math.abs(tx - cx);
  const dy = -Math.abs(ty - cy);
  const sx = cx < tx ? 1 : -1;
  const sy = cy < ty ? 1 : -1;
  let err = dx + dy;

  for (let i = 0; i < 600; i++) {
    ctx.fillRect(cx, cy, 1, 1);
    if (cx === tx && cy === ty) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      cx += sx;
    }
    if (e2 <= dx) {
      err += dx;
      cy += sy;
    }
  }
}

function drawText(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  color: string,
  align: CanvasTextAlign = 'left',
) {
  ctx.font = FONT;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#050b14';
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

// ----------------------------------------------------------------- cenário (Parallax 3 camadas + Holofotes + Dia/Noite automático)
let skyNightCache: HTMLCanvasElement | null = null;
let skyDayCache: HTMLCanvasElement | null = null;
let farCityNightCache: HTMLCanvasElement | null = null;
let farCityDayCache: HTMLCanvasElement | null = null;
let roofCache: HTMLCanvasElement | null = null;

function isDaytimeHour(): boolean {
  const h = new Date().getHours();
  return h >= 6 && h < 18;
}

function buildSkyLayer(day: boolean): HTMLCanvasElement {
  if (day && skyDayCache) return skyDayCache;
  if (!day && skyNightCache) return skyNightCache;

  const { W, H, GROUND } = WORLD;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const rand = mulberry(2026);

  const sky = g.createLinearGradient(0, 0, 0, GROUND);
  if (day) {
    sky.addColorStop(0, '#2a6bb8');
    sky.addColorStop(0.6, '#5ca8e6');
    sky.addColorStop(1, '#a9d8f5');
  } else {
    sky.addColorStop(0, '#040914');
    sky.addColorStop(0.55, '#0a1b36');
    sky.addColorStop(1, '#15274a');
  }
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  g.fillStyle = day ? 'rgba(255, 255, 255, 0.08)' : 'rgba(58, 184, 255, 0.06)';
  for (let gx = 0; gx < W; gx += 16) g.fillRect(gx, 0, 1, GROUND);
  for (let gy = 0; gy < GROUND; gy += 16) g.fillRect(0, gy, W, 1);

  if (day) {
    // Sol em pixel art + nuvens sutis
    g.fillStyle = '#fff3b0';
    g.fillRect(262, 16, 14, 14);
    g.fillRect(260, 18, 18, 10);
    g.fillStyle = '#ffe066';
    g.fillRect(264, 18, 10, 10);
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.fillRect(36, 24, 26, 5);
    g.fillRect(42, 21, 14, 3);
    g.fillRect(148, 34, 32, 5);
    g.fillRect(156, 31, 16, 3);
  } else {
    for (let i = 0; i < 65; i++) {
      g.fillStyle = rand() < 0.25 ? '#ffffff' : '#6b8cae';
      g.fillRect(Math.floor(rand() * W), Math.floor(rand() * 88), 1, 1);
    }
    // Lua
    g.fillStyle = '#eef5d8';
    g.fillRect(262, 16, 14, 14);
    g.fillRect(260, 18, 18, 10);
    g.fillStyle = '#c8d6b0';
    g.fillRect(265, 20, 3, 3);
    g.fillRect(271, 25, 2, 2);
  }

  if (day) skyDayCache = c;
  else skyNightCache = c;
  return c;
}

function buildCityLayer(day: boolean): HTMLCanvasElement {
  if (day && farCityDayCache) return farCityDayCache;
  if (!day && farCityNightCache) return farCityNightCache;

  const { W, H, GROUND } = WORLD;
  const c = document.createElement('canvas');
  c.width = W + 40;
  c.height = H;
  const g = c.getContext('2d')!;
  const rand = mulberry(77);

  const skyline = (base: number, minH: number, maxH: number, color: string, lit: string, chance: number) => {
    let x = 0;
    while (x < W + 40) {
      const bw = 14 + Math.floor(rand() * 18);
      const bh = minH + Math.floor(rand() * (maxH - minH));
      g.fillStyle = color;
      g.fillRect(x, base - bh, bw, bh);
      if (rand() < 0.3) g.fillRect(x + Math.floor(bw / 2), base - bh - 7, 1, 7);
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

  if (day) {
    skyline(GROUND - 12, 38, 92, '#4a6b8a', '#7da4c4', 0.28);
    skyline(GROUND, 22, 58, '#324b66', '#89b7de', 0.22);
    farCityDayCache = c;
  } else {
    skyline(GROUND - 12, 38, 92, '#0d1c36', '#3a6ea5', 0.24);
    skyline(GROUND, 22, 58, '#081224', '#ffd166', 0.16);
    farCityNightCache = c;
  }
  return c;
}

function buildRoofLayer(): HTMLCanvasElement {
  if (roofCache) return roofCache;
  const { W, H, GROUND } = WORLD;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;

  g.fillStyle = '#1b2638';
  g.fillRect(0, GROUND, W, H - GROUND);
  g.fillStyle = '#3a547a';
  g.fillRect(0, GROUND, W, 2);
  g.fillStyle = '#101826';
  for (let x = 0; x < W; x += 24) g.fillRect(x, GROUND + 5, 1, H - GROUND);

  // Caixa d'água + antena
  g.fillStyle = '#24344d';
  g.fillRect(18, GROUND - 20, 18, 14);
  g.fillRect(20, GROUND - 6, 2, 6);
  g.fillRect(32, GROUND - 6, 2, 6);
  g.fillStyle = '#334a6b';
  g.fillRect(18, GROUND - 22, 18, 2);
  g.fillRect(26, GROUND - 30, 1, 8);

  // Duto de ventilação
  g.fillStyle = '#24344d';
  g.fillRect(278, GROUND - 10, 22, 10);
  g.fillStyle = '#334a6b';
  g.fillRect(278, GROUND - 10, 22, 2);

  roofCache = c;
  return c;
}

function drawArenaBackground(ctx: CanvasRenderingContext2D, s: GameState) {
  const { GROUND } = WORLD;
  const day = isDaytimeHour();

  // Camada 1: Céu (Dia ou Noite)
  ctx.drawImage(buildSkyLayer(day), 0, 0);

  // Holofotes varrendo o fundo nas ocorrências noturnas de Ameaça Nível 2 e 3
  if (!day && s.threat.level >= 2) {
    const sweep1 = Math.sin(s.time * 1.1) * 55;
    const sweep2 = Math.cos(s.time * 0.85) * 65;
    ctx.save();
    ctx.fillStyle = 'rgba(58, 184, 255, 0.08)';
    ctx.beginPath();
    ctx.moveTo(65, GROUND);
    ctx.lineTo(45 + sweep1, 0);
    ctx.lineTo(85 + sweep1, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = s.threat.level === 3 ? 'rgba(255, 46, 77, 0.08)' : 'rgba(57, 255, 20, 0.07)';
    ctx.beginPath();
    ctx.moveTo(255, GROUND);
    ctx.lineTo(235 + sweep2, 0);
    ctx.lineTo(275 + sweep2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Camada 2: Arranha-céus distantes com parallax suave
  const parallax = Math.round((s.hero.x - WORLD.W / 2) * 0.07);
  ctx.drawImage(buildCityLayer(day), -20 - parallax, 0);

  // Camada 3: Telhado principal
  ctx.drawImage(buildRoofLayer(), 0, 0);
}

// ----------------------------------------------------------------- herói HD
function heroParts(
  state: Hero['state'],
  comboStep: number,
  animTime: number,
  senseActive: boolean,
): { parts: Part[]; dy: number } {
  const frame = Math.floor(animTime * 10) % 2;
  const isAttacking =
    state === 'attack' || state === 'airSpin' || state === 'slam' || state === 'finisher';

  // Lentes brancas: estreitam no ataque, arregalam no Sentido-Aranha
  const eyes: Part[] = senseActive
    ? [
        [4, 1, 2, 3, PALETTE.white],
        [7, 1, 2, 3, PALETTE.white],
      ]
    : isAttacking
      ? [
          [4, 2, 2, 1, PALETTE.white],
          [7, 2, 2, 1, PALETTE.white],
        ]
      : [
          [4, 2, 2, 2, PALETTE.white],
          [7, 2, 2, 2, PALETTE.white],
        ];

  const head: Part[] = [
    [3, 0, 6, 6, PALETTE.red],
    [4, 0, 3, 2, PALETTE.redBright],
    [6, 1, 1, 5, PALETTE.redDark],
    ...eyes,
  ];
  const torso: Part[] = [
    [3, 6, 6, 6, PALETTE.red],
    [4, 6, 2, 4, PALETTE.redBright],
    [2, 6, 1, 6, PALETTE.blueDark],
    [9, 6, 1, 6, PALETTE.blue],
    [5, 8, 2, 3, PALETTE.black], // emblema aranha
    [3, 12, 6, 1, PALETTE.redDark],
  ];
  const armBack: Part = [1, 7, 1, 5, PALETTE.redDark];
  const armIdle: Part = [10, 7, 1, 5, PALETTE.red];
  const legsIdle: Part[] = [
    [3, 13, 2, 5, PALETTE.blueDark],
    [7, 13, 2, 5, PALETTE.blue],
    [3, 17, 2, 1, PALETTE.red],
    [7, 17, 2, 1, PALETTE.red],
  ];
  const legsRun: Part[] = frame
    ? [
        [2, 13, 2, 4, PALETTE.blueDark],
        [8, 13, 2, 5, PALETTE.blue],
        [2, 16, 2, 1, PALETTE.red],
        [8, 17, 2, 1, PALETTE.red],
      ]
    : [
        [4, 13, 2, 5, PALETTE.blueDark],
        [6, 13, 2, 4, PALETTE.blue],
        [4, 17, 2, 1, PALETTE.red],
        [6, 16, 2, 1, PALETTE.red],
      ];
  const legsJump: Part[] = [
    [3, 13, 2, 3, PALETTE.blueDark],
    [7, 13, 2, 3, PALETTE.blue],
    [3, 15, 2, 1, PALETTE.red],
    [7, 15, 2, 1, PALETTE.red],
  ];

  switch (state) {
    case 'run':
      // Corrida inclinada para frente
      return {
        parts: [...head, ...torso, armBack, [10, 7 + frame, 2, 4, PALETTE.red], ...legsRun],
        dy: 0.5,
      };
    case 'jump': {
      // Salto mortal compacto
      const flip = Math.floor(animTime * 14) % 2;
      return {
        parts: [
          ...head,
          ...torso,
          [1, flip ? 3 : 5, 2, 4, PALETTE.red],
          [9, flip ? 5 : 3, 2, 4, PALETTE.red],
          ...legsJump,
        ],
        dy: 0,
      };
    }
    case 'airSpin':
      return {
        parts: [
          ...head,
          ...torso,
          [-1, 7, 4, 2, PALETTE.red],
          [9, 7, 5, 2, PALETTE.redBright],
          [1, 12, 4, 2, PALETTE.blue],
          [7, 12, 4, 2, PALETTE.blue],
        ],
        dy: 0,
      };
    case 'slam':
      // Bate-estaca mergulhando para baixo
      return {
        parts: [
          ...head,
          ...torso,
          [1, 4, 2, 5, PALETTE.red],
          [9, 4, 2, 5, PALETTE.red],
          [3, 13, 6, 4, PALETTE.blue],
          [3, 17, 6, 2, PALETTE.yellow],
        ],
        dy: 1,
      };
    case 'swing':
      return {
        parts: [
          ...head,
          ...torso,
          [9, 2, 2, 6, PALETTE.red],
          [10, 11, 7, 2, PALETTE.blue],
          [17, 11, 2, 2, PALETTE.redBright],
          [2, 13, 3, 3, PALETTE.blueDark],
        ],
        dy: 0,
      };
    case 'webshot':
      return {
        parts: [...head, ...torso, armBack, [10, 7, 6, 2, PALETTE.redBright], [16, 7, 2, 1, PALETTE.web], ...legsIdle],
        dy: 0,
      };
    case 'attack':
      if (comboStep === 2) {
        return {
          parts: [
            ...head,
            ...torso,
            [1, 6, 2, 3, PALETTE.red],
            [9, 6, 2, 3, PALETTE.red],
            [3, 13, 2, 5, PALETTE.blueDark],
            [8, 10, 9, 2, PALETTE.blue],
            [17, 10, 3, 2, PALETTE.redBright],
            [3, 17, 2, 1, PALETTE.red],
          ],
          dy: -1,
        };
      }
      if (comboStep === 1) {
        return {
          parts: [
            ...head,
            ...torso,
            armBack,
            armIdle,
            [3, 13, 2, 5, PALETTE.blueDark],
            [8, 11, 7, 2, PALETTE.blue],
            [15, 11, 2, 2, PALETTE.redBright],
            [3, 17, 2, 1, PALETTE.red],
          ],
          dy: 0,
        };
      }
      return {
        parts: [...head, ...torso, armBack, [10, 7, 5, 2, PALETTE.red], [15, 6, 3, 3, PALETTE.redBright], ...legsIdle],
        dy: 0,
      };
    case 'dodge':
      // Agachado / rolamento
      return {
        parts: [
          ...head,
          ...torso,
          [1, 9, 2, 3, PALETTE.red],
          [9, 9, 2, 3, PALETTE.red],
          [2, 13, 3, 2, PALETTE.blueDark],
          [7, 13, 3, 2, PALETTE.blue],
        ],
        dy: 3,
      };
    case 'zip':
      return {
        parts: [
          ...head,
          ...torso,
          [10, 3, 2, 5, PALETTE.red],
          [9, 11, 7, 2, PALETTE.blue],
          [16, 11, 2, 2, PALETTE.redBright],
          [2, 13, 3, 3, PALETTE.blueDark],
        ],
        dy: 0,
      };
    case 'finisher':
      return {
        parts: [
          ...head,
          ...torso,
          [10, 7, 6, 2, PALETTE.red],
          [16, 6, 3, 4, PALETTE.yellow],
          [-3, 8, 4, 2, PALETTE.red],
          ...legsRun,
        ],
        dy: 0,
      };
    case 'hurt':
      return {
        parts: [...head, ...torso, [0, 4, 2, 4, PALETTE.red], [10, 4, 2, 4, PALETTE.red], ...legsIdle],
        dy: 0,
      };
    default: {
      const bob = Math.floor(animTime * 2) % 2;
      return { parts: [...head, ...torso, armBack, armIdle, ...legsIdle], dy: bob ? 0 : 0.6 };
    }
  }
}

export function drawHero(ctx: CanvasRenderingContext2D, s: GameState) {
  const h = s.hero;
  const ox = h.x - 6;
  const oy = h.y - 18;

  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(Math.round(h.x - 6), WORLD.GROUND, 12, 2);

  if (h.state === 'down') {
    drawParts(ctx, h.x - 10, h.y - 5, 22, h.facing, [
      [0, 1, 6, 4, PALETTE.blue],
      [6, 0, 10, 5, PALETTE.red],
      [16, 0, 6, 5, PALETTE.red],
      [18, 1, 2, 2, PALETTE.white],
    ]);
    return;
  }

  // Afterimages translúcidas durante Esquiva, Web-Zip e Web-Swing
  for (const a of h.trail) {
    const { parts, dy } = heroParts(a.state, a.comboStep, h.animTime, false);
    ctx.globalAlpha = Math.max(0.08, a.life * 2.2);
    drawParts(ctx, a.x - 6, a.y - 18 + dy, 12, a.facing, parts, PALETTE.cyan);
  }
  ctx.globalAlpha = 1;

  if (h.invuln > 0 && h.state === 'hurt' && Math.floor(s.time * 20) % 2 === 0) return;

  const { parts, dy } = heroParts(h.state, h.comboStep, h.animTime, s.senseTimer > 0);
  const tint = h.state === 'hurt' && h.stateTimer > 0.22 ? '#ffffff' : undefined;
  drawParts(ctx, ox, oy + dy, 12, h.facing, parts, tint);

  if (h.state === 'zip' && h.zipTargetId !== null) {
    const t = s.enemies.find((e) => e.id === h.zipTargetId);
    if (t) pixelLine(ctx, h.x + h.facing * 5, h.y - 15, t.x, t.y - t.stats.h * 0.6, PALETTE.web);
  }

  if (h.state === 'swing') {
    pixelLine(ctx, h.x + h.facing * 4, h.y - 17, h.swingAnchorX, 0, PALETTE.web);
  }

  if (s.senseTimer > 0) {
    const top = h.y - 24;
    const flick = Math.floor(s.time * 18) % 2;
    const cMain = flick ? PALETTE.yellow : '#ff2e4d';
    const cAlt = flick ? '#ff2e4d' : PALETTE.yellow;
    for (let i = -1; i <= 1; i++) {
      const bx = Math.round(h.x + i * 6);
      const by = Math.round(top - (i === 0 ? 3 : 0));
      ctx.fillStyle = cMain;
      ctx.fillRect(bx, by, 1, 2);
      ctx.fillRect(bx + 1, by - 2, 1, 2);
      ctx.fillStyle = cAlt;
      ctx.fillRect(bx, by - 4, 1, 2);
    }
  }
}

// ----------------------------------------------------------------- inimigos
function enemyParts(e: Enemy): { parts: Part[]; w: number } {
  const frame = Math.floor(e.animTime * 8) % 2;
  const walking = Math.abs(e.vx) > 5;
  const winding = e.state === 'windup';
  const striking = e.state === 'attack';

  if (e.kind === 'lider') {
    // Líder Blindado: armadura pesada grafite + ombreiras douradas + visor vermelho
    const armor = '#48505e';
    const gold = '#ffb703';
    const core = '#ff2e4d';
    const parts: Part[] = [
      [6, 0, 10, 8, armor],
      [7, 1, 8, 2, gold],
      [11, 3, 4, 2, core], // visor
      [2, 8, 18, 13, armor],
      [1, 7, 5, 4, gold], // ombreira
      [16, 7, 5, 4, gold],
      [8, 11, 6, 5, core], // núcleo peito
      [4, 21, 5, 7, '#262b36'],
      [13, 21, 5, 7, '#262b36'],
    ];
    if (striking) parts.push([19, 11, 10, 5, armor], [27, 10, 4, 7, gold]);
    else if (winding) parts.push([0, 2, 4, 10, armor], [18, 1, 4, 10, gold]);
    else parts.push([0, 10, 4, 10, armor], [18, 10, 4, 10 - (walking && frame ? 1 : 0), armor]);
    return { parts, w: 22 };
  }

  if (e.kind === 'brutamontes') {
    const armor = '#7d8590';
    const vest = '#4d2273';
    const parts: Part[] = [
      [6, 0, 9, 8, armor],
      [15, 3, 3, 2, '#f0ead2'],
      [17, 1, 2, 2, '#f0ead2'],
      [11, 3, 2, 1, '#ff2e4d'],
      [3, 8, 15, 12, armor],
      [5, 9, 11, 10, vest],
      [4, 20, 5, 6, '#333a45'],
      [12, 20, 5, 6, '#333a45'],
    ];
    if (striking) parts.push([18, 10, 9, 5, armor], [26, 9, 3, 7, armor]);
    else if (winding) parts.push([0, 2, 4, 9, armor], [17, 1, 4, 9, armor]);
    else parts.push([0, 9, 4, 10, armor], [17, 9, 4, 10 - (walking && frame ? 1 : 0), armor]);
    return { parts, w: 20 };
  }

  if (e.kind === 'agil') {
    // Inimigo Ágil: traje roxo-escuro ninja com visor neon ciano
    const suit = '#2b1b47';
    const trim = '#9d4edd';
    const parts: Part[] = [
      [3, 0, 6, 5, suit],
      [6, 2, 3, 1, '#00f0ff'], // visor
      [2, 5, 8, 7, suit],
      [4, 6, 4, 5, trim],
    ];
    if (striking) parts.push([9, 6, 6, 2, trim], [15, 6, 2, 2, '#00f0ff']);
    else if (winding) parts.push([0, 4, 2, 4, trim], [9, 6, 2, 4, trim]);
    else parts.push([1, 6, 1, 5, suit], [10, 6, 1, 5, suit]);

    if (walking && frame) {
      parts.push([2, 12, 2, 4, suit], [8, 12, 2, 5, suit], [2, 16, 2, 1, trim], [8, 16, 2, 1, trim]);
    } else {
      parts.push([3, 12, 2, 5, suit], [7, 12, 2, 5, suit], [3, 16, 2, 1, trim], [7, 16, 2, 1, trim]);
    }
    return { parts, w: 12 };
  }

  const isShooter = e.kind === 'atirador';
  const top = isShooter ? '#287a4a' : '#65697a';
  const hat = isShooter ? '#144528' : '#2e313d';
  const pants = '#252736';
  const parts: Part[] = [
    [3, 0, 6, 6, PALETTE.skin],
    [3, 0, 6, 2, hat],
    [7, 2, 1, 1, PALETTE.black],
    [2, 6, 8, 7, top],
  ];

  if (isShooter) {
    if (winding || striking) {
      parts.push([9, 8, 3, 2, PALETTE.skin], [11, 7, 6, 2, '#1f232b'], [11, 9, 2, 2, '#1f232b']);
    } else {
      parts.push([9, 7, 1, 5, top], [9, 11, 2, 2, '#1f232b']);
    }
  } else if (striking) {
    parts.push([10, 7, 6, 2, top], [16, 6, 3, 3, PALETTE.skin]);
  } else if (winding) {
    parts.push([0, 5, 2, 5, top], [0, 3, 2, 2, PALETTE.skin]);
  } else {
    parts.push([10, 7, 1, 5, top], [1, 7, 1, 5, top]);
  }

  if (walking && frame) {
    parts.push([2, 13, 2, 4, pants], [8, 13, 2, 5, pants], [2, 17, 2, 1, PALETTE.black], [8, 17, 2, 1, PALETTE.black]);
  } else {
    parts.push([3, 13, 2, 5, pants], [7, 13, 2, 5, pants], [3, 17, 2, 1, PALETTE.black], [7, 17, 2, 1, PALETTE.black]);
  }
  return { parts, w: 12 };
}

export function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, s: GameState) {
  const { h: eh } = e.stats;
  const { parts, w } = enemyParts(e);
  const ox = e.x - w / 2;
  const oy = e.y - eh;

  if (e.state === 'dead') {
    if (e.deadTimer > 0.55 && Math.floor(s.time * 20) % 2 === 0) return;
    ctx.fillStyle =
      e.kind === 'lider'
        ? '#48505e'
        : e.kind === 'brutamontes'
          ? '#7d8590'
          : e.kind === 'agil'
            ? '#2b1b47'
            : e.kind === 'atirador'
              ? '#287a4a'
              : '#65697a';
    ctx.fillRect(Math.round(e.x - eh / 2), Math.round(e.y - 5), eh, 5);
    ctx.fillStyle = e.kind === 'brutamontes' || e.kind === 'lider' ? '#7d8590' : PALETTE.skin;
    ctx.fillRect(Math.round(e.x + (e.facing === 1 ? -eh / 2 - 5 : eh / 2)), Math.round(e.y - 6), 5, 5);
    return;
  }

  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(Math.round(e.x - w / 2), WORLD.GROUND, w, 2);

  const tint = e.hurtFlash > 0 ? '#ffffff' : undefined;
  drawParts(ctx, ox, oy, w, e.facing, parts, tint);

  // Casulo branco quando imobilizado por teia
  if (e.webbed > 0 || e.state === 'webbed') {
    ctx.fillStyle = 'rgba(234, 246, 255, 0.42)';
    ctx.fillRect(Math.round(ox), Math.round(oy + 2), w, eh - 3);
    ctx.fillStyle = PALETTE.web;
    for (let y = 3; y < eh; y += 3) {
      ctx.fillRect(Math.round(ox - 1), Math.round(oy + y), w + 2, 1);
    }
    pixelLine(ctx, ox, oy + 2, ox + w, oy + eh - 1, PALETTE.web);
    pixelLine(ctx, ox + w, oy + 2, ox, oy + eh - 1, PALETTE.web);
  }

  // Telegrafia de ataque
  if (e.state === 'windup') {
    if (Math.floor(s.time * 14) % 2 === 0) {
      ctx.fillStyle = PALETTE.yellow;
      ctx.fillRect(Math.round(e.x - 1), Math.round(oy - 10), 2, 4);
      ctx.fillRect(Math.round(e.x - 1), Math.round(oy - 5), 2, 2);
    }
    if (e.kind === 'atirador') {
      ctx.globalAlpha = 0.4 + 0.4 * Math.sin(s.time * 38);
      ctx.fillStyle = '#ff2e4d';
      const ly = Math.round(e.y - 12);
      if (e.facing === 1) ctx.fillRect(Math.round(e.x + 8), ly, WORLD.W - Math.round(e.x + 8), 1);
      else ctx.fillRect(0, ly, Math.round(e.x - 8), 1);
      ctx.globalAlpha = 1;
    }
  }

  // Barra de vida sobre inimigos comuns (o Líder tem barra no topo da arena)
  if (!e.stats.isBoss && e.hp < e.maxHp) {
    const bw = Math.max(12, w);
    ctx.fillStyle = '#24080e';
    ctx.fillRect(Math.round(e.x - bw / 2), Math.round(oy - 4), bw, 2);
    ctx.fillStyle = e.stats.armored && e.webbed <= 0 ? '#9aa3ad' : '#ff2e4d';
    ctx.fillRect(
      Math.round(e.x - bw / 2),
      Math.round(oy - 4),
      Math.ceil((bw * Math.max(0, e.hp)) / e.maxHp),
      2,
    );
  }
}

// ----------------------------------------------------------------- frame
export function render(ctx: CanvasRenderingContext2D, s: GameState) {
  const { W, H } = WORLD;
  ctx.save();

  if (s.shake > 0) {
    const m = Math.ceil(s.shake * 12);
    ctx.translate(Math.round((Math.random() - 0.5) * m), Math.round((Math.random() - 0.5) * m));
  }

  drawArenaBackground(ctx, s);

  // Vinheta durante câmera lenta da Esquiva Perfeita
  if (s.timeScale < 0.85) {
    ctx.fillStyle = `rgba(10, 26, 56, ${(1 - s.timeScale) * 0.48})`;
    ctx.fillRect(0, 0, W, H);
  }

  for (const e of s.enemies) if (e.state === 'dead') drawEnemy(ctx, e, s);
  for (const e of s.enemies) if (e.state !== 'dead') drawEnemy(ctx, e, s);

  for (const b of s.bullets) {
    ctx.fillStyle = '#ffdd55';
    ctx.fillRect(Math.round(b.x - 2), Math.round(b.y - 1), 5, 2);
    ctx.fillStyle = 'rgba(255, 46, 77, 0.7)';
    ctx.fillRect(Math.round(b.x - 2 - Math.sign(b.vx) * 4), Math.round(b.y - 1), 4, 2);
  }

  for (const w of s.webs) {
    ctx.fillStyle = PALETTE.web;
    ctx.fillRect(Math.round(w.x - 3), Math.round(w.y - 2), 6, 3);
    ctx.fillStyle = '#9fd8ff';
    ctx.fillRect(Math.round(w.x - Math.sign(w.vx) * 5), Math.round(w.y - 1), 4, 1);
  }

  // Bombas de Teia em arco e áreas de explosão
  for (const bomb of s.webBombs) {
    ctx.fillStyle = PALETTE.web;
    ctx.fillRect(Math.round(bomb.x - 3), Math.round(bomb.y - 3), 6, 6);
    ctx.fillStyle = PALETTE.cyan;
    ctx.fillRect(Math.round(bomb.x - 1), Math.round(bomb.y - 1), 2, 2);
  }
  for (const area of s.webAreas) {
    ctx.globalAlpha = Math.max(0.15, area.life);
    ctx.strokeStyle = PALETTE.web;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(Math.round(area.x), Math.round(area.y - 4), Math.round(area.radius * (1.1 - area.life * 0.5)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  drawHero(ctx, s);

  if (s.hero.state === 'finisher') {
    const progress = (RULES.FINISHER_TIME - s.hero.stateTimer) / RULES.FINISHER_TIME;
    const radius = Math.max(8, progress * RULES.FINISHER_RADIUS);
    ctx.globalAlpha = Math.max(0, 1 - progress * 0.75);
    ctx.strokeStyle = PALETTE.web;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(Math.round(s.hero.x), Math.round(s.hero.y - 10), Math.round(radius), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  for (const p of s.particles) {
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  }

  for (const t of s.texts) {
    ctx.globalAlpha = Math.min(1, t.life * 2);
    drawText(ctx, t.text, t.x, t.y, t.color, 'center');
    ctx.globalAlpha = 1;
  }

  ctx.restore();

  // PERIGO CRÍTICO (< 30% HP): vinheta vermelha pulsante nas bordas
  if (s.criticalDanger && s.phase === 'fight') {
    const pulse = 0.28 + 0.25 * Math.sin(s.time * 9);
    ctx.fillStyle = `rgba(255, 25, 55, ${pulse})`;
    ctx.fillRect(0, 0, W, 5);
    ctx.fillRect(0, H - 5, W, 5);
    ctx.fillRect(0, 0, 5, H);
    ctx.fillRect(W - 5, 0, 5, H);
    if (Math.floor(s.time * 4) % 2 === 0) {
      drawText(ctx, 'PERIGO CRÍTICO!', 6, 6, '#ff2e4d', 'left');
    }
  }

  // Barra de vida do Líder Blindado no topo da arena
  const boss = s.enemies.find((e) => e.alive && e.stats.isBoss);
  if (boss) {
    const bw = 140;
    const bx = (W - bw) / 2;
    drawText(ctx, 'LÍDER BLINDADO', W / 2, 5, '#ffb703', 'center');
    ctx.fillStyle = '#050b14';
    ctx.fillRect(bx - 1, 14, bw + 2, 6);
    ctx.fillStyle = '#330a12';
    ctx.fillRect(bx, 15, bw, 4);
    ctx.fillStyle = boss.webbed > 0 ? '#eaf6ff' : '#ff2e4d';
    ctx.fillRect(bx, 15, Math.ceil((bw * Math.max(0, boss.hp)) / boss.maxHp), 4);
  }

  // Contador de Combo no canto do Canvas
  if (s.combo.count >= 2) {
    const color = s.combo.count >= 8 ? PALETTE.yellow : PALETTE.hudGreen;
    drawText(ctx, `COMBO x${s.combo.count}`, W - 6, 6, color, 'right');
  }

  // Banner central de transição de onda / vitória / derrota
  if (s.banner) {
    ctx.fillStyle = 'rgba(5, 11, 20, 0.82)';
    ctx.fillRect(0, H / 2 - 14, W, 24);
    drawText(ctx, s.banner.text, W / 2, H / 2 - 5, s.banner.color, 'center');
  }
}
