#!/usr/bin/env python3
"""
Multi-Crop Hydroponics Dataset Generator
=========================================
Generates synthetic, domain-randomized training and validation images for:
  - 5 Hydroponic Crops: Lettuce, Spinach, Tomato, Coriander, Basil
  - Physiological Health States: Healthy, Chlorosis, Necrosis
  - Crop Pathologies: Powdery Mildew, Downy Mildew, Bacterial Leaf Spot, Blossom End Rot, Chilling Shock
  - Infrastructure: PVC NFT Pipes, Empty Net Pots, Algae Bloom in substrate
"""

import os
import random
import math
import numpy as np
import cv2

OUTPUT_DIR = os.path.dirname(os.path.abspath(__file__))
DATASET_DIR = os.path.join(OUTPUT_DIR, "dataset_multicrop")

TRAIN_IMG_DIR = os.path.join(DATASET_DIR, "images", "train")
VAL_IMG_DIR = os.path.join(DATASET_DIR, "images", "val")
TRAIN_LBL_DIR = os.path.join(DATASET_DIR, "labels", "train")
VAL_LBL_DIR = os.path.join(DATASET_DIR, "labels", "val")

for d in [TRAIN_IMG_DIR, VAL_IMG_DIR, TRAIN_LBL_DIR, VAL_LBL_DIR]:
    os.makedirs(d, exist_ok=True)

# Class mappings
CLASS_MAP = {
    "pipe": 0,
    "empty_pot": 1,
    "algae_bloom": 2,
    "lettuce_healthy": 3,
    "lettuce_chlorosis": 4,
    "lettuce_tipburn_necrosis": 5,
    "spinach_healthy": 6,
    "spinach_chlorosis": 7,
    "spinach_necrosis": 8,
    "tomato_healthy": 9,
    "tomato_chlorosis": 10,
    "tomato_blossom_rot": 11,
    "tomato_fruit": 12,
    "coriander_healthy": 13,
    "coriander_chlorosis": 14,
    "coriander_necrosis": 15,
    "basil_healthy": 16,
    "basil_chlorosis": 17,
    "basil_chilling_necrosis": 18,
    "powdery_mildew": 19,
    "downy_mildew": 20,
    "bacterial_spot": 21,
}

def draw_pvc_channel(img, y_pos, tube_height=140):
    """Draws realistic food-grade white/gray PVC hydroponic NFT pipe."""
    w = img.shape[1]
    for dy in range(tube_height):
        ratio = dy / float(tube_height)
        val = int(225 + 25 * math.sin(ratio * math.pi))
        cv2.line(img, (0, y_pos + dy), (w, y_pos + dy), (val - 12, val, val), 1)
    cv2.line(img, (0, y_pos), (w, y_pos), (145, 155, 165), 2)
    cv2.line(img, (0, y_pos + tube_height), (w, y_pos + tube_height), (125, 135, 145), 3)

def draw_net_pot(img, cx, cy, radius=40, has_algae=False):
    """Draws an empty net pot with rockwool cube."""
    cv2.circle(img, (cx, cy), radius, (35, 40, 45), -1)
    cv2.circle(img, (cx, cy), radius, (15, 20, 25), 3)
    cv2.circle(img, (cx, cy), int(radius * 0.75), (55, 60, 65), -1)
    
    rw_half = int(radius * 0.45)
    if has_algae:
        rw_color = (25, 115, 30) # Green algae biofilm
    else:
        rw_color = (65, 75, 80) # Wet rockwool
    cv2.rectangle(img, (cx - rw_half, cy - rw_half), (cx + rw_half, cy + rw_half), rw_color, -1)
    cv2.rectangle(img, (cx - rw_half, cy - rw_half), (cx + rw_half, cy + rw_half), (40, 50, 55), 1)

