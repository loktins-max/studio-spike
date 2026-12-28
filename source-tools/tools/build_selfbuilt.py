#!/usr/bin/env python3
"""
攝影棚 — 自製素材腳本（線 B：Kenney 包冇嘅件自己砌）

產出：
  家具（trimesh 平色盒組裝，單一網格＋頂點色，原點規格跟 schema）：
    - wardrobe 衣櫃 1.2×2.0×0.6（Kenney 包冇衣櫃）
    - window   窗 1.2×1.2×0.06（原點喺中心——目錄 centerY 約定；包入面
               嗰件係成幅牆，唔啱獨立窗用）
    - stool    凳 0.35×0.45×0.35（包入面得吧凳，坐面太高，唔合 0.45 坐面規格）
  人物（pygltflib 手砌蒙皮 GLB：單一網格、單一材質、頂點色、17 條骨共享骨架）：
    - adult_female（1.65 米，長髮＋裙）
    - adult_male（1.75 米）
  人物頂點色用「角色哨兵色」（見 ROLE_COLORS）：app 載入嗰陣按場景 JSON 嘅
  appearance 將哨兵色換成實際膚色／衫色／褲色／髮色／鞋色（character-rig.js
  有同一份常數，改色要兩邊一齊改）。姿勢唔入 GLB——姿勢係 app 嗰邊嘅骨骼
  旋轉數據（character-poses），GLB 只負責骨架＋綁定姿勢（雙臂垂低、企直）。

用法：/tmp/assetenv/bin/python tools/build_selfbuilt.py
"""
import hashlib
import json
import struct
import sys
from pathlib import Path

import numpy as np
import trimesh
from pygltflib import (
    GLTF2, Accessor, Buffer, BufferView, Mesh, Node, Scene, Skin,
    Primitive, Material, PbrMetallicRoughness, Attributes,
)

ROOT = Path(__file__).resolve().parent.parent
OBJ_DIR = ROOT / "assets" / "objects"
CHR_DIR = ROOT / "assets" / "characters"

# ---------- 共用小工具 ----------

def colored_box(w, h, d, center, rgba):
    """一嚿上咗頂點色嘅長方體（人類睇得明嘅砌件單位）。"""
    box = trimesh.creation.box(extents=[w, h, d])
    box.apply_translation(center)
    color = np.array(rgba, dtype=np.uint8)
    box.visual = trimesh.visual.ColorVisuals(
        box, vertex_colors=np.tile(color, (len(box.vertices), 1))
    )
    return box


def colored_cylinder(radius, height, center, rgba, sections=20):
    # trimesh 圓柱預設沿 Z 軸，要嚟做「企直」嘅圓柱（凳面／凳脚）要先繞 X 轉 90°
    # 令軸向變 Y——趁圓柱仲喺原點嗰陣轉，之後先搬去中心點，唔好轉完先搬會走位。
    cyl = trimesh.creation.cylinder(radius=radius, height=height, sections=sections)
    cyl.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2, [1, 0, 0]))
    cyl.apply_translation(center)
    color = np.array(rgba, dtype=np.uint8)
    cyl.visual = trimesh.visual.ColorVisuals(
        cyl, vertex_colors=np.tile(color, (len(cyl.vertices), 1))
    )
    return cyl


def export_parts(parts, out_path: Path):
    mesh = trimesh.util.concatenate(parts)
    mesh.export(out_path, file_type="glb")
    size = mesh.bounds[1] - mesh.bounds[0]
    print(
        f"{out_path.name:18s} tris={len(mesh.faces):5d} "
        f"size={[round(float(v), 2) for v in size]} "
        f"file={round(out_path.stat().st_size / 1024, 1)}KB"
    )
    return {
        "triangles": int(len(mesh.faces)),
        "size_m": [round(float(v), 3) for v in size],
        "file_kb": round(out_path.stat().st_size / 1024, 1),
        "sha256": hashlib.sha256(out_path.read_bytes()).hexdigest(),
    }


