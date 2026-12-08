import { describe, expect, it, vi } from 'vitest';
import { GhostState } from '../src/ai';
import { Direction, Grid, Vector2D } from '../src/core';
import { CanvasRenderer, type GhostSpriteParams } from '../src/render';
import {
  drawCometGhost,
  drawOrnamentEnergizer,
  drawReindeerGhost,
  drawSantaHat,
  drawSnowBackground,
  drawSnowflakePellet,
  isWinterActive,
  isWinterSeason,
  SNOWFLAKE_COUNT,
  WINTER_EDITION,
  WINTER_PAGE_TITLE,
  WINTER_SOUND,
} from '../src/themes';

interface Call {
  method: string;
  fillStyle: string;
}

function createRecordingContext(): { ctx: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = [];
  const state: { fillStyle: string } = { fillStyle: '' };
  const ctx = new Proxy(state, {
    get(target, prop) {
      if (prop === 'fillStyle') return target.fillStyle;
      return (..._args: unknown[]) => {
        calls.push({ method: String(prop), fillStyle: target.fillStyle });
      };
    },
    set(target, prop, value) {
      if (prop === 'fillStyle') target.fillStyle = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

const params = (overrides: Partial<GhostSpriteParams> = {}): GhostSpriteParams => ({
  centerX: 50,
  centerY: 50,
  radius: 14,
  animationTick: 0,
  isFlashing: false,
  ...overrides,
});

describe('Winter edition', () => {
  describe('date window', () => {
    it('is active from 6 Dec through 6 Jan, across the new year', () => {
      expect(isWinterSeason(new Date(2026, 11, 6, 0, 0, 0))).toBe(true);
      expect(isWinterSeason(new Date(2026, 11, 25))).toBe(true);
      expect(isWinterSeason(new Date(2026, 11, 31, 23, 59, 59))).toBe(true);
      expect(isWinterSeason(new Date(2027, 0, 1))).toBe(true);
      expect(isWinterSeason(new Date(2027, 0, 6, 23, 59, 59))).toBe(true);
    });

    it('is inactive before 6 Dec and after 6 Jan', () => {
      expect(isWinterSeason(new Date(2026, 11, 5, 23, 59, 59))).toBe(false);
      expect(isWinterSeason(new Date(2027, 0, 7, 0, 0, 0))).toBe(false);
      expect(isWinterSeason(new Date(2026, 6, 1))).toBe(false);
      expect(isWinterSeason(new Date(2026, 10, 30))).toBe(false);
    });

    it('lets ?winter=1 force the edition on and ?winter=0 force it off', () => {
      expect(isWinterActive(new Date(2026, 6, 1), '?winter=1')).toBe(true);
      expect(isWinterActive(new Date(2026, 11, 20), '?winter=0')).toBe(false);
      expect(isWinterActive(new Date(2026, 11, 20), '')).toBe(true);
      expect(isWinterActive(new Date(2026, 6, 1), '?other=1')).toBe(false);
    });
  });

  describe('edition content', () => {
    it('provides theme, sprites, sound, title and win text', () => {
      expect(WINTER_EDITION.theme?.wallColor).toBeDefined();
      expect(WINTER_EDITION.sprites?.drawFrightenedGhost).toBe(drawReindeerGhost);
      expect(WINTER_EDITION.sprites?.drawEatenGhost).toBe(drawCometGhost);
      expect(WINTER_EDITION.sprites?.drawEnergizer).toBe(drawOrnamentEnergizer);
      expect(WINTER_EDITION.sprites?.drawPellet).toBe(drawSnowflakePellet);
      expect(WINTER_EDITION.sprites?.drawBackground).toBe(drawSnowBackground);
      expect(WINTER_EDITION.sprites?.drawPacmanOverlay).toBe(drawSantaHat);
      expect(WINTER_EDITION.theme?.wallColor).not.toBe('#4FC3F7');
      expect(WINTER_EDITION.theme?.frightenedColor).toBe('#4FC3F7');
      expect(WINTER_EDITION.theme?.frightenedFlashColor).toBe('#FFD54F');
      expect(WINTER_EDITION.sound).toBe(WINTER_SOUND);
      expect(WINTER_EDITION.pageTitle).toBe(WINTER_PAGE_TITLE);
      expect(WINTER_EDITION.winText).toBe('MERRY XMAS!');
      expect(WINTER_EDITION.fireworksColors?.length).toBeGreaterThan(0);
    });
  });

  describe('sound', () => {
    it('uses soft sine tones and a Jingle Bells style start melody', () => {
      expect(WINTER_SOUND.sfxWaveform).toBe('sine');
      expect(WINTER_SOUND.sirenWaveform).toBe('sine');
      expect(WINTER_SOUND.gameStartMelody?.slice(0, 3)).toEqual([659, 659, 659]);
      expect(WINTER_SOUND.sirenBaseHz).toBeLessThan(450);
    });
  });

  describe('snow and Santa hat', () => {
    const background = (animationTick: number) => ({
      width: 224,
      height: 288,
      tileSize: 8,
      animationTick,
    });

    it('draws one dot per snowflake and restores the alpha', () => {
      const alphas: number[] = [];
      const { ctx, calls } = createRecordingContext();
      const tracked = new Proxy(ctx, {
        set(target, prop, value) {
          if (prop === 'globalAlpha') alphas.push(value);
          return Reflect.set(target, prop, value);
        },
      });
      drawSnowBackground(tracked, background(0));
      expect(calls.filter((c) => c.method === 'arc')).toHaveLength(SNOWFLAKE_COUNT);
      expect(alphas[alphas.length - 1]).toBe(1);
    });

    it('keeps every snowflake on the canvas while it falls', () => {
      const positions: number[][] = [];
      const ctx = {
        fillStyle: '',
        globalAlpha: 1,
        beginPath: () => {},
        fill: () => {},
        arc: (x: number, y: number) => positions.push([x, y]),
      } as unknown as CanvasRenderingContext2D;
      drawSnowBackground(ctx, background(0));
      drawSnowBackground(ctx, background(12.5));
      expect(positions).toHaveLength(SNOWFLAKE_COUNT * 2);
      for (const [, y] of positions) {
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThan(288);
      }
      expect(positions[0]).not.toEqual(positions[SNOWFLAKE_COUNT]);
    });

    it('draws a red hat with a darker fold, a rounded white brim and a shaded pompom', () => {
      const { ctx, calls } = createRecordingContext();
      drawSantaHat(ctx, { centerX: 50, centerY: 50, radius: 14, animationTick: 0 });
      const fills = calls.filter((c) => c.method === 'fill').map((c) => c.fillStyle);
      expect(fills).toEqual(['#E53935', '#B71C1C', '#FFFFFF', '#BFE3F5']);
      expect(calls.filter((c) => c.method === 'bezierCurveTo')).toHaveLength(4);
      expect(calls.filter((c) => c.method === 'stroke')).toHaveLength(1);
    });

    it('moves the hat away from the mouth depending on the facing direction', () => {
      const pompomAt = (direction: Direction): number[] => {
        const arcs: number[][] = [];
        const ctx = new Proxy(
          { fillStyle: '' },
          {
            get(target, prop) {
              if (prop === 'fillStyle') return target.fillStyle;
              if (prop === 'arc') return (x: number, y: number) => arcs.push([x, y]);
              return () => {};
            },
            set: () => true,
          },
        ) as unknown as CanvasRenderingContext2D;
        drawSantaHat(ctx, { centerX: 50, centerY: 50, radius: 10, animationTick: 0, direction });
        return arcs[0];
      };

      const down = pompomAt(Direction.DOWN);
      expect(pompomAt(Direction.RIGHT)[0]).toBeLessThan(down[0]);
      expect(pompomAt(Direction.LEFT)[0]).toBeGreaterThan(down[0]);
      const up = pompomAt(Direction.UP);
      expect(up[0]).toBeLessThan(down[0]);
      expect(up[1]).toBeGreaterThan(down[1]);
    });

    it('is painted by the renderer behind the maze and over a living Pacman only', () => {
      const drawBackground = vi.fn();
      const drawPacmanOverlay = vi.fn();
      const grid = Grid.fromStringArray(['####', '#..#', '####']);
      const { ctx } = createRecordingContext();
      const renderer = new CanvasRenderer({
        context: ctx,
        tileSize: 8,
        scale: 2,
        sprites: { drawBackground, drawPacmanOverlay },
      });
      const pacman = { position: new Vector2D(12, 12), direction: Direction.RIGHT };

      renderer.render({ grid, pacman, animationTick: 1.5 });
      expect(drawBackground).toHaveBeenCalledTimes(1);
      expect(drawBackground.mock.calls[0][1]).toMatchObject({ tileSize: 16, animationTick: 1.5 });
      expect(drawPacmanOverlay).toHaveBeenCalledTimes(1);
      expect(drawPacmanOverlay.mock.calls[0][1]).toMatchObject({
        centerX: 24,
        centerY: 24,
        direction: Direction.RIGHT,
      });

      renderer.renderPacman({ ...pacman, isDying: true, deathProgress: 0.5 });
      expect(drawPacmanOverlay).toHaveBeenCalledTimes(1);
    });
  });

  describe('sprites', () => {
    it('draws a snowflake pellet as three crossing strokes plus a center dot', () => {
      const { ctx, calls } = createRecordingContext();
      drawSnowflakePellet(ctx, { centerX: 50, centerY: 50, tileSize: 16, animationTick: 0 });
      expect(calls.filter((c) => c.method === 'moveTo')).toHaveLength(3);
      expect(calls.filter((c) => c.method === 'lineTo')).toHaveLength(3);
      expect(calls.some((c) => c.method === 'stroke')).toBe(true);
      expect(calls.some((c) => c.method === 'fill' && c.fillStyle === '#FFFFFF')).toBe(true);
    });

    it('renders snowflake pellets through the renderer', () => {
      const grid = Grid.fromStringArray(['####', '#.o#', '####']);
      const { ctx, calls } = createRecordingContext();
      const renderer = new CanvasRenderer({
        context: ctx,
        tileSize: 8,
        scale: 2,
        sprites: WINTER_EDITION.sprites,
      });
      renderer.renderPellets(grid, true, 0);
      expect(calls.some((c) => c.method === 'stroke')).toBe(true);
    });
    it('draws a brown reindeer with antlers, shiny eyes and a glowing red nose', () => {
      const { ctx, calls } = createRecordingContext();
      drawReindeerGhost(ctx, params());
      expect(calls.some((c) => c.method === 'fill' && c.fillStyle === '#B5753F')).toBe(true);
      expect(calls.some((c) => c.method === 'fill' && c.fillStyle === '#FF2D2D')).toBe(true);
      expect(calls.some((c) => c.method === 'fill' && c.fillStyle === '#FF9A9A')).toBe(true);
      expect(calls.some((c) => c.method === 'stroke')).toBe(true);
    });

    it('flashes the reindeer golden on alternate flash phases', () => {
      const on = createRecordingContext();
      drawReindeerGhost(on.ctx, params({ isFlashing: true, animationTick: 0.125 }));
      expect(on.calls.some((c) => c.fillStyle === '#FFD54F')).toBe(true);
      expect(on.calls.some((c) => c.fillStyle === '#B5753F')).toBe(false);

      const off = createRecordingContext();
      drawReindeerGhost(off.ctx, params({ isFlashing: true, animationTick: 0 }));
      expect(off.calls.some((c) => c.fillStyle === '#FFD54F')).toBe(false);
    });

    it('draws a comet for eaten ghosts: icy tail, gold head with a white core', () => {
      const { ctx, calls } = createRecordingContext();
      drawCometGhost(ctx, params());
      const fills = calls.filter((c) => c.method === 'fill').map((c) => c.fillStyle);
      expect(fills.slice(0, 2)).toEqual(['#4FC3F7', '#DDF1FF']);
      expect(fills.slice(-2)).toEqual(['#FFD54F', '#FFFFFF']);
    });

    it('trails the comet tail behind its direction of travel', () => {
      const tailTip = (direction: Direction): number[] => {
        const tips: number[][] = [];
        const ctx = new Proxy(
          { fillStyle: '' },
          {
            get(target, prop) {
              if (prop === 'fillStyle') return target.fillStyle;
              if (prop === 'lineTo') return (x: number, y: number) => tips.push([x, y]);
              return () => {};
            },
            set: () => true,
          },
        ) as unknown as CanvasRenderingContext2D;
        drawCometGhost(ctx, params({ direction }));
        return tips[0];
      };

      expect(tailTip(Direction.RIGHT)[0]).toBeLessThan(50);
      expect(tailTip(Direction.LEFT)[0]).toBeGreaterThan(50);
      expect(tailTip(Direction.UP)[1]).toBeGreaterThan(50);
      expect(tailTip(Direction.DOWN)[1]).toBeLessThan(50);
    });

    it('twinkles the comet sparks with the animation', () => {
      const arcs = (animationTick: number) => {
        const { ctx, calls } = createRecordingContext();
        drawCometGhost(ctx, params({ animationTick }));
        return calls.filter((c) => c.method === 'arc').length;
      };
      expect(arcs(0)).not.toBe(arcs(0.34));
    });

    it('draws an ornament energizer whose ball alternates red and green', () => {
      const fills = (animationTick: number) => {
        const { ctx, calls } = createRecordingContext();
        drawOrnamentEnergizer(ctx, {
          centerX: 50,
          centerY: 50,
          tileSize: 16,
          animationTick,
        });
        return calls.filter((c) => c.method === 'fill').map((c) => c.fillStyle);
      };
      expect(fills(0)).toContain('#E53935');
      expect(fills(0)).not.toContain('#43A047');
      expect(fills(0.25)).toContain('#43A047');
    });
  });

  describe('renderer integration', () => {
    const render = (state: GhostState) => {
      const { ctx, calls } = createRecordingContext();
      const renderer = new CanvasRenderer({
        context: ctx,
        tileSize: 8,
        scale: 2,
        theme: WINTER_EDITION.theme,
        sprites: WINTER_EDITION.sprites,
      });
      renderer.renderGhost({ position: new Vector2D(40, 40), state }, 0);
      return calls;
    };

    it('uses the reindeer for frightened ghosts and a comet for eaten ghosts', () => {
      expect(render(GhostState.FRIGHTENED).some((c) => c.fillStyle === '#B5753F')).toBe(true);
      expect(render(GhostState.EATEN).some((c) => c.fillStyle === '#FFD54F')).toBe(true);
    });

    it('keeps the regular ghost sprite for chasing ghosts', () => {
      const calls = render(GhostState.CHASE);
      expect(calls.some((c) => c.fillStyle === '#B5753F')).toBe(false);
    });

    it('swaps the energizer in the renderer', () => {
      const grid = Grid.fromStringArray(['####', '#.o#', '####']);
      const { ctx, calls } = createRecordingContext();
      const renderer = new CanvasRenderer({
        context: ctx,
        tileSize: 8,
        scale: 2,
        sprites: WINTER_EDITION.sprites,
      });
      renderer.renderPellets(grid, true, 0);
      expect(calls.some((c) => c.method === 'fill' && c.fillStyle === '#E53935')).toBe(true);
    });
  });
});