def draw_lettuce(img, cx, cy, radius, condition):
    """Draws looseleaf lettuce rosette."""
    if condition == "healthy":
        leaf_bgr = (40, 185, 45)
        core_bgr = (90, 230, 95)
    elif condition == "chlorosis":
        leaf_bgr = (30, 215, 225)
        core_bgr = (45, 235, 245)
    else: # necrosis
        leaf_bgr = (25, 50, 110)
        core_bgr = (30, 110, 50)

    num_leaves = random.randint(8, 12)
    for i in range(num_leaves):
        angle = (2.0 * math.pi * i / num_leaves) + random.uniform(-0.15, 0.15)
        dist = radius * random.uniform(0.65, 1.05)
        lx = int(cx + dist * math.cos(angle))
        ly = int(cy + dist * math.sin(angle))
        axes = (int(radius * random.uniform(0.45, 0.65)), int(radius * random.uniform(0.3, 0.45)))
        rot_deg = int(math.degrees(angle))
        cv2.ellipse(img, (lx, ly), axes, rot_deg, 0, 360, leaf_bgr, -1)
        cv2.ellipse(img, (lx, ly), axes, rot_deg, 0, 360, (int(leaf_bgr[0]*0.7), int(leaf_bgr[1]*0.7), int(leaf_bgr[2]*0.7)), 1)
    cv2.circle(img, (cx, cy), int(radius * 0.4), core_bgr, -1)

def draw_spinach(img, cx, cy, radius, condition):
    """Draws savoyed crinkled broad spinach leaves."""
    if condition == "healthy":
        leaf_bgr = (30, 130, 25) # Dark forest green
        vein_bgr = (60, 175, 60)
    elif condition == "chlorosis":
        leaf_bgr = (40, 200, 210) # Pale yellow-green
        vein_bgr = (70, 220, 230)
    else: # necrosis
        leaf_bgr = (25, 65, 95) # Dark necrotic brown
        vein_bgr = (45, 95, 120)

    # Broad spoon-shaped leaves arranged in rosette
    for i in range(7):
        angle = (2.0 * math.pi * i / 7) + random.uniform(-0.2, 0.2)
        dist = radius * 0.75
        lx = int(cx + dist * math.cos(angle))
        ly = int(cy + dist * math.sin(angle))
        # Draw crinkled savoyed leaf blade
        axes = (int(radius * 0.55), int(radius * 0.38))
        rot_deg = int(math.degrees(angle))
        cv2.ellipse(img, (lx, ly), axes, rot_deg, 0, 360, leaf_bgr, -1)
        # Midrib and lateral veins
        cv2.line(img, (cx, cy), (lx, ly), vein_bgr, 2)

def draw_tomato(img, cx, cy, radius, condition):
    """Draws tomato plant with compound serrated leaflets and cherry tomato fruits."""
    if condition == "healthy":
        leaf_bgr = (35, 140, 30)
    elif condition == "chlorosis":
        leaf_bgr = (35, 210, 220)
    else:
        leaf_bgr = (20, 45, 100)

    # Branching petioles with compound leaflets
    for angle_deg in [-50, -20, 20, 50]:
        rad = math.radians(angle_deg - 90)
        ex = int(cx + radius * 0.9 * math.cos(rad))
        ey = int(cy + radius * 0.9 * math.sin(rad))
        cv2.line(img, (cx, cy), (ex, ey), (40, 110, 35), 3)
        # 3 leaflets per petiole
        for frac in [0.4, 0.7, 1.0]:
            px = int(cx + (ex - cx) * frac)
            py = int(cy + (ey - cy) * frac)
            cv2.ellipse(img, (px, py), (int(radius * 0.25), int(radius * 0.12)), angle_deg, 0, 360, leaf_bgr, -1)

    # Cherry tomato fruit cluster
    fruits = []
    if radius > 55 and condition != "chlorosis":
        # Draw 2-3 cherry tomatoes
        for dx, dy in [(int(radius*0.3), int(-radius*0.2)), (int(radius*0.45), int(-radius*0.05))]:
            fx = cx + dx
            fy = cy + dy
            fr = int(radius * 0.22)
            if condition == "necrosis":
                # Blossom End Rot on fruit (black sunken bottom lesion)
                cv2.circle(img, (fx, fy), fr, (30, 40, 220), -1)
                cv2.circle(img, (fx, fy + int(fr*0.5)), int(fr * 0.5), (20, 25, 30), -1)
            else:
                cv2.circle(img, (fx, fy), fr, (30, 40, 235), -1) # Ripe red cherry
                cv2.circle(img, (fx - 2, fy - 2), int(fr * 0.3), (120, 130, 255), -1) # Specular highlight
            # 5-pointed green calyx
            cv2.drawMarker(img, (fx, fy - fr), (35, 160, 40), cv2.MARKER_STAR, int(fr * 1.1), 2)
            fruits.append((fx, fy, fr))
    return fruits

