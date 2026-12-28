#!/usr/bin/env python3
"""
攝影棚 — Kenney Furniture Kit 入庫腳本（線 B 素材生產）

做咩：將 Kenney Furniture Kit（CC0）嘅 GLB 逐件正規化成我哋目錄嘅出貨格式：
  1. 全部子網格合併成單一網格（draw calls 每件 = 1，守 ≤25 預算）
  2. 材質底色焗入頂點色（個包冇貼圖，係平色材質，所以冇視覺損失）
  3. 統一比例 ×2.0（個包自己嘅單位：門口高 1.01 → 2.02 米，對返真實米制；
     成個包用同一倍數，先保到包內部比例一致）
  4. 原點歸位：XZ 移去包圍盒中心、y 貼地（min.y = 0），跟 schema 座標規格
  5. 個別素材要額外校正面向嗰陣，用 ROTATE_Y 校正表（QA 轉台驗過先加）

輸入：/tmp/kenney-furniture/Models/GLTF format/<Kenney 名>.glb
輸出：assets/objects/<assetId>.glb ＋ tools/intake-manifest.json（量度記錄）

用法：/tmp/assetenv/bin/python tools/intake_kenney.py
"""
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import trimesh

SRC_DIR = Path("/tmp/kenney-furniture/Models/GLTF format")
OUT_DIR = Path(__file__).resolve().parent.parent / "assets" / "objects"
KIT_SCALE = 2.0  # Kenney 包單位 → 米（門口 1.01 單位 ≈ 2.02 米）

# Kenney 名 → 我哋目錄 assetId（schema v0.1 enum，唔准改名）
ASSET_MAP = {
    "loungeChair": "sofa_1seat",
    "loungeSofa": "sofa_2seat",
    "tableCross": "table_dining",
    "tableRound": "table_round",
    "desk": "desk",
    "chairCushion": "chair_dining",
    # chair_office 唔入呢張表：唯一來源 chairDesk 有 588 面，quadric decimation
    # 減到 400 上限嗰陣體積唔見咗 46%（支架太幼，減面即塌）——改去自製
    # （build_selfbuilt.py），授權清單有記低成件事。
    "bedSingle": "bed_single",
    "bedDouble": "bed_double",
    "bookcaseOpen": "bookshelf",
    "bookcaseOpenLow": "shelf",
    "kitchenFridge": "fridge",
    "pottedPlant": "plant",
    "lampRoundFloor": "lamp_floor",
    "bench": "bench",
    "rugRectangle": "rug",
    # door 唔入呢張表：doorwayOpen 嗰件得門框、冇門板（QA 轉台驗過），
    # 擺位工具入面「門」要讀得出係門——改去自製（build_selfbuilt.py）。
    "books": "book",
    "laptop": "laptop",
    "cardboardBoxClosed": "cardboard_box",
    "trashcan": "trash_bin",
}

# 面向校正（度，繞 Y）：QA 轉台截圖驗出「正面唔向 +Z」先喺度加，唔好估
ROTATE_Y = {}


def part_color(part) -> np.ndarray:
    """攞一個子網格嘅平色（RGBA, 0-255）。優先順序：材質底色 → 既有頂點色平均 → 白。"""
    visual = part.visual
    material = getattr(visual, "material", None)
    base = getattr(material, "baseColorFactor", None) if material is not None else None
    if base is not None:
        rgba = np.asarray(base, dtype=float)
        if rgba.max() <= 1.0:
            rgba = rgba * 255.0
        return rgba.astype(np.uint8)
    if getattr(visual, "vertex_colors", None) is not None:
        return np.asarray(visual.vertex_colors).mean(axis=0).astype(np.uint8)
    return np.array([255, 255, 255, 255], dtype=np.uint8)


def normalize(src_path: Path, extra_rot_y: float = 0.0) -> trimesh.Trimesh:
    scene = trimesh.load(src_path, force="scene")
    parts = []
    for part in scene.dump(concatenate=False):
        if not isinstance(part, trimesh.Trimesh) or len(part.faces) == 0:
            continue
        color = part_color(part)
        part.visual = trimesh.visual.ColorVisuals(
            part, vertex_colors=np.tile(color, (len(part.vertices), 1))
        )
        parts.append(part)
    if not parts:
        raise ValueError(f"{src_path.name}: 冇可用幾何")
    merged = trimesh.util.concatenate(parts)

    # 比例＋面向校正（繞原點轉，再統一縮放）
    if extra_rot_y:
        rot = trimesh.transformations.rotation_matrix(
            np.radians(extra_rot_y), [0, 1, 0]
        )
        merged.apply_transform(rot)
    merged.apply_scale(KIT_SCALE)

    # 原點歸位：XZ 中心 → 0、min.y → 0
    bounds = merged.bounds
    centre_xz = (bounds[0] + bounds[1]) / 2.0
    shift = np.array([-centre_xz[0], -bounds[0][1], -centre_xz[2]])
    merged.apply_translation(shift)
    return merged


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for kenney_name, asset_id in ASSET_MAP.items():
        src = SRC_DIR / f"{kenney_name}.glb"
        if not src.exists():
            print(f"缺源檔：{src}")
            return 1
        mesh = normalize(src, ROTATE_Y.get(asset_id, 0.0))
        out = OUT_DIR / f"{asset_id}.glb"
        mesh.export(out, file_type="glb")
        size = mesh.bounds[1] - mesh.bounds[0]
        manifest[asset_id] = {
            "source_name": kenney_name,
            "triangles": int(len(mesh.faces)),
            "size_m": [round(float(v), 3) for v in size],
            "file_kb": round(out.stat().st_size / 1024, 1),
            "sha256": hashlib.sha256(out.read_bytes()).hexdigest(),
        }
        print(
            f"{asset_id:16s} <- {kenney_name:20s} tris={len(mesh.faces):5d} "
            f"size={[round(float(v),2) for v in size]} file={manifest[asset_id]['file_kb']}KB"
        )
    manifest_path = Path(__file__).resolve().parent / "intake-manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False))
    print(f"共 {len(manifest)} 件 → {OUT_DIR}；記錄 → {manifest_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
