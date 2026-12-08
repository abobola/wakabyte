import type { SoundProfile } from '../audio';
import { Direction } from '../core';
import type {
  BackgroundSpriteParams,
  CanvasSprites,
  CanvasTheme,
  GhostSpriteParams,
  PacmanOverlayParams,
  TileSpriteParams,
} from '../render';
import type { Edition } from './Edition';

/**
 * Winter / Xmas edition. Removing it = delete this file (and its test) plus the few
 * `winter`/`edition` lines in `src/main.ts`.
 */

/** First day of the winter edition (inclusive): 6 December. */
export const WINTER_START = { month: 11, day: 6 } as const;
/** Last day of the winter edition (inclusive): 6 January of the following year. */
export const WINTER_END = { month: 0, day: 6 } as const;

/**
 * True from 6 December through 6 January (both inclusive), in any year.
 */
export function isWinterSeason(now: Date): boolean {
  const month = now.getMonth();
  const day = now.getDate();
  if (month === WINTER_START.month) return day >= WINTER_START.day;
  if (month === WINTER_END.month) return day <= WINTER_END.day;
  return false;
}

/**
 * Decides whether the edition is on. `?winter=1` forces it on and `?winter=0` forces
 * it off (handy for testing); otherwise it follows the date window.
 */
export function isWinterActive(now: Date, search = ''): boolean {
  const override = new URLSearchParams(search).get('winter');
  if (override === '1') return true;
  if (override === '0') return false;
  return isWinterSeason(now);
}

const FUR_BROWN = '#B5753F';
const FUR_SHADE = '#8A5528';
const FUR_MUZZLE = '#E3B98A';
const ANTLER_TAN = '#E8CF9E';
const NOSE_RED = '#FF2D2D';
const NOSE_GLOW = '#FF9A9A';
const COMET_TAIL = '#4FC3F7';
const COMET_TAIL_CORE = '#DDF1FF';
const SNOW_FLASH = '#FFD54F';
const SNOW_FLASH_SHADE = '#E0B93A';
const COAL = '#1B1B1F';
const SCARF_RED = '#E53935';
const HAT_RED = '#E53935';
const HAT_SHADE = '#B71C1C';
const POMPOM_SHADE = '#BFE3F5';
const STAR_GOLD = '#FFD54F';
const STAR_WHITE = '#FFFFFF';
const ORNAMENT_RED = '#E53935';
const ORNAMENT_GREEN = '#43A047';
const ORNAMENT_CAP = '#FFD54F';
const ICE_BLUE = '#4FC3F7';
const SNOWFLAKE = '#DDF1FF';
const WALL_BLUE = '#1E4F7A';

type Point = readonly [number, number];

function fillCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

const MIRRORED = [1, -1] as const;

function fillEllipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radiusX: number,
  radiusY: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Frightened ghost drawn as a cute Rudolph reindeer: round brown head, little antlers, big
 * shiny eyes and a glowing red nose. While flashing the fur alternates brown and golden.
 */
export function drawReindeerGhost(
  ctx: CanvasRenderingContext2D,
  { centerX, centerY, radius, animationTick, isFlashing }: GhostSpriteParams,
): void {
  const flashOn = isFlashing && Math.floor(animationTick * 8) % 2 === 1;
  const fur = flashOn ? SNOW_FLASH : FUR_BROWN;
  const shade = flashOn ? SNOW_FLASH_SHADE : FUR_SHADE;

  ctx.strokeStyle = ANTLER_TAN;
  ctx.lineWidth = Math.max(1, radius * 0.16);
  ctx.lineCap = 'round';
  for (const side of MIRRORED) {
    const baseX = centerX + side * radius * 0.35;
    const topX = centerX + side * radius * 0.6;
    ctx.beginPath();
    ctx.moveTo(baseX, centerY - radius * 0.6);
    ctx.lineTo(topX, centerY - radius * 1.15);
    ctx.moveTo(centerX + side * radius * 0.48, centerY - radius * 0.88);
    ctx.lineTo(centerX + side * radius * 0.9, centerY - radius * 0.95);
    ctx.stroke();
  }

  for (const side of MIRRORED) {
    fillEllipse(
      ctx,
      centerX + side * radius * 0.88,
      centerY - radius * 0.3,
      radius * 0.28,
      radius * 0.18,
      shade,
    );
  }
  fillEllipse(ctx, centerX, centerY + radius * 0.1, radius, radius * 0.9, shade);
  fillEllipse(ctx, centerX, centerY + radius * 0.05, radius * 0.9, radius * 0.82, fur);
  fillEllipse(ctx, centerX, centerY + radius * 0.5, radius * 0.45, radius * 0.3, FUR_MUZZLE);

  for (const side of MIRRORED) {
    fillCircle(ctx, centerX + side * radius * 0.4, centerY - radius * 0.12, radius * 0.17, COAL);
    fillCircle(
      ctx,
      centerX + side * radius * 0.4 - radius * 0.05,
      centerY - radius * 0.17,
      radius * 0.06,
      STAR_WHITE,
    );
  }

  fillCircle(ctx, centerX, centerY + radius * 0.35, radius * 0.24, NOSE_GLOW);
  fillCircle(ctx, centerX, centerY + radius * 0.35, radius * 0.17, NOSE_RED);
}