def draw_coriander(img, cx, cy, radius, condition):
    """Draws coriander / cilantro with delicate dissected fan leaflets and white umbels."""
    if condition == "healthy":
        leaf_bgr = (45, 195, 55)
    elif condition == "chlorosis":
        leaf_bgr = (50, 225, 230)
    else:
        leaf_bgr = (30, 70, 110)

    # Many slender radiating stalks
    for angle_deg in range(0, 360, 45):
        rad = math.radians(angle_deg)
        dist = radius * random.uniform(0.7, 1.0)
        ex = int(cx + dist * math.cos(rad))
        ey = int(cy + dist * math.sin(rad))
        cv2.line(img, (cx, cy), (ex, ey), (60, 180, 70), 1)
        # Fan-shaped serrated cilantro tip
        cv2.circle(img, (ex, ey), int(radius * 0.18), leaf_bgr, -1)
        cv2.circle(img, (ex + 3, ey - 2), int(radius * 0.12), leaf_bgr, -1)
        cv2.circle(img, (ex - 3, ey - 2), int(radius * 0.12), leaf_bgr, -1)

    # Delicate white umbel florets for mature plants
    if radius > 58:
        for _ in range(3):
            ux = cx + random.randint(-int(radius*0.4), int(radius*0.4))
            uy = cy + random.randint(-int(radius*0.4), int(radius*0.4))
            cv2.circle(img, (ux, uy), 5, (245, 250, 255), -1)

def draw_basil(img, cx, cy, radius, condition):
    """Draws sweet basil with opposite decussate glossy cupped pairs and purple flower spire."""
    if condition == "healthy":
        leaf_bgr = (35, 160, 40)
    elif condition == "chlorosis":
        leaf_bgr = (40, 215, 225)
    else: # chilling necrosis (blackened leaf patches)
        leaf_bgr = (20, 30, 40)

    # 4 pairs of decussate leaves (rotated 90 degrees per tier)
    for rot in [0, 90, 45, 135]:
        rad = math.radians(rot)
        dx = int(radius * 0.65 * math.cos(rad))
        dy = int(radius * 0.65 * math.sin(rad))
        # Opposite leaf 1
        cv2.ellipse(img, (cx + dx, cy + dy), (int(radius * 0.38), int(radius * 0.22)), rot, 0, 360, leaf_bgr, -1)
        # Opposite leaf 2
        cv2.ellipse(img, (cx - dx, cy - dy), (int(radius * 0.38), int(radius * 0.22)), rot, 0, 360, leaf_bgr, -1)

    # Center square stem
    cv2.circle(img, (cx, cy), int(radius * 0.2), (30, 120, 35), -1)

    # Lavender flower spire for mature basil
    if radius > 56:
        cv2.circle(img, (cx, cy), 7, (220, 130, 210), -1)
        cv2.circle(img, (cx, cy - 6), 5, (240, 160, 230), -1)

