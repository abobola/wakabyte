import { GhostState } from './ai';
import { SoundManager } from './audio';
import { attachKeyboardControls, TouchController } from './controls';
import {
  type Difficulty,
  GameLoop,
  INPUT_BUFFER_TIMEOUT_BY_DIFFICULTY,
  loadHighScore,
  parseDifficulty,
  saveHighScore,
  toggleDifficulty,
} from './core';
import { CanvasRenderer, Celebration, type RenderableGhost } from './render';
import {
  type Edition,
  HALLOWEEN_EDITION,
  isHalloweenActive,
  isWinterActive,
  WINTER_EDITION,
} from './themes';
import { createSwitchView, createToggleButtonView, resolveStatus } from './ui';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;

if (!canvas) {
  throw new Error('Canvas element #game-canvas not found in DOM.');
}

const SCALE = 2;
const TILE_SIZE = 8;

// Seasonal edition (undefined = regular arcade look).
// Halloween: 24 Oct - 5 Nov 2026, or ?halloween=1/0. Winter: 6 Dec - 6 Jan, or ?winter=1/0
const pickEdition = (now: Date, search: string): Edition | undefined => {
  if (isHalloweenActive(now, search)) return HALLOWEEN_EDITION;
  if (isWinterActive(now, search)) return WINTER_EDITION;
  return undefined;
};
const edition = pickEdition(new Date(), window.location.search);

if (edition?.pageTitle) {
  document.title = edition.pageTitle;
}

const soundManager = new SoundManager({ profile: edition?.sound });

const renderer = new CanvasRenderer({
  canvas,
  scale: SCALE,
  tileSize: TILE_SIZE,
  theme: edition?.theme,
  sprites: edition?.sprites,
});

// The best score is remembered between visits when storage is available (it may be blocked)
const getStorage = (): Storage | undefined => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};
const storage = getStorage();
let savedHighScore = loadHighScore(storage);

const gameLoop = GameLoop.createDefault({
  tileSize: TILE_SIZE,
  highScore: savedHighScore,
  onPelletEaten: () => soundManager.playPellet(),
  onEnergizerEaten: () => soundManager.playEnergizer(),
  onGhostEaten: () => soundManager.playGhostEaten(),
  onPacmanDeath: () => soundManager.playDeath(),
  onLevelCleared: () => soundManager.playLevelClear(),
});

const pacman = gameLoop.getPacman();
const ghosts = gameLoop.getGhosts();
const grid = gameLoop.getGrid();
const waveTimer = gameLoop.getWaveTimer();
const scoreManager = gameLoop.getScoreManager();
const collisionManager = gameLoop.getCollisionManager();

// Only writes when the best score has grown, so it is cheap to call often
const persistHighScore = (): void => {
  const highScore = scoreManager.getHighScore();
  if (highScore > savedHighScore && saveHighScore(storage, highScore)) {
    savedHighScore = highScore;
  }
};

const celebration = new Celebration({
  width: grid.width * TILE_SIZE,
  height: grid.height * TILE_SIZE,
  fireworksColors: edition?.fireworksColors,
  wallColors: edition?.celebrationWallColors,
});

// Unlock Web Audio context on first user interaction to comply with browser autoplay policies
const unlockAudio = (): void => {
  soundManager.resume().catch((error: unknown) => {
    // The browser may refuse to resume audio; the game stays playable and the sound switch stays off
    console.warn('Unable to resume audio context', error);
  });
};

// Audio that is not running yet (not loaded or suspended by autoplay policy) is silent,
// so the first mute press turns sound on instead of muting
const toggleSound = (): void => {
  if (soundManager.isAudible()) {
    soundManager.setMuted(true);
    return;
  }
  soundManager.setMuted(false);
  unlockAudio();
};

// Easy keeps an early turn until it can be applied; hard forgets it after a short time.
// The choice is remembered between visits when storage is available.
const DIFFICULTY_STORAGE_KEY = 'wakabyte.difficulty';

const loadDifficulty = (): Difficulty => {
  try {
    return parseDifficulty(window.localStorage.getItem(DIFFICULTY_STORAGE_KEY));
  } catch {
    return parseDifficulty(undefined);
  }
};

const saveDifficulty = (value: Difficulty): void => {
  try {
    window.localStorage.setItem(DIFFICULTY_STORAGE_KEY, value);
  } catch {
    // Storage may be blocked (private mode); the choice then lasts for this visit only
  }
};

let difficulty = loadDifficulty();
pacman.setInputBufferTimeoutMs(INPUT_BUFFER_TIMEOUT_BY_DIFFICULTY[difficulty]);

const toggleDifficultyMode = (): void => {
  difficulty = toggleDifficulty(difficulty);
  pacman.setInputBufferTimeoutMs(INPUT_BUFFER_TIMEOUT_BY_DIFFICULTY[difficulty]);
  saveDifficulty(difficulty);
};

// A finished run (win or game over) can be restarted with Enter or a tap on the canvas
const restartIfFinished = (): void => {
  if (gameLoop.isGameOver() || gameLoop.isLevelCleared()) {
    gameLoop.restartGame();
  }
};

