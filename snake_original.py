import tkinter as tk
import random
import numpy as np
import os
import json

MODEL_FILE = "snake_qtable.json"

GRID_SIZE = 20
CELL_SIZE = 25

WIDTH = GRID_SIZE * CELL_SIZE
HEIGHT = GRID_SIZE * CELL_SIZE


DIRECTIONS = [
    (0, -1),
    (1, 0),
    (0, 1),
    (-1, 0)
]

# This windows control
BACKGROUND = "#141414"
GRID_SIZE = 20
COLS = 25
ROWS = 25
WIDTH = COLS * GRID_SIZE
HEIGHT = COLS * GRID_SIZE + 2

# This make windows
class SnakeEnv:

    def __init__(self):
        self.reset()

    def reset(self):
        self.direction = 1

        self.snake = [
            (GRID_SIZE // 2, GRID_SIZE // 2),
            (GRID_SIZE // 2 - 1, GRID_SIZE // 2)
        ]

        self.food = self.spawn_food()
        self.steps = 0

        return self.get_state()

    def spawn_food(self):
        while True:
            food = (
                random.randint(0, GRID_SIZE - 1),
                random.randint(0, GRID_SIZE - 1)
            )

            if food not in self.snake:
                return food

    def move_position(self, position, direction):
        dx, dy = DIRECTIONS[direction]

        return (
            position[0] + dx,
            position[1] + dy
        )

    def is_collision(self, position):
        x, y = position

        # Wall collision
        if x < 0 or x >= GRID_SIZE:
            return True

        if y < 0 or y >= GRID_SIZE:
            return True

        # Body collision
        return position in self.snake[:-1]

    def get_state(self):
        head = self.snake[0]

        straight = self.direction
        right = (self.direction + 1) % 4
        left = (self.direction - 1) % 4

        danger_straight = self.is_collision(
            self.move_position(head, straight)
        )

        danger_right = self.is_collision(
            self.move_position(head, right)
        )

        danger_left = self.is_collision(
            self.move_position(head, left)
        )

        food_left = self.food[0] < head[0]
        food_right = self.food[0] > head[0]

        food_up = self.food[1] < head[1]
        food_down = self.food[1] > head[1]

        # 11 binary features = 2048 possible states
        features = [
            danger_straight,
            danger_right,
            danger_left,

            self.direction == 0,
            self.direction == 1,
            self.direction == 2,
            self.direction == 3,

            food_left,
            food_right,
            food_up,
            food_down
        ]

        state = 0

        for i, value in enumerate(features):
            if value:
                state |= (1 << i)

        return state

    def step(self, action):
        old_distance = (
            abs(self.snake[0][0] - self.food[0]) +
            abs(self.snake[0][1] - self.food[1])
        )

        # Change direction
        if action == 1:
            self.direction = (self.direction + 1) % 4

        elif action == 2:
            self.direction = (self.direction - 1) % 4

        head = self.move_position(
            self.snake[0],
            self.direction
        )

        self.steps += 1

        if self.is_collision(head):
            return self.get_state(), -10, True

        self.snake.insert(0, head)

        reward = -0.1

        # Eat food
        if head == self.food:
            reward = 10

            self.food = self.spawn_food()

            self.steps = 0

        else:
            self.snake.pop()

            new_distance = (
                abs(head[0] - self.food[0]) +
                abs(head[1] - self.food[1])
            )

            # Small reward for approaching food
            if new_distance < old_distance:
                reward += 0.2
            else:
                reward -= 0.2

        # Prevent endless episodes
        if self.steps >= 300:
            return self.get_state(), -5, True

        return self.get_state(), reward, False

class SnakeGame:

    def __init__(self, q_table):

        self.q_table = q_table
        self.root = tk.Tk()
        self.root.title("Snake Game - Python")
        self.root.resizable(False, False)
        self.env = SnakeEnv()
        self.canvas = tk.Canvas(
            self.root,
            width=WIDTH,
            height=HEIGHT,
            bg=BACKGROUND,
            highlightthickness=0
        )
        self.canvas.pack()
        self.snake = []
        self.direction = (1 , 0)
        self.food = None
        self.dx = 0
        self.dy = 0
        self.dt = 25

        self.score = 0
        self.game_over = False

        self.canvas.pack()

        self.running = True
        self.ai_mode = True

        self.root.bind("<space>", self.toggle_ai)
        self.root.bind("<Up>", lambda e: self.set_direction(0))
        self.root.bind("<Right>", lambda e: self.set_direction(1))
        self.root.bind("<Down>", lambda e: self.set_direction(2))
        self.root.bind("<Left>", lambda e: self.set_direction(3))

        self.draw()
        self.update_game()

        self.root.mainloop()

    def toggle_ai(self, event=None):
        self.ai_mode = not self.ai_mode

    def set_direction(self, direction):
        # print(self.ai_mode)
        if self.ai_mode:
            return

        # Prevent reversing direction
        if (direction - self.env.direction) % 4 == 2:
            return

        self.env.direction = direction

    def draw_cell(self, position, color):

        x, y = position
        self.canvas.create_rectangle(
            x * CELL_SIZE,
            y * CELL_SIZE,
            (x + 1) * CELL_SIZE,
            (y + 1) * CELL_SIZE,
            fill=color,
            outline="#ffffff", width=1
        )

    def draw(self):

        self.canvas.delete("all")

        # Draw snake
        for i, segment in enumerate(self.env.snake):

            color = "lime" if i == 0 else "green"

            self.draw_cell(segment, color)

        # Draw food
        self.draw_cell(self.env.food, "red")

        score = len(self.env.snake) - 2

        mode = "AI" if self.ai_mode else "Manual"

        self.canvas.create_text(
            10,
            10,
            anchor="nw",
            fill="white",
            font=("Arial", 12),
            text=f"Score: {score} | Mode: {mode}"
        )

    def update_game(self):

        if not self.running:
            return

        if self.ai_mode:
            # print(self.ai_mode)
            state = self.env.get_state()
            action = int(
                np.argmax(self.q_table[state])
            )
            # print(state)
        else:
            action = 0

        _, _, done = self.env.step(action)
        if done:

            self.draw()

            self.canvas.create_text(
                WIDTH // 2,
                HEIGHT // 2,
                fill="yellow",
                font=("Arial", 24, "bold"),
                text="GAME OVER"
            )

            self.running = False
            return

        self.draw()

        self.root.after(100, self.update_game)

# class GameSe:
#     def __init__(self, table_f):
#         super().__init__()
#         self.table = table_f
#         self.root = tk.Tk()
#         self.root.title("Snake Game - Python")
#         self.root.resizable(False, False)
#         self.env = SnakeEnv()
#         self.canvas = tk.Canvas(
#             self.root,
#             width=WIDTH,
#             height=HEIGHT,
#             bg=BACKGROUND,
#             highlightthickness=0
#         )
#         self.canvas.pack()
#         self.snake = []
#         self.direction = (1 , 0)
#         self.food = None
#         self.dx = 0
#         self.dy = 0
#         self.dt = 25

#         self.score = 0
#         self.game_over = False

#         self.game_timer = None
#         self.root.bind("<Up>", lambda e: self.change_heading((0, -1)))
#         self.root.bind("<Down>", lambda e: self.change_heading((0, 1)))
#         self.root.bind("<Left>", lambda e: self.change_heading((-1, 0)))
#         self.root.bind("<Right>", lambda e: self.change_heading((1, 0)))
#         self.reset_game()

#     def update_game(self):
#         if not self.running:
#             return

#         if self.ai_mode:

#             state = self.env.get_state()
#             action = int(
#                 np.argmax(self.q_table[state])
#             )
#         else:
#             action = 0

#         _, _, done = self.env.step(action)

#     def change_heading(self, new_direction):
#         # self.ram = (dx,dy)
#         # self.dx, self.dy = self.ram
#         if self.game_over:
#             return

#         # Prevent reversing
#         if (
#             new_direction[0] == -self.direction[0]
#             and new_direction[1] == -self.direction[1]
#         ):
#             return

#         self.direction = new_direction

#     def render(self):
#         self.canvas.delete("all")
#         for i, segment in enumerate(self.snake):
#             x, y = segment
#             self.canvas.create_rectangle(
#                 x * GRID_SIZE, y * GRID_SIZE,
#                 (x + 1) * GRID_SIZE, (y + 1) * GRID_SIZE,
#                 fill="#1b4332",
#                 outline="#ffffff", width=1
#             )
#         if self.food is not None:
#             x, y = self.food
#             self.canvas.create_rectangle(
#                 x * GRID_SIZE, y * GRID_SIZE,
#                 (x + 1) * GRID_SIZE, (y + 1) * GRID_SIZE,
#                 fill="#e63946",
#                 outline="#ffffff", width=1
#             )

#         # if self.snake[0][0] < self.food[0]:
#         #     self.direction = (1, 0)
#         # elif self.snake[0][0] > self.food[0]:
#         #     self.direction = (-1, 0)
#         # elif self.snake[0][1] < self.food[1]:
#         #     self.direction = (0, 1)
#         # elif self.snake[0][1] > self.food[1]:
#         #     self.direction = (0, -1)

#         #AI mode
#         self.state = self.env.get_state()
#         self.action = int(
#                 np.argmax(self.table[self.state])
#             )
#         # self.next_state, self.reward, self.done = self.action
#         print(self.action)
#         head_x, head_y = self.snake[0]
#         dir_x, dir_y = self.direction
#         new_head = (
#             head_x + dir_x, head_y + dir_y
#         )
        
#         # Wall collision
#         if not (
#             0 <= new_head[0] < COLS
#             and 0 <= new_head[1] < ROWS
#         ):
#             self.game_over = True
#             return

#         # Check whether food is eaten
#         eating = new_head == self.food

#         # Allow moving into the current tail cell
#         # if the tail will move away this turn.
#         body = self.snake if eating else self.snake[:-1]

#         # Self collision
#         if new_head in body:
#             self.game_over = True
#             return
#         self.snake.insert(0, new_head)
#         if eating:
        
#             self.score += 1

#             self.food = self.create_food()

#             # Board completed
#             if self.food is None:
#                 self.game_over = True
#         else:
#             self.snake.pop()
#         self.root.after(100, self.render)

#     def create_food(self):
#         empty_cells = [
#             (x, y)
#             for x in range(COLS)
#             for y in range(ROWS)
#             if (x, y) not in self.snake
#         ]

#         if not empty_cells:
#             return None

#         return random.choice(empty_cells)
#     def reset_game(self):
#         self.snake = [(COLS // 2, ROWS // 2)]
#         self.direction = (1, 0)
#         self.food = self.create_food()
#         self.score = 0
#         self.game_over = False
#         self.render()

def loadModel():
    if not os.path.exists(MODEL_FILE):
        raise FileExistsError("model not working")

    with open(MODEL_FILE, "r") as file:
        table_f = np.array(
            json.load(file),
            dtype=np.float32
        )
    return table_f
if "__main__" == __name__:

    # Start the game
    table_f = loadModel()
    game = SnakeGame(table_f)
    game.root.mainloop()