def add_disease_symptom(img, cx, cy, radius, disease_type):
    """Renders localized disease spots on leaf canopy."""
    if disease_type == "powdery_mildew":
        # Powdery white fuzzy fungal patches
        for _ in range(random.randint(4, 7)):
            px = cx + random.randint(-int(radius*0.5), int(radius*0.5))
            py = cy + random.randint(-int(radius*0.5), int(radius*0.5))
            pr = random.randint(4, 8)
            cv2.circle(img, (px, py), pr, (230, 235, 240), -1)
    elif disease_type == "downy_mildew":
        # Angular yellow-brown chlorotic spots
        for _ in range(random.randint(3, 5)):
            px = cx + random.randint(-int(radius*0.5), int(radius*0.5))
            py = cy + random.randint(-int(radius*0.5), int(radius*0.5))
            cv2.rectangle(img, (px - 5, py - 5), (px + 5, py + 5), (30, 170, 210), -1)
    elif disease_type == "bacterial_spot":
        # Water-soaked dark necrotic spots with yellow halo
        for _ in range(random.randint(3, 6)):
            px = cx + random.randint(-int(radius*0.5), int(radius*0.5))
            py = cy + random.randint(-int(radius*0.5), int(radius*0.5))
            cv2.circle(img, (px, py), 6, (35, 210, 230), -1) # yellow halo
            cv2.circle(img, (px, py), 3, (15, 20, 25), -1)   # dark center