# 木色系（襯 Kenney 包嘅平色木家具）
WOOD = (138, 95, 60, 255)
WOOD_LIGHT = (156, 111, 71, 255)
WOOD_DARK = (90, 62, 38, 255)
WHITE = (232, 233, 235, 255)
GLASS = (159, 200, 232, 255)


def build_wardrobe():
    parts = [
        colored_box(1.2, 1.94, 0.58, [0, 0.99, 0], WOOD),            # 櫃身
        colored_box(1.26, 0.06, 0.64, [0, 1.99, 0], WOOD_DARK),      # 頂線
        colored_box(1.26, 0.08, 0.64, [0, 0.04, 0], WOOD_DARK),      # 脚線
        colored_box(0.54, 1.78, 0.03, [-0.29, 1.0, 0.30], WOOD_LIGHT),  # 左門
        colored_box(0.54, 1.78, 0.03, [0.29, 1.0, 0.30], WOOD_LIGHT),   # 右門
    ]
    # 門柄：trimesh 圓柱本身沿 Z 軸，正好係「指向門外」嘅方向，唔使轉，
    # 直接用未轉嗰種砌法（唔經 colored_cylinder 嗰下 Y 軸校正）
    for x in (-0.06, 0.06):
        knob = trimesh.creation.cylinder(radius=0.018, height=0.05, sections=10)
        knob.apply_translation([x, 1.0, 0.33])
        knob.visual = trimesh.visual.ColorVisuals(
            knob, vertex_colors=np.tile(np.array(WOOD_DARK, dtype=np.uint8), (len(knob.vertices), 1))
        )
        parts.append(knob)
    return parts


SLATE = (90, 106, 122, 255)      # 辦公椅布面（跟目錄佔位色 0x5a6a7a）
FRAME_DARK = (34, 36, 42, 255)   # 椅架／轆架
DOOR_WOOD = (138, 106, 69, 255)  # 門板木色（跟目錄佔位色 0x8a6a45）


def build_office_chair():
    """辦公椅 0.6×1.0×0.6、坐面 0.5：Kenney chairDesk 減面會塌，改自製。
    組成：坐墊、椅背（微斜）、背柱、扶手、中央柱、圓盤底（代替五星脚，擺位距離讀得出就夠）。"""
    parts = [
        colored_box(0.46, 0.07, 0.44, [0, 0.50, 0], SLATE),          # 坐墊（頂 0.535）
        colored_box(0.44, 0.48, 0.06, [0, 0.86, -0.24], SLATE),      # 椅背
        colored_box(0.05, 0.34, 0.05, [-0.16, 0.66, -0.22], FRAME_DARK),  # 背柱左
        colored_box(0.05, 0.34, 0.05, [0.16, 0.66, -0.22], FRAME_DARK),   # 背柱右
        colored_cylinder(0.03, 0.44, [0, 0.24, 0], FRAME_DARK, sections=12),  # 中央柱
        colored_cylinder(0.29, 0.03, [0, 0.015, 0], FRAME_DARK, sections=20), # 圓盤底
    ]
    for sx in (-0.26, 0.26):  # 扶手：直柱＋橫墊
        parts.append(colored_box(0.04, 0.20, 0.04, [sx, 0.60, -0.02], FRAME_DARK))
        parts.append(colored_box(0.05, 0.03, 0.30, [sx, 0.71, 0.0], FRAME_DARK))
    return parts


