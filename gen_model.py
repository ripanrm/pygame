import json

# Deterministic test Q-table (2048 states x 3 actions) so both versions load the same model.
# Replace snake_qtable.json with your own trained table when you have one.
s = 2024
rows = []
for _ in range(2048):
    row = []
    for _ in range(3):
        s = (s * 1664525 + 1013904223) & 0xFFFFFFFF
        row.append(round((s / 2**32) * 2 - 1, 4))
    rows.append(row)

with open("snake_qtable.json", "w") as f:
    json.dump(rows, f)
print("wrote snake_qtable.json", len(rows), "x", len(rows[0]))
