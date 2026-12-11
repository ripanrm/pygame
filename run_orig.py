"""Runs the ORIGINAL Python SnakeEnv/loadModel headlessly and logs a trace.

tkinter is stubbed only because the GUI class is not needed for the env logic.
random.randint is replaced by a shared LCG so the food spawns are reproducible.
"""
import sys, types, random, json, os

sys.modules["tkinter"] = types.ModuleType("tkinter")  # headless: no display needed
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np
import snake_original as orig


class Lcg:
    def __init__(self, seed):
        self.s = seed & 0xFFFFFFFF

    def next(self):
        self.s = (self.s * 1664525 + 1013904223) & 0xFFFFFFFF
        return self.s


env_rng = Lcg(12345)
act_rng = Lcg(678)
random.randint = lambda a, b: a + (env_rng.next() % (b - a + 1))

q = orig.loadModel()
env = orig.SnakeEnv()
out = []

EPISODES = 200
for ep in range(EPISODES):
    ai = ep % 2 == 0
    state = env.reset()
    out.append({"ev": "reset", "ep": ep, "state": state,
                "snake": [list(p) for p in env.snake], "food": list(env.food)})
    for t in range(1000):
        if ai:
            action = int(np.argmax(q[state]))
        else:
            action = act_rng.next() % 3
        nxt, reward, done = env.step(action)
        out.append({"ev": "step", "ep": ep, "t": t, "action": action,
                    "state": nxt, "reward": reward, "done": done,
                    "snake": [list(p) for p in env.snake], "food": list(env.food),
                    "dir": env.direction, "steps": env.steps})
        state = nxt
        if done:
            break

with open(sys.argv[1] if len(sys.argv) > 1 else "parity_py.jsonl", "w") as f:
    for row in out:
        f.write(json.dumps(row, separators=(",", ":")) + "\n")
print("python events:", len(out), "episodes:", EPISODES)
