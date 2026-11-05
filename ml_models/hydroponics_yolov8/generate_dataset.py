#!/usr/bin/env python3
"""
Hydroponics YOLOv8 Dataset Generator & Synthesizer
==================================================
Generates labeled training and validation images for:
  - Class 0: healthy_lettuce
  - Class 1: chlorosis_lettuce
  - Class 2: necrosis_lettuce
  - Class 3: empty_pot (Crucial negative class to prevent false detections)

Also includes utility to integrate Roboflow Hydroponics datasets.
"""

import os
import random
import math
import numpy as np
try:
    import cv2
except ImportError:
    import sys
    print("Please install opencv-python: pip install opencv-python numpy")
    sys.exit(1)

OUTPUT_DIR = os.path.dirname(os.path.abspath(__file__))
DATASET_DIR = os.path.join(OUTPUT_DIR, "dataset")

TRAIN_IMG_DIR = os.path.join(DATASET_DIR, "images", "train")
VAL_IMG_DIR = os.path.join(DATASET_DIR, "images", "val")
TRAIN_LBL_DIR = os.path.join(DATASET_DIR, "labels", "train")
VAL_LBL_DIR = os.path.join(DATASET_DIR, "labels", "val")

for d in [TRAIN_IMG_DIR, VAL_IMG_DIR, TRAIN_LBL_DIR, VAL_LBL_DIR]:
    os.makedirs(d, exist_ok=True)


def draw_pvc_channel(img, y_pos, tube_height=140):
    """Draws realistic white/gray PVC hydroponic NFT channel with shadows."""
    w = img.shape[1]
    # Channel body gradient
    for dy in range(tube_height):
        ratio = dy / tube_height
        val = int(220 + 30 * math.sin(ratio * math.pi))
        cv2.line(img, (0, y_pos + dy), (w, y_pos + dy), (val - 15, val, val), 1)
    # Channel top and bottom edge seams
    cv2.line(img, (0, y_pos), (w, y_pos), (140, 150, 160), 2)
    cv2.line(img, (0, y_pos + tube_height), (w, y_pos + tube_height), (120, 130, 140), 3)


def draw_net_pot(img, cx, cy, radius=42):
    """Draws an empty net pot with rockwool cube."""
    # Outer dark plastic lip
    cv2.circle(img, (cx, cy), radius, (35, 40, 45), -1)
    cv2.circle(img, (cx, cy), radius, (15, 20, 25), 3)
    # Inner mesh basket pattern
    cv2.circle(img, (cx, cy), int(radius * 0.75), (55, 60, 65), -1)
    # Rockwool substrate cube in center
    rw_half = int(radius * 0.45)
    rw_color = (60, 75, 80)  # Wet brown/green substrate
    cv2.rectangle(img, (cx - rw_half, cy - rw_half), (cx + rw_half, cy + rw_half), rw_color, -1)
    cv2.rectangle(img, (cx - rw_half, cy - rw_half), (cx + rw_half, cy + rw_half), (40, 50, 55), 1)


def draw_plant_foliage(img, cx, cy, radius=55, condition="healthy"):
    """Draws realistic lettuce rosette foliage."""
    # Draw base pot first
    draw_net_pot(img, cx, cy, int(radius * 0.7))

    # Leaf colors based on physiological stress condition
    if condition == "healthy":
        leaf_bgr = (40 + random.randint(-5, 10), 180 + random.randint(-15, 25), 45 + random.randint(-10, 15))
        core_bgr = (90, 230, 95)
    elif condition == "chlorosis":
        # Yellowing / pale lime chlorotic tissue
        leaf_bgr = (25 + random.randint(-5, 5), 210 + random.randint(-10, 20), 220 + random.randint(-10, 25))
        core_bgr = (40, 235, 245)
    else:  # necrosis
        # Brown / scorched / necrotic margin tissue
        leaf_bgr = (20 + random.randint(-5, 10), 45 + random.randint(-10, 15), 110 + random.randint(-15, 30))
        core_bgr = (30, 120, 50)

    # Outer rosette leaves
    num_leaves = random.randint(7, 11)
    for i in range(num_leaves):
        angle = (2.0 * math.pi * i / num_leaves) + random.uniform(-0.15, 0.15)
        dist = radius * random.uniform(0.7, 1.05)
        lx = int(cx + dist * math.cos(angle))
        ly = int(cy + dist * math.sin(angle))
        axes = (int(radius * random.uniform(0.45, 0.65)), int(radius * random.uniform(0.3, 0.45)))
        rot_deg = int(math.degrees(angle))
        cv2.ellipse(img, (lx, ly), axes, rot_deg, 0, 360, leaf_bgr, -1)
        cv2.ellipse(img, (lx, ly), axes, rot_deg, 0, 360, (int(leaf_bgr[0] * 0.7), int(leaf_bgr[1] * 0.7), int(leaf_bgr[2] * 0.7)), 1)

    # Central heart / core leaves
    cv2.circle(img, (cx, cy), int(radius * 0.4), core_bgr, -1)


