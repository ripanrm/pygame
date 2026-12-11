/*
 * Snake Game - JavaScript
 * Converted from the Python/tkinter version (SnakeEnv, SnakeGame, loadModel).
 *
 * Works in the browser (loaded by index.html) and in Node.js (module.exports).
 */
"use strict";

// ---------------------------------------------------------------------------
// Configuration (same values as the Python version)
// ---------------------------------------------------------------------------
const MODEL_FILE = "snake_qtable.json";

const CELL_SIZE = 25;
const GRID_SIZE = 20;

// Window control
const BACKGROUND = "#141414";
const COLS = 25;
const ROWS = 25;
const WIDTH = COLS * GRID_SIZE;        // 500
const HEIGHT = COLS * GRID_SIZE + 2;   // 502

const TICK_MS = 100;        // root.after(100, ...)
const MAX_STEPS = 300;      // "Prevent endless episodes"

const DIRECTIONS = [
  [0, -1],  // 0: up
  [1, 0],   // 1: right
  [0, 1],   // 2: down
  [-1, 0],  // 3: left
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Python-style modulo (result always has the sign of n)
function mod(a, n) {
  return ((a % n) + n) % n;
}

// Tuple equality (Python: a == b for tuples)
function posEq(a, b) {
  return a[0] === b[0] && a[1] === b[1];
}

// Python: random.randint(a, b) -> inclusive on both ends
function defaultRandint(a, b) {
  return a + Math.floor(Math.random() * (b - a + 1));
}

// Python: np.argmax(row) -> index of first maximum
function argmax(row) {
  let best = 0;
  for (let i = 1; i < row.length; i++) {
    if (row[i] > row[best]) best = i;
  }
  return best;
}

// ---------------------------------------------------------------------------
// SnakeEnv
// ---------------------------------------------------------------------------
class SnakeEnv {
  constructor(randint = defaultRandint) {
    this.randint = randint;
    this.reset();
  }

  reset() {
    this.direction = 1;

    const half = Math.floor(GRID_SIZE / 2);
    this.snake = [
      [half, half],
      [half - 1, half],
    ];

    this.food = this.spawnFood();
    this.steps = 0;

    return this.getState();
  }

  spawnFood() {
    while (true) {
      const food = [
        this.randint(0, GRID_SIZE - 1),
        this.randint(0, GRID_SIZE - 1),
      ];

      if (!this.snake.some((p) => posEq(p, food))) {
        return food;
      }
    }
  }

  movePosition(position, direction) {
    const [dx, dy] = DIRECTIONS[direction];
    return [position[0] + dx, position[1] + dy];
  }

  isCollision(position) {
    const [x, y] = position;

    // Wall collision
    if (x < 0 || x >= GRID_SIZE) return true;
    if (y < 0 || y >= GRID_SIZE) return true;

    // Body collision (tail is excluded, it moves away)
    return this.snake.slice(0, -1).some((p) => posEq(p, position));
  }

  getState() {
    const head = this.snake[0];

    const straight = this.direction;
    const right = mod(this.direction + 1, 4);
    const left = mod(this.direction - 1, 4);

    const dangerStraight = this.isCollision(this.movePosition(head, straight));
    const dangerRight = this.isCollision(this.movePosition(head, right));
    const dangerLeft = this.isCollision(this.movePosition(head, left));

    const foodLeft = this.food[0] < head[0];
    const foodRight = this.food[0] > head[0];

    const foodUp = this.food[1] < head[1];
    const foodDown = this.food[1] > head[1];

    // 11 binary features = 2048 possible states
    const features = [
      dangerStraight,
      dangerRight,
      dangerLeft,

      this.direction === 0,
      this.direction === 1,
      this.direction === 2,
      this.direction === 3,

      foodLeft,
      foodRight,
      foodUp,
      foodDown,
    ];

    let state = 0;
    for (let i = 0; i < features.length; i++) {
      if (features[i]) {
        state |= 1 << i;
      }
    }

    return state;
  }

  // Returns { state, reward, done } (Python: (state, reward, done) tuple)
  step(action) {
    const oldDistance =
      Math.abs(this.snake[0][0] - this.food[0]) +
      Math.abs(this.snake[0][1] - this.food[1]);

    // Change direction
    if (action === 1) {
      this.direction = mod(this.direction + 1, 4);
    } else if (action === 2) {
      this.direction = mod(this.direction - 1, 4);
    }

    const head = this.movePosition(this.snake[0], this.direction);

    this.steps += 1;

    if (this.isCollision(head)) {
      return { state: this.getState(), reward: -10, done: true };
    }

    this.snake.unshift(head);

    let reward = -0.1;

    // Eat food
    if (posEq(head, this.food)) {
      reward = 10;

      this.food = this.spawnFood();

      this.steps = 0;
    } else {
      this.snake.pop();

      const newDistance =
        Math.abs(head[0] - this.food[0]) +
        Math.abs(head[1] - this.food[1]);

      // Small reward for approaching food
      if (newDistance < oldDistance) {
        reward += 0.2;
      } else {
        reward -= 0.2;
      }
    }

    // Prevent endless episodes
    if (this.steps >= MAX_STEPS) {
      return { state: this.getState(), reward: -5, done: true };
    }

    return { state: this.getState(), reward, done: false };
  }
}

// ---------------------------------------------------------------------------
// Model loading (Python: loadModel)
// ---------------------------------------------------------------------------

// Converts the parsed JSON (2D list) into float32 rows, like np.array(..., dtype=np.float32)
function buildQTable(data) {
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error("model not working");
  }
  return data.map((row) => Float32Array.from(row));
}

