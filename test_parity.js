// Runs the JavaScript SnakeEnv with the SAME LCG-driven inputs as run_orig.py
// and writes the trace in the same format, so the two files can be diffed.
const fs = require("fs");
const path = require("path");
const { SnakeEnv, buildQTable, argmax } = require("./snake.js");

function makeLcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
}

const envRng = makeLcg(12345);
const actRng = makeLcg(678);
const randint = (a, b) => a + (envRng() % (b - a + 1));

const model = JSON.parse(fs.readFileSync(path.join(__dirname, "snake_qtable.json"), "utf8"));
const q = buildQTable(model);

const env = new SnakeEnv(randint);
const out = [];
const EPISODES = 200;

for (let ep = 0; ep < EPISODES; ep++) {
  const ai = ep % 2 === 0;
  let state = env.reset();
  out.push({ ev: "reset", ep, state, snake: env.snake.map((p) => [...p]), food: [...env.food] });
  for (let t = 0; t < 1000; t++) {
    const action = ai ? argmax(q[state]) : actRng() % 3;
    const r = env.step(action);
    out.push({
      ev: "step", ep, t, action,
      state: r.state, reward: r.reward, done: r.done,
      snake: env.snake.map((p) => [...p]), food: [...env.food],
      dir: env.direction, steps: env.steps,
    });
    state = r.state;
    if (r.done) break;
  }
}

const outFile = process.argv[2] || "parity_js.jsonl";
fs.writeFileSync(outFile, out.map((r) => JSON.stringify(r)).join("\n") + "\n");
console.log("js events:", out.length, "episodes:", EPISODES);