def generate_sample(img_width=1280, img_height=720, is_empty_scene=False):
    """
    Generates one training image with ground truth YOLO bounding boxes for:
      Class 0: pipe (PVC NFT channel)
      Class 1: empty_hole (circular net pot hole with no plant)
      Class 2: healthy_plant (green rosette lettuce)
      Class 3: chlorosis_leaf (yellowing foliage)
      Class 4: necrosis_leaf (brown necrotic tissue / tipburn lesion)
    """
    # Background lab wall / dark hydroponic room
    bg_val = random.randint(18, 35)
    img = np.full((img_height, img_width, 3), bg_val, dtype=np.uint8)

    # Ambient lighting variation
    gradient = np.linspace(0.85, 1.15, img_width).reshape(1, -1, 1)
    img = np.clip(img * gradient, 0, 255).astype(np.uint8)

    boxes = []

    # Single pipe or dual parallel pipes
    has_dual_pipe = random.random() < 0.35 and not is_empty_scene
    pipe_specs = []

    if has_dual_pipe:
        pipe_specs = [
            (int(img_height * 0.18), 130),
            (int(img_height * 0.52), 140)
        ]
    else:
        pipe_specs = [
            (int(img_height * 0.35), 170)
        ]

    for p_idx, (channel_y, tube_height) in enumerate(pipe_specs):
        draw_pvc_channel(img, channel_y, tube_height)

        # 1. Pipe Bounding Box (Class 0: pipe)
        pipe_cy = channel_y + (tube_height // 2)
        pipe_x_norm = 0.5
        pipe_y_norm = pipe_cy / float(img_height)
        pipe_w_norm = 0.99
        pipe_h_norm = min(1.0, (tube_height + 15) / float(img_height))
        boxes.append((0, pipe_x_norm, pipe_y_norm, pipe_w_norm, pipe_h_norm))

        # 4 to 8 holes along this pipe
        num_holes = random.randint(5, 8)
        margin = 120
        spacing = (img_width - 2 * margin) // (num_holes - 1)

        for i in range(num_holes):
            cx = margin + i * spacing + random.randint(-12, 12)
            cy = pipe_cy + random.randint(-6, 6)

            if is_empty_scene or random.random() < 0.40:
                # Class 1: empty_hole
                pot_r = random.randint(34, 42)
                draw_net_pot(img, cx, cy, pot_r)
                w_box = pot_r * 2 + 10
                h_box = pot_r * 2 + 10
                class_id = 1
            else:
                # Plants: healthy (2), chlorosis (3), necrosis (4)
                rand_type = random.random()
                if rand_type < 0.60:
                    cond = "healthy"
                    class_id = 2
                elif rand_type < 0.82:
                    cond = "chlorosis"
                    class_id = 3
                else:
                    cond = "necrosis"
                    class_id = 4

                plant_r = random.randint(50, 72)
                draw_plant_foliage(img, cx, cy, plant_r, cond)
                w_box = plant_r * 2 + 18
                h_box = plant_r * 2 + 18

            # Normalized YOLO coordinates (class_id, x_center, y_center, width, height)
            x_norm = cx / float(img_width)
            y_norm = cy / float(img_height)
            w_norm = min(1.0, w_box / float(img_width))
            h_norm = min(1.0, h_box / float(img_height))
            boxes.append((class_id, x_norm, y_norm, w_norm, h_norm))

    # Add slight camera sensor noise & blur
    noise = np.random.normal(0, random.uniform(2, 5), img.shape).astype(np.int16)
    img = np.clip(img.astype(np.int16) + noise, 0, 255).astype(np.uint8)

    return img, boxes


def main():
    print("=" * 65)
    print("  NITK HYDROPONICS YOLOv8 5-CLASS DATASET GENERATOR")
    print("  Classes: 0:pipe, 1:empty_hole, 2:healthy_plant, 3:chlorosis_leaf, 4:necrosis_leaf")
    print("=" * 65)

    total_train = 300
    total_val = 60

    print(f"Generating {total_train} training samples and {total_val} validation samples...")

    # Generate Train set
    for i in range(total_train):
        # 35% entirely empty rig scenes to strongly master empty hole & pipe detection
        is_empty = (i % 3 == 0)
        img, boxes = generate_sample(is_empty_scene=is_empty)

        img_name = f"hydro_train_{i+1:04d}.jpg"
        lbl_name = f"hydro_train_{i+1:04d}.txt"

        cv2.imwrite(os.path.join(TRAIN_IMG_DIR, img_name), img)
        with open(os.path.join(TRAIN_LBL_DIR, lbl_name), "w") as f:
            for b in boxes:
                f.write(f"{b[0]} {b[1]:.6f} {b[2]:.6f} {b[3]:.6f} {b[4]:.6f}\n")

    # Generate Validation set
    for i in range(total_val):
        is_empty = (i % 3 == 0)
        img, boxes = generate_sample(is_empty_scene=is_empty)

        img_name = f"hydro_val_{i+1:04d}.jpg"
        lbl_name = f"hydro_val_{i+1:04d}.txt"

        cv2.imwrite(os.path.join(VAL_IMG_DIR, img_name), img)
        with open(os.path.join(VAL_LBL_DIR, lbl_name), "w") as f:
            for b in boxes:
                f.write(f"{b[0]} {b[1]:.6f} {b[2]:.6f} {b[3]:.6f} {b[4]:.6f}\n")

    print("Generation complete!")
    print(f"  Training images:   {len(os.listdir(TRAIN_IMG_DIR))}")
    print(f"  Validation images: {len(os.listdir(VAL_IMG_DIR))}")
    print("=" * 65)


if __name__ == "__main__":
    main()