// Browser: fetch the JSON model file next to index.html
async function loadModel(url = MODEL_FILE) {
  let response;
  try {
    response = await fetch(url, { cache: "no-store" });
  } catch (err) {
    throw new Error("model not working");
  }
  if (!response.ok) {
    throw new Error("model not working");
  }
  return buildQTable(await response.json());
}

// ---------------------------------------------------------------------------
// SnakeGame (Python: SnakeGame class with tkinter root + canvas)
// ---------------------------------------------------------------------------
class SnakeGame {
  constructor(qTable, canvas) {
    this.qTable = qTable;
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");

    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    this.env = new SnakeEnv();
    this.snake = [];
    this.direction = [1, 0];
    this.food = null;
    this.dx = 0;
    this.dy = 0;
    this.dt = 25;

    this.score = 0;
    this.gameOver = false;

    this.running = true;
    this.aiMode = true;
    this.timer = null;

    // root.bind(...)
    this.onKeyDown = (e) => this.handleKey(e);
    window.addEventListener("keydown", this.onKeyDown);
  }

  handleKey(e) {
    const keys = ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"];
    if (e.key === " " || e.key === "Spacebar") {
      e.preventDefault();
      this.toggleAi();
    } else if (keys.includes(e.key)) {
      e.preventDefault();
      this.setDirection(keys.indexOf(e.key));
    }
  }

  toggleAi() {
    this.aiMode = !this.aiMode;
  }

  setDirection(direction) {
    if (this.aiMode) {
      return;
    }

    // Prevent reversing direction
    if (mod(direction - this.env.direction, 4) === 2) {
      return;
    }

    this.env.direction = direction;
  }

  drawCell(position, color) {
    const [x, y] = position;
    const ctx = this.ctx;

    ctx.fillStyle = color;
    ctx.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, CELL_SIZE);

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(x * CELL_SIZE + 0.5, y * CELL_SIZE + 0.5, CELL_SIZE - 1, CELL_SIZE - 1);
  }

  draw() {
    const ctx = this.ctx;

    // canvas.delete("all") + background
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Draw snake
    this.env.snake.forEach((segment, i) => {
      const color = i === 0 ? "lime" : "green";
      this.drawCell(segment, color);
    });

    // Draw food
    this.drawCell(this.env.food, "red");

    const score = this.env.snake.length - 2;
    const mode = this.aiMode ? "AI" : "Manual";

    ctx.font = "12px Arial";
    ctx.fillStyle = "white";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`Score: ${score} | Mode: ${mode}`, 10, 10);
  }

  update() {
    if (!this.running) {
      return;
    }

    let action;
    if (this.aiMode) {
      const state = this.env.getState();
      action = argmax(this.qTable[state]);
    } else {
      action = 0;
    }

    const { done } = this.env.step(action);
    if (done) {
      this.draw();

      const ctx = this.ctx;
      ctx.font = "bold 24px Arial";
      ctx.fillStyle = "yellow";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("GAME OVER", Math.floor(WIDTH / 2), Math.floor(HEIGHT / 2));

      this.running = false;
      return;
    }

    this.draw();

    // root.after(100, self.update_game)
    this.timer = setTimeout(() => this.update(), TICK_MS);
  }

  start() {
    this.draw();
    this.update();
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
    window.removeEventListener("keydown", this.onKeyDown);
  }
}