def generate_multicrop_sample(img_width=1280, img_height=720, is_empty_scene=False, crop_choice=None, cond_choice=None):
    """Synthesizes one training image containing crops and generates normalized YOLO bounding boxes."""
    # Background lab / hydroponic environment
    bg_val = random.randint(20, 36)
    img = np.full((img_height, img_width, 3), bg_val, dtype=np.uint8)

    # Lighting gradient
    grad = np.linspace(0.85, 1.15, img_width).reshape(1, -1, 1)
    img = np.clip(img * grad, 0, 255).astype(np.uint8)

    boxes = []

    # Hydroponic NFT Channel (Visual infrastructure, no pipe bounding box)
    channel_y = int(img_height * 0.38)
    tube_height = 160
    draw_pvc_channel(img, channel_y, tube_height)
    pipe_cy = channel_y + (tube_height // 2)

    # Net pot positions along the channel (5 to 8 holes)
    num_holes = random.randint(5, 7)
    margin = 130
    spacing = (img_width - 2 * margin) // (num_holes - 1)

    crops = ["lettuce", "spinach", "tomato", "coriander", "basil"]
    conditions = ["healthy", "chlorosis", "necrosis"]

    for i in range(num_holes):
        cx = margin + i * spacing + random.randint(-10, 10)
        cy = pipe_cy + random.randint(-6, 6)

        if is_empty_scene or (crop_choice is None and random.random() < 0.25):
            # Empty net pot or algae bloom
            has_algae = random.random() < 0.30
            pot_r = random.randint(34, 42)
            draw_net_pot(img, cx, cy, pot_r, has_algae=has_algae)
            w_norm = (pot_r * 2 + 10) / float(img_width)
            h_norm = (pot_r * 2 + 10) / float(img_height)
            if has_algae:
                boxes.append((CLASS_MAP["algae_bloom"], cx / float(img_width), cy / float(img_height), w_norm, h_norm))
            else:
                boxes.append((CLASS_MAP["empty_pot"], cx / float(img_width), cy / float(img_height), w_norm, h_norm))
        else:
            # Draw net pot substrate under plant
            pot_r = random.randint(34, 40)
            draw_net_pot(img, cx, cy, pot_r)

            crop = crop_choice if crop_choice in crops else random.choice(crops)
            cond = cond_choice if cond_choice in conditions else random.choice(conditions)
            plant_r = random.randint(46, 75)

            # Draw species-specific foliage
            if crop == "lettuce":
                draw_lettuce(img, cx, cy, plant_r, cond)
                cls_name = f"lettuce_{cond}" if cond != "necrosis" else "lettuce_tipburn_necrosis"
            elif crop == "spinach":
                draw_spinach(img, cx, cy, plant_r, cond)
                cls_name = f"spinach_{cond}"
            elif crop == "tomato":
                fruits = draw_tomato(img, cx, cy, plant_r, cond)
                cls_name = f"tomato_{cond}" if cond != "necrosis" else "tomato_blossom_rot"
                for fx, fy, fr in fruits:
                    boxes.append((CLASS_MAP["tomato_fruit"], fx / float(img_width), fy / float(img_height), (fr * 2 + 6) / float(img_width), (fr * 2 + 6) / float(img_height)))
            elif crop == "coriander":
                draw_coriander(img, cx, cy, plant_r, cond)
                cls_name = f"coriander_{cond}"
            else: # basil
                draw_basil(img, cx, cy, plant_r, cond)
                cls_name = f"basil_{cond}" if cond != "necrosis" else "basil_chilling_necrosis"

            # Primary plant bounding box
            w_norm = min(1.0, (plant_r * 2 + 16) / float(img_width))
            h_norm = min(1.0, (plant_r * 2 + 16) / float(img_height))
            boxes.append((CLASS_MAP[cls_name], cx / float(img_width), cy / float(img_height), w_norm, h_norm))

            # Occasional localized disease symptoms
            if random.random() < 0.20:
                dis = random.choice(["powdery_mildew", "downy_mildew", "bacterial_spot"])
                add_disease_symptom(img, cx, cy, plant_r, dis)
                boxes.append((CLASS_MAP[dis], cx / float(img_width), cy / float(img_height), (plant_r * 0.8) / float(img_width), (plant_r * 0.8) / float(img_height)))

    # Camera sensor noise
    noise = np.random.normal(0, random.uniform(2, 4), img.shape).astype(np.int16)
    img = np.clip(img.astype(np.int16) + noise, 0, 255).astype(np.uint8)

    return img, boxes

def main():
    print("=" * 70)
    print("  NITK MULTI-CROP HYDROPONIC COMPUTER VISION DATASET GENERATOR")
    print(f"  Total Classes: {len(CLASS_MAP)}")
    print("  Target Species: Lettuce, Spinach, Tomato, Coriander, Basil")
    print("=" * 70)

    total_train = 400
    total_val = 80

    print(f"Generating {total_train} training samples and {total_val} validation samples...")

    for i in range(total_train):
        is_empty = (i % 5 == 0)
        img, boxes = generate_multicrop_sample(is_empty_scene=is_empty)
        img_name = f"multicrop_train_{i+1:04d}.jpg"
        lbl_name = f"multicrop_train_{i+1:04d}.txt"

        cv2.imwrite(os.path.join(TRAIN_IMG_DIR, img_name), img)
        with open(os.path.join(TRAIN_LBL_DIR, lbl_name), "w") as f:
            for b in boxes:
                f.write(f"{b[0]} {b[1]:.6f} {b[2]:.6f} {b[3]:.6f} {b[4]:.6f}\n")

    for i in range(total_val):
        is_empty = (i % 5 == 0)
        img, boxes = generate_multicrop_sample(is_empty_scene=is_empty)
        img_name = f"multicrop_val_{i+1:04d}.jpg"
        lbl_name = f"multicrop_val_{i+1:04d}.txt"

        cv2.imwrite(os.path.join(VAL_IMG_DIR, img_name), img)
        with open(os.path.join(VAL_LBL_DIR, lbl_name), "w") as f:
            for b in boxes:
                f.write(f"{b[0]} {b[1]:.6f} {b[2]:.6f} {b[3]:.6f} {b[4]:.6f}\n")

    print(f"Successfully generated {total_train} train images and {total_val} val images in:")
    print(f"  {DATASET_DIR}")
    print("=" * 70)

if __name__ == "__main__":
    main()