def build_door():
    """門 0.9×2.1×0.1：門框＋關埋嘅門板＋門柄，正面 +Z（門柄嗰邊）。
    Kenney doorwayOpen 得框冇板，擺位圖讀唔出係門，所以自製。"""
    parts = [
        colored_box(0.08, 2.1, 0.1, [-0.41, 1.05, 0], WOOD),      # 左框
        colored_box(0.08, 2.1, 0.1, [0.41, 1.05, 0], WOOD),       # 右框
        colored_box(0.9, 0.08, 0.1, [0, 2.06, 0], WOOD),          # 頂框
        colored_box(0.74, 1.98, 0.05, [0, 1.01, 0], DOOR_WOOD),   # 門板
        colored_box(0.5, 0.7, 0.02, [0, 1.45, 0.035], WOOD_LIGHT),   # 上凹板
        colored_box(0.5, 0.55, 0.02, [0, 0.5, 0.035], WOOD_LIGHT),   # 下凹板
    ]
    knob = trimesh.creation.uv_sphere(radius=0.032, count=[10, 8])
    knob.apply_translation([0.30, 1.02, 0.055])
    knob.visual = trimesh.visual.ColorVisuals(
        knob, vertex_colors=np.tile(np.array(WOOD_DARK, dtype=np.uint8), (len(knob.vertices), 1))
    )
    parts.append(knob)
    return parts


def build_window():
    # 原點喺窗中心（目錄 centerY 約定：場景 JSON 嘅 y 係窗中心高度）
    parts = [
        colored_box(1.2, 0.07, 0.07, [0, 0.565, 0], WHITE),    # 上框
        colored_box(1.2, 0.07, 0.07, [0, -0.565, 0], WHITE),   # 下框
        colored_box(0.07, 1.06, 0.07, [-0.565, 0, 0], WHITE),  # 左框
        colored_box(0.07, 1.06, 0.07, [0.565, 0, 0], WHITE),   # 右框
        colored_box(0.05, 1.06, 0.05, [0, 0, 0], WHITE),       # 中直
        colored_box(1.06, 0.05, 0.05, [0, 0, 0], WHITE),       # 中橫
        colored_box(1.06, 1.06, 0.02, [0, 0, -0.01], GLASS),   # 玻璃（框後面）
    ]
    return parts


def build_stool():
    parts = [colored_cylinder(0.19, 0.05, [0, 0.425, 0], WOOD_LIGHT, sections=18)]
    for sx in (-0.12, 0.12):
        for sz in (-0.12, 0.12):
            parts.append(colored_cylinder(0.024, 0.40, [sx, 0.20, sz], WOOD, sections=10))
    return parts


# ---------- 人物（蒙皮 GLB） ----------

# 角色哨兵色：app 按 appearance 換色嘅對照基準（character-rig.js 要一致）
ROLE_COLORS = {
    "skin": (232, 195, 154, 255),
    "top": (217, 74, 74, 255),
    "bottom": (42, 58, 106, 255),
    "hair": (122, 74, 42, 255),
    "shoe": (240, 240, 240, 255),
}

# 骨骼表：(名, 父骨名, 關節世界座標 @ 身高 1.7 米、面向 +Z、雙臂垂低）
BONES = [
    ("hips",       None,        (0.0, 0.84, 0.0)),
    ("spine",      "hips",      (0.0, 0.98, 0.0)),
    ("chest",      "spine",     (0.0, 1.14, 0.0)),
    ("neck",       "chest",     (0.0, 1.36, 0.0)),
    ("head",       "neck",      (0.0, 1.44, 0.0)),
    ("upperArm.L", "chest",     (-0.23, 1.32, 0.0)),
    ("forearm.L",  "upperArm.L", (-0.25, 1.04, 0.0)),
    ("hand.L",     "forearm.L", (-0.26, 0.80, 0.0)),
    ("upperArm.R", "chest",     (0.23, 1.32, 0.0)),
    ("forearm.R",  "upperArm.R", (0.25, 1.04, 0.0)),
    ("hand.R",     "forearm.R", (0.26, 0.80, 0.0)),
    ("thigh.L",    "hips",      (-0.11, 0.82, 0.0)),
    ("shin.L",     "thigh.L",   (-0.11, 0.42, 0.0)),
    ("foot.L",     "shin.L",    (-0.11, 0.08, 0.0)),
    ("thigh.R",    "hips",      (0.11, 0.82, 0.0)),
    ("shin.R",     "thigh.R",   (0.11, 0.42, 0.0)),
    ("foot.R",     "shin.R",    (0.11, 0.08, 0.0)),
]
BONE_INDEX = {name: i for i, (name, _, _) in enumerate(BONES)}