// ---------------------------------------------------------------------------
// Original commented-out class "GameSe" (kept as comments, translated to JS)
// ---------------------------------------------------------------------------
// class GameSe {
//   constructor(tableF) {
//     this.table = tableF;
//     this.canvas = document.getElementById("game");   // tk.Tk() + tk.Canvas
//     this.env = new SnakeEnv();
//     this.snake = [];
//     this.direction = [1, 0];
//     this.food = null;
//     this.dx = 0;
//     this.dy = 0;
//     this.dt = 25;
//
//     this.score = 0;
//     this.gameOver = false;
//
//     this.gameTimer = null;
//     window.addEventListener("keydown", (e) => {
//       if (e.key === "ArrowUp") this.changeHeading([0, -1]);
//       if (e.key === "ArrowDown") this.changeHeading([0, 1]);
//       if (e.key === "ArrowLeft") this.changeHeading([-1, 0]);
//       if (e.key === "ArrowRight") this.changeHeading([1, 0]);
//     });
//     this.resetGame();
//   }
//
//   updateGame() {
//     if (!this.running) return;
//
//     if (this.aiMode) {
//       const state = this.env.getState();
//       const action = argmax(this.table[state]);
//     } else {
//       const action = 0;
//     }
//
//     const { done } = this.env.step(action);
//   }
//
//   changeHeading(newDirection) {
//     // if (this.gameOver) return;
//
//     // Prevent reversing
//     if (newDirection[0] === -this.direction[0] &&
//         newDirection[1] === -this.direction[1]) {
//       return;
//     }
//
//     this.direction = newDirection;
//   }
//
//   render() {
//     this.ctx.fillStyle = BACKGROUND;
//     this.ctx.fillRect(0, 0, WIDTH, HEIGHT);
//     for (let i = 0; i < this.snake.length; i++) {
//       const [x, y] = this.snake[i];
//       this.ctx.fillStyle = "#1b4332";
//       this.ctx.fillRect(x * GRID_SIZE, y * GRID_SIZE, GRID_SIZE, GRID_SIZE);
//     }
//     if (this.food !== null) {
//       const [x, y] = this.food;
//       this.ctx.fillStyle = "#e63946";
//       this.ctx.fillRect(x * GRID_SIZE, y * GRID_SIZE, GRID_SIZE, GRID_SIZE);
//     }
//
//     // AI mode
//     this.state = this.env.getState();
//     this.action = argmax(this.table[this.state]);
//     console.log(this.action);
//
//     const [headX, headY] = this.snake[0];
//     const [dirX, dirY] = this.direction;
//     const newHead = [headX + dirX, headY + dirY];
//
//     // Wall collision
//     if (!(newHead[0] >= 0 && newHead[0] < COLS &&
//           newHead[1] >= 0 && newHead[1] < ROWS)) {
//       this.gameOver = true;
//       return;
//     }
//
//     // Check whether food is eaten
//     const eating = posEq(newHead, this.food);
//
//     // Allow moving into the current tail cell if the tail moves away this turn
//     const body = eating ? this.snake : this.snake.slice(0, -1);
//
//     // Self collision
//     if (body.some((p) => posEq(p, newHead))) {
//       this.gameOver = true;
//       return;
//     }
//     this.snake.unshift(newHead);
//     if (eating) {
//       this.score += 1;
//       this.food = this.createFood();
//       // Board completed
//       if (this.food === null) this.gameOver = true;
//     } else {
//       this.snake.pop();
//     }
//     setTimeout(() => this.render(), 100);
//   }
//
//   createFood() {
//     const emptyCells = [];
//     for (let x = 0; x < COLS; x++) {
//       for (let y = 0; y < ROWS; y++) {
//         if (!this.snake.some((p) => posEq(p, [x, y]))) emptyCells.push([x, y]);
//       }
//     }
//     if (emptyCells.length === 0) return null;
//     return emptyCells[Math.floor(Math.random() * emptyCells.length)];
//   }
//
//   resetGame() {
//     this.snake = [[Math.floor(COLS / 2), Math.floor(ROWS / 2)]];
//     this.direction = [1, 0];
//     this.food = this.createFood();
//     this.score = 0;
//     this.gameOver = false;
//     this.render();
//   }
// }

// ---------------------------------------------------------------------------
// Entry point (Python: if "__main__" == __name__)
// ---------------------------------------------------------------------------
function showError(canvas, message) {
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = "#ff5555";
  ctx.font = "16px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(message, WIDTH / 2, HEIGHT / 2);
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  window.addEventListener("DOMContentLoaded", async () => {
    document.title = "Snake Game - JavaScript";
    const canvas = document.getElementById("game");

    try {
      const qTable = await loadModel();
      const game = new SnakeGame(qTable, canvas);
      game.start();
      window.snakeGame = game;
    } catch (err) {
      console.error(err);
      showError(canvas, err.message);
    }
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    MODEL_FILE,
    GRID_SIZE,
    CELL_SIZE,
    WIDTH,
    HEIGHT,
    MAX_STEPS,
    DIRECTIONS,
    mod,
    posEq,
    argmax,
    SnakeEnv,
    buildQTable,
    loadModel,
    SnakeGame,
  };
}
