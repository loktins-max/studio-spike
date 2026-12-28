#!/usr/bin/env python3
"""
將 /tmp/qa-shots 入面嘅逐件截圖拼成聯絡表（每格下面寫返 assetId），
等 QA 可以逐件對名驗收，唔使開幾十張圖。
用法：/tmp/assetenv/bin/python tools/montage.py [front|angle]
輸出：qa-contact-<view>.png（studio-app 目錄）
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

SHOTS = Path("/tmp/qa-shots")
OUT_DIR = Path(__file__).resolve().parent.parent
IDS = [
    'sofa_1seat', 'sofa_2seat', 'table_dining', 'table_round', 'desk', 'chair_dining',
    'chair_office', 'stool', 'bed_single', 'bed_double', 'wardrobe', 'bookshelf',
    'shelf', 'fridge', 'plant', 'lamp_floor', 'bench', 'rug',
    'door', 'window', 'book', 'laptop', 'cardboard_box', 'trash_bin',
    'adult_female', 'adult_male', 'adult_female_posed',
]
COLS = 5
LABEL_H = 22


def main() -> int:
    view = sys.argv[1] if len(sys.argv) > 1 else "front"
    files = [SHOTS / f"{i}_{view}.png" for i in IDS]
    files = [f for f in files if f.exists()]
    if not files:
        print("冇截圖，先行 qa-turntable.mjs")
        return 1
    cell_w, cell_h = Image.open(files[0]).size
    rows = (len(files) + COLS - 1) // COLS
    sheet = Image.new("RGB", (COLS * cell_w, rows * (cell_h + LABEL_H)), (24, 26, 32))
    draw = ImageDraw.Draw(sheet)
    for idx, f in enumerate(files):
        x = (idx % COLS) * cell_w
        y = (idx // COLS) * (cell_h + LABEL_H)
        sheet.paste(Image.open(f), (x, y))
        draw.text((x + 8, y + cell_h + 4), f.stem.replace(f"_{view}", ""), fill=(255, 210, 63))
    out = OUT_DIR / f"qa-contact-{view}.png"
    sheet.save(out)
    print(f"{len(files)} 格 → {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