/**
 * Unit vector of the comet's travel for each facing; the tail trails the opposite way.
 */
const COMET_HEADINGS: Record<Direction, Point> = {
  [Direction.UP]: [0, -1],
  [Direction.DOWN]: [0, 1],
  [Direction.LEFT]: [-1, 0],
  [Direction.RIGHT]: [1, 0],
  [Direction.NONE]: [-0.7, 0.7],
};

/**
 * Eaten ghost drawn as a shooting comet (instead of eyes) racing back to the ghost house:
 * a glowing head with an icy tail behind it and a few twinkling sparks.
 */
export function drawCometGhost(
  ctx: CanvasRenderingContext2D,
  { centerX, centerY, radius, animationTick, direction = Direction.NONE }: GhostSpriteParams,
): void {
  const [dx, dy] = COMET_HEADINGS[direction];
  const perpX = -dy;
  const perpY = dx;
  const headX = centerX + dx * radius * 0.35;
  const headY = centerY + dy * radius * 0.35;
  const headSize = radius * 0.55;

  const tail = (width: number, length: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(headX + perpX * width, headY + perpY * width);
    ctx.lineTo(headX - dx * length, headY - dy * length);
    ctx.lineTo(headX - perpX * width, headY - perpY * width);
    ctx.closePath();
    ctx.fill();
  };
  tail(headSize * 1.1, radius * 2.3, COMET_TAIL);
  tail(headSize * 0.6, radius * 1.7, COMET_TAIL_CORE);

  const twinkle = Math.floor(animationTick * 3) % 2 === 0;
  const sparks: readonly Point[] = [
    [-1.3, 0.6],
    [-1.9, -0.5],
    [-0.9, -0.9],
  ];
  sparks.forEach(([along, across], index) => {
    if (twinkle === (index % 2 === 0)) {
      fillCircle(
        ctx,
        headX + dx * along * radius + perpX * across * radius * 0.5,
        headY + dy * along * radius + perpY * across * radius * 0.5,
        Math.max(0.8, radius * 0.1),
        STAR_WHITE,
      );
    }
  });

  fillCircle(ctx, headX, headY, headSize, STAR_GOLD);
  fillCircle(ctx, headX, headY, headSize * 0.55, STAR_WHITE);
}

/**
 * Energizer drawn as a Christmas ornament; the ball alternates red and green with the animation.
 */
export function drawOrnamentEnergizer(
  ctx: CanvasRenderingContext2D,
  { centerX, centerY, tileSize, animationTick }: TileSpriteParams,
): void {
  const radius = Math.max(3, tileSize * 0.4);
  const ball = Math.floor(animationTick * 4) % 2 === 0 ? ORNAMENT_RED : ORNAMENT_GREEN;

  ctx.fillStyle = ORNAMENT_CAP;
  ctx.fillRect(centerX - radius * 0.25, centerY - radius * 1.15, radius * 0.5, radius * 0.35);

  fillCircle(ctx, centerX, centerY + radius * 0.1, radius * 0.85, ball);
  fillCircle(ctx, centerX - radius * 0.3, centerY - radius * 0.2, radius * 0.18, STAR_WHITE);
}

/**
 * Snowflake pellet: a tiny six-armed flake with a bright center dot.
 */
export function drawSnowflakePellet(
  ctx: CanvasRenderingContext2D,
  { centerX, centerY, tileSize }: TileSpriteParams,
): void {
  const arm = Math.max(2, tileSize * 0.22);
  ctx.strokeStyle = SNOWFLAKE;
  ctx.lineWidth = Math.max(1, tileSize * 0.07);
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI) / 3;
    const dx = Math.cos(angle) * arm;
    const dy = Math.sin(angle) * arm;
    ctx.moveTo(centerX - dx, centerY - dy);
    ctx.lineTo(centerX + dx, centerY + dy);
  }
  ctx.stroke();
  fillCircle(ctx, centerX, centerY, Math.max(0.8, tileSize * 0.07), STAR_WHITE);
}

export const SNOWFLAKE_COUNT = 36;

function fract(value: number): number {
  return value - Math.floor(value);
}

/**
 * Slowly falling, gently swaying snow painted behind the maze. Positions are a pure function
 * of the animation tick, so rendering stays deterministic.
 */