def char_part(parts, w, h, d, center, bone, role):
    box = trimesh.creation.box(extents=[w, h, d])
    box.apply_translation(center)
    parts.append((box, bone, role))


def build_character(base_id: str, height: float, female: bool):
    """砌一個蒙皮人物 GLB。全部部件剛性綁單一骨（低多邊形分段風格）。"""
    s = height / 1.7  # 比例：所有尺寸按 1.7 米基準縮放
    def P(x, y, z):  # 關節座標縮放
        return (x * s, y * s, z * s)
    shoulder_x = 0.21 if female else 0.23
    chest_w = 0.30 if female else 0.33

    parts = []  # (Trimesh, 骨名, 角色)
    char_part(parts, 0.30*s, 0.17*s, 0.19*s, P(0, 0.86, 0), "hips", "bottom")        # 盆骨
    char_part(parts, 0.27*s, 0.16*s, 0.17*s, P(0, 1.05, 0), "spine", "top")          # 腰
    char_part(parts, chest_w*s, 0.24*s, 0.20*s, P(0, 1.24, 0), "chest", "top")       # 胸
    char_part(parts, 0.09*s, 0.10*s, 0.09*s, P(0, 1.40, 0), "neck", "skin")          # 頸
    char_part(parts, 0.17*s, 0.23*s, 0.19*s, P(0, 1.57, 0), "head", "skin")          # 頭
    char_part(parts, 0.185*s, 0.06*s, 0.205*s, P(0, 1.665, 0), "head", "hair")       # 髮頂
    if female:  # 長髮：後腦一幅落到膊頭
        char_part(parts, 0.185*s, 0.30*s, 0.04*s, P(0, 1.50, -0.095), "head", "hair")
        # 裙：四邊錐台（圓柱 4 分段旋轉 45°，上窄下闊）
        skirt = trimesh.creation.cylinder(radius=0.20*s, height=0.20*s, sections=4)
        verts = skirt.vertices.copy()
        top = verts[:, 1] > 0
        verts[top, 0] *= 0.78
        verts[top, 2] *= 0.78
        skirt.vertices = verts
        skirt.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 4, [0, 1, 0]))
        skirt.apply_translation(P(0, 0.76, 0))
        parts.append((skirt, "hips", "bottom"))
    for side, sign in (("L", -1), ("R", 1)):
        sx = shoulder_x * sign
        char_part(parts, 0.09*s, 0.30*s, 0.09*s, P(sx + 0.015*sign, 1.18, 0), f"upperArm.{side}", "top")   # 上臂（衫袖）
        char_part(parts, 0.075*s, 0.26*s, 0.075*s, P(sx + 0.025*sign, 0.92, 0), f"forearm.{side}", "skin") # 前臂
        char_part(parts, 0.07*s, 0.10*s, 0.045*s, P(sx + 0.03*sign, 0.76, 0), f"hand.{side}", "skin")       # 手
        tx = 0.11 * sign
        char_part(parts, 0.13*s, 0.42*s, 0.13*s, P(tx, 0.62, 0), f"thigh.{side}", "bottom")  # 大髀
        char_part(parts, 0.105*s, 0.36*s, 0.105*s, P(tx, 0.25, 0), f"shin.{side}", "bottom") # 小腿
        char_part(parts, 0.095*s, 0.06*s, 0.25*s, P(tx, 0.03, 0.045), f"foot.{side}", "shoe")  # 鞋（向前 +Z）

    # 合併幾何＋逐頂點寫入 顏色／骨編號／權重
    positions, normals, colors, joints, weights, indices = [], [], [], [], [], []
    offset = 0
    for mesh, bone, role in parts:
        v = np.asarray(mesh.vertices, dtype=np.float32)
        n = np.asarray(mesh.vertex_normals, dtype=np.float32)
        f = np.asarray(mesh.faces, dtype=np.uint32)
        rgba = np.array(ROLE_COLORS[role], dtype=np.uint8)
        j = np.zeros((len(v), 4), dtype=np.uint16)
        j[:, 0] = BONE_INDEX[bone]
        w = np.zeros((len(v), 4), dtype=np.float32)
        w[:, 0] = 1.0
        positions.append(v); normals.append(n)
        colors.append(np.tile(rgba, (len(v), 1)))
        joints.append(j); weights.append(w)
        indices.append(f + offset)
        offset += len(v)
    positions = np.concatenate(positions); normals = np.concatenate(normals)
    colors = np.concatenate(colors); joints = np.concatenate(joints)
    weights = np.concatenate(weights)
    indices = np.concatenate(indices).ravel()  # 攤平做一維索引陣列（accessor count 計元素數）

    # 打包 binary buffer（accessor 順序：POS/NORMAL/COLOR/JOINTS/WEIGHTS/INDEX/IBM）
    blob = bytearray()
    views = []
    def add_view(data: bytes, target: int):
        start = len(blob)
        blob.extend(data)
        while len(blob) % 4:  # 4-byte 對齊
            blob.append(0)
        views.append(BufferView(buffer=0, byteOffset=start, byteLength=len(data), target=target))
        return len(views) - 1
    ARRAY_BUFFER, ELEMENT_ARRAY_BUFFER = 34962, 34963
    v_pos = add_view(positions.tobytes(), ARRAY_BUFFER)
    v_nor = add_view(normals.tobytes(), ARRAY_BUFFER)
    v_col = add_view(colors.tobytes(), ARRAY_BUFFER)
    v_joi = add_view(joints.tobytes(), ARRAY_BUFFER)
    v_wei = add_view(weights.tobytes(), ARRAY_BUFFER)
    v_idx = add_view(indices.tobytes(), ELEMENT_ARRAY_BUFFER)
    # inverse bind matrices：綁定姿勢骨骼冇旋轉，IBM = 平移 -關節座標（column-major）
    ibms = []
    for name, _, (x, y, z) in BONES:
        m = np.eye(4, dtype=np.float32)
        m[0, 3], m[1, 3], m[2, 3] = -x * s, -y * s, -z * s
        ibms.append(m.T.tobytes())  # 轉置 → column-major 儲存
    v_ibm = add_view(b"".join(ibms), ARRAY_BUFFER)

    def vec_accessor(view, count, typ, comp, mn=None, mx=None, normalized=False):
        acc = Accessor(bufferView=view, byteOffset=0, componentType=comp,
                       count=count, type=typ, normalized=normalized)
        if mn is not None:
            acc.min, acc.max = mn, mx
        return acc
    FLOAT, UBYTE, USHORT, UINT = 5126, 5121, 5123, 5125
    accessors = [
        vec_accessor(v_pos, len(positions), "VEC3", FLOAT,
                     positions.min(axis=0).tolist(), positions.max(axis=0).tolist()),
        vec_accessor(v_nor, len(normals), "VEC3", FLOAT),
        # COLOR_0 用 UBYTE 一定要 normalized=True，唔係 Three.js 會將
        # 0-255 當 0-255 倍亮度，成身爆白（第一輪 QA 踩過）
        vec_accessor(v_col, len(colors), "VEC4", UBYTE, normalized=True),
        vec_accessor(v_joi, len(joints), "VEC4", USHORT),
        vec_accessor(v_wei, len(weights), "VEC4", FLOAT),
        vec_accessor(v_idx, len(indices), "SCALAR", UINT),
        vec_accessor(v_ibm, len(BONES), "MAT4", FLOAT),
    ]
    material = Material(
        name="character_vertex_color",
        pbrMetallicRoughness=PbrMetallicRoughness(
            baseColorFactor=[1.0, 1.0, 1.0, 1.0], metallicFactor=0.0, roughnessFactor=0.9
        ),
    )
    primitive = Primitive(
        attributes=Attributes(POSITION=0, NORMAL=1, COLOR_0=2, JOINTS_0=3, WEIGHTS_0=4),
        indices=5, material=0,
    )
    mesh_obj = Mesh(name=base_id, primitives=[primitive])

    # 節點：root（名 = base id）→ [網格節點, hips 骨]；骨節點平移 = 相對父骨
    nodes = []
    bone_node_index = {}
    root_children = []
    mesh_node = Node(name=f"{base_id}_mesh", mesh=0, skin=0)
    nodes.append(mesh_node)
    mesh_node_idx = 0
    root_children.append(mesh_node_idx)
    for name, parent, (x, y, z) in BONES:
        world = np.array([x * s, y * s, z * s])
        if parent is None:
            local = world
            root_children.append(len(nodes))
        else:
            parent_world = np.array(BONES[BONE_INDEX[parent]][2]) * s
            local = world - parent_world
        node = Node(name=name, translation=local.tolist())
        bone_node_index[name] = len(nodes)
        nodes.append(node)
    for name, parent, _ in BONES:
        if parent is not None:
            p = nodes[bone_node_index[parent]]
            p.children = (p.children or []) + [bone_node_index[name]]
    root = Node(name=base_id, children=root_children)
    nodes.append(root)
    root_idx = len(nodes) - 1

    skin = Skin(
        name=f"{base_id}_skin",
        joints=[bone_node_index[name] for name, _, _ in BONES],
        inverseBindMatrices=6,
        skeleton=bone_node_index["hips"],
    )
    gltf = GLTF2()
    gltf.asset.version = "2.0"
    gltf.asset.generator = "studio-app build_selfbuilt.py"
    gltf.buffers = [Buffer(byteLength=len(blob))]
    gltf.bufferViews = views
    gltf.accessors = accessors
    gltf.materials = [material]
    gltf.meshes = [mesh_obj]
    gltf.skins = [skin]
    gltf.nodes = nodes
    gltf.scenes = [Scene(nodes=[root_idx])]
    gltf.scene = 0
    out = CHR_DIR / f"{base_id}.glb"
    gltf.set_binary_blob(bytes(blob))
    gltf.save_binary(str(out))
    tris = int(len(indices) // 3)
    print(
        f"{out.name:18s} tris={tris:5d} bones={len(BONES)} height={height} "
        f"file={round(out.stat().st_size / 1024, 1)}KB"
    )
    return {
        "triangles": tris,
        "size_m": [round(0.36 * s, 3), round(height, 3), round(0.25 * s, 3)],
        "file_kb": round(out.stat().st_size / 1024, 1),
        "sha256": hashlib.sha256(out.read_bytes()).hexdigest(),
        "bones": len(BONES),
    }


def main() -> int:
    OBJ_DIR.mkdir(parents=True, exist_ok=True)
    CHR_DIR.mkdir(parents=True, exist_ok=True)
    records = {}
    records["wardrobe"] = export_parts(build_wardrobe(), OBJ_DIR / "wardrobe.glb")
    records["window"] = export_parts(build_window(), OBJ_DIR / "window.glb")
    records["stool"] = export_parts(build_stool(), OBJ_DIR / "stool.glb")
    records["chair_office"] = export_parts(build_office_chair(), OBJ_DIR / "chair_office.glb")
    records["door"] = export_parts(build_door(), OBJ_DIR / "door.glb")
    records["adult_female"] = build_character("adult_female", 1.65, female=True)
    records["adult_male"] = build_character("adult_male", 1.75, female=False)
    path = Path(__file__).resolve().parent / "selfbuilt-manifest.json"
    path.write_text(json.dumps(records, indent=2, ensure_ascii=False))
    print(f"自製件記錄 → {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