// Keyboard input binding for responsive player controls
attachKeyboardControls(window, {
  onDirection: (direction) => pacman.requestDirection(direction),
  onPauseToggle: () => gameLoop.togglePause(),
  onMuteToggle: toggleSound,
  onDifficultyToggle: toggleDifficultyMode,
  onRestart: restartIfFinished,
});

// Registered after the keyboard handler so the first 'M' press is handled before audio is unlocked
window.addEventListener('keydown', unlockAudio, { once: true });
window.addEventListener('click', unlockAudio, { once: true });
window.addEventListener('touchstart', unlockAudio, { once: true });
window.addEventListener('pointerdown', unlockAudio, { once: true });

// The browser may suspend or interrupt audio while the tab is hidden or the device is locked;
// try to recover when the player comes back (the button label follows the real audio state)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    persistHighScore();
  } else if (soundManager.isInitialized()) {
    unlockAudio();
  }
});

// Save a run in progress when the page is closed or navigated away
window.addEventListener('pagehide', persistHighScore);

canvas.addEventListener('click', restartIfFinished);

const pauseButton = document.getElementById('btn-pause');
const muteButton = document.getElementById('btn-mute');
const difficultyButton = document.getElementById('btn-difficulty');

// Touch and virtual on-screen gamepad controller for mobile and touch-enabled devices
new TouchController({
  dpadElement: document.getElementById('dpad'),
  dpadUp: document.getElementById('btn-up'),
  dpadDown: document.getElementById('btn-down'),
  dpadLeft: document.getElementById('btn-left'),
  dpadRight: document.getElementById('btn-right'),
  pauseButton,
  muteButton,
  difficultyButton,
  swipeElement: canvas,
  onDirection: (direction) => pacman.requestDirection(direction),
  onPauseToggle: () => gameLoop.togglePause(),
  onMuteToggle: toggleSound,
  onDifficultyToggle: toggleDifficultyMode,
  onInteraction: unlockAudio,
});

const pauseButtonView = createToggleButtonView(
  pauseButton,
  { icon: '⏸', label: 'PAUSE' },
  { icon: '▶', label: 'PLAY' },
);
// Pause is an action, so its face names the next action. Sound and difficulty are preferences,
// so they are switches: switched on means sound on (audio that is not running yet counts as off)
// and hard mode.
const soundSwitchView = createSwitchView(muteButton);
const difficultySwitchView = createSwitchView(difficultyButton);

let lastTimestamp = performance.now();

function frameStep(currentTimestamp: number): void {
  const deltaSeconds = (currentTimestamp - lastTimestamp) / 1000;
  lastTimestamp = currentTimestamp;

  // 1. Advance simulation step
  gameLoop.update(deltaSeconds);
  const isGameOver = collisionManager.isGameOver();
  const isLevelCleared = gameLoop.isLevelCleared();
  if (isGameOver || isLevelCleared) {
    persistHighScore();
  }

  // 2. Manage continuous ambient procedural audio state
  const isFrightened = waveTimer.isFrightened();
  const hasEatenGhosts = ghosts.some((g) => g.getState() === GhostState.EATEN);
  const ambientMode = SoundManager.resolveAmbientMode({
    isFrightened,
    hasEatenGhosts,
    isPaused: gameLoop.isPaused(),
    isGameOver: isGameOver || isLevelCleared,
  });
  soundManager.updateAmbient(ambientMode);

  // 2b. Reflect pause/sound/difficulty state in the action controls
  pauseButtonView.setToggled(gameLoop.isPaused());
  soundSwitchView.setChecked(soundManager.isAudible());
  difficultySwitchView.setChecked(difficulty === 'hard');

  // 2c. Win celebration: fireworks keep going until the player restarts
  celebration.update(isLevelCleared, deltaSeconds);

  // 3. Map renderable ghost visual states
  const isFlashing = waveTimer.isFrightenedFlashing();
  const renderableGhosts: RenderableGhost[] = ghosts.map((ghost) => ({
    type: ghost.getType(),
    position: ghost.getPosition(),
    direction: ghost.getDirection(),
    state: ghost.getState(),
    isFlashing,
  }));

  // 4. Render composite frame
  const animationTick = Math.floor(currentTimestamp / 120);
  renderer.render({
    grid,
    pacman: {
      position: pacman.getPosition(),
      direction: pacman.getDirection(),
      isMoving: pacman.isMoving(),
    },
    // Ghosts leave the stage for the celebration
    ghosts: celebration.filterGhosts(renderableGhosts),
    wallColor: celebration.getWallColor(animationTick),
    particles: celebration.getParticles(),
    hud: {
      score: scoreManager.getScore(),
      highScore: scoreManager.getHighScore(),
      frightenedTimeLeft: isFrightened ? waveTimer.getFrightenedTimeRemaining() : undefined,
      frightenedFlashing: isFlashing,
      lives: collisionManager.getLives(),
      ...resolveStatus(
        {
          isGameOver,
          isLevelCleared,
          isPaused: gameLoop.isPaused(),
          pacmanDirection: pacman.getDirection(),
          animationTick,
        },
        { winText: edition?.winText, celebrationColors: edition?.celebrationColors },
      ),
    },
    energizerVisible: Math.floor(currentTimestamp / 250) % 2 === 0,
    animationTick,
  });

  requestAnimationFrame(frameStep);
}

requestAnimationFrame(frameStep);