export function drawSnowBackground(
  ctx: CanvasRenderingContext2D,
  { width, height, tileSize, animationTick }: BackgroundSpriteParams,
): void {
  ctx.fillStyle = SNOWFLAKE;
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < SNOWFLAKE_COUNT; i++) {
    const fallSpeed = tileSize * (0.5 + (i % 3) * 0.3);
    const x = fract(i * 0.618034) * width + Math.sin(animationTick * 0.8 + i) * tileSize * 0.4;
    const y = (fract(i * 0.754878) * height + animationTick * fallSpeed) % height;
    const size = tileSize * (0.08 + (i % 4) * 0.03);
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/**
 * Where the hat sits relative to Pacman's center, in units of `radius`. It stays upright but
 * slides toward the back of the head, away from the mouth. Facing up the mouth opens where the
 * hat would sit, so the hat drops onto the back-left rim instead.
 */
const HAT_OFFSETS: Record<Direction, Point> = {
  [Direction.RIGHT]: [-0.2, 0],
  [Direction.LEFT]: [0.2, 0],
  [Direction.DOWN]: [0, 0],
  [Direction.UP]: [-0.7, 0.45],
  [Direction.NONE]: [0, 0],
};

/**
 * Santa hat worn on Pacman's head: a curved red cone with a darker fold on one side, a fluffy
 * rounded white brim and a shaded pompom.
 */
export function drawSantaHat(
  ctx: CanvasRenderingContext2D,
  { centerX, centerY, radius, direction = Direction.NONE }: PacmanOverlayParams,
): void {
  const [offsetX, offsetY] = HAT_OFFSETS[direction];
  const hatX = centerX + offsetX * radius;
  const hatY = centerY + offsetY * radius;
  const at = (px: number, py: number): Point => [hatX + px * radius, hatY + py * radius];

  const trace = (start: Point, curves: readonly (readonly [Point, Point, Point])[]): void => {
    ctx.beginPath();
    ctx.moveTo(...at(...start));
    for (const [c1, c2, end] of curves) {
      ctx.bezierCurveTo(...at(...c1), ...at(...c2), ...at(...end));
    }
    ctx.closePath();
    ctx.fill();
  };

  const tip: Point = [-0.8, -1.5];
  const rightEdge: readonly [Point, Point, Point] = [
    [-0.35, -1.75],
    [0.45, -1.3],
    [0.75, -0.6],
  ];
  ctx.fillStyle = HAT_RED;
  trace([-0.72, -0.55], [[[-0.78, -1.0], [-0.85, -1.4], tip], rightEdge]);
  ctx.fillStyle = HAT_SHADE;
  trace([0.1, -0.62], [[[0.15, -1.0], [-0.3, -1.45], tip], rightEdge]);

  ctx.strokeStyle = STAR_WHITE;
  ctx.lineWidth = Math.max(1.5, radius * 0.34);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(...at(-0.7, -0.62));
  ctx.lineTo(...at(0.7, -0.68));
  ctx.stroke();

  const [pompomX, pompomY] = at(...tip);
  fillCircle(ctx, pompomX, pompomY, radius * 0.27, STAR_WHITE);
  fillCircle(ctx, pompomX + radius * 0.07, pompomY + radius * 0.07, radius * 0.13, POMPOM_SHADE);
}

/**
 * Soft, bell-like sound set: pure sine tones, a quiet low siren and a Jingle Bells opening.
 */
export const WINTER_SOUND: SoundProfile = {
  wakaTones: [784, 988],
  sirenBaseHz: 392,
  sirenLfoHz: 0.8,
  sirenLfoDepthHz: 12,
  sirenWaveform: 'sine',
  ghostEatenNotes: [784, 988, 1175, 1568],
  sfxWaveform: 'sine',
  gameStartMelody: [659, 659, 659, 659, 659, 659, 659, 784, 523, 587, 659],
};

export const WINTER_PAGE_TITLE = '🎄 Wakabyte – Happy Holidays';

export const WINTER_THEME: Partial<CanvasTheme> = {
  wallColor: WALL_BLUE,
  gateColor: SCARF_RED,
  pelletColor: '#FFF1C1',
  energizerColor: ORNAMENT_RED,
  backgroundColor: '#050B1F',
  frightenedColor: ICE_BLUE,
  frightenedFlashColor: SNOW_FLASH,
};

export const WINTER_SPRITES: CanvasSprites = {
  drawFrightenedGhost: drawReindeerGhost,
  drawEatenGhost: drawCometGhost,
  drawPellet: drawSnowflakePellet,
  drawEnergizer: drawOrnamentEnergizer,
  drawBackground: drawSnowBackground,
  drawPacmanOverlay: drawSantaHat,
};

const WINTER_FIREWORK_COLORS = [ORNAMENT_RED, ORNAMENT_GREEN, STAR_GOLD, STAR_WHITE, ICE_BLUE];

export const WINTER_EDITION: Edition = {
  name: 'winter',
  theme: WINTER_THEME,
  sprites: WINTER_SPRITES,
  sound: WINTER_SOUND,
  pageTitle: WINTER_PAGE_TITLE,
  winText: 'MERRY XMAS!',
  celebrationColors: [ORNAMENT_RED, ORNAMENT_GREEN, STAR_WHITE],
  celebrationWallColors: [ICE_BLUE, SCARF_RED],
  fireworksColors: WINTER_FIREWORK_COLORS,
};
