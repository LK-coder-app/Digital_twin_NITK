#!/usr/bin/env python3
"""
Generate Training and Validation Samples from Real RPi Closeup Frames
for Accurate Hydroponic Pipe, Hole, and Slot Detection.
"""

import os
import random
import glob
import cv2
import numpy as np

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_DIR = os.path.join(BASE_DIR, "dataset_rpi_closeup", "raw")
OUT_IMG_TRAIN = os.path.join(BASE_DIR, "dataset_multicrop", "images", "train")
OUT_LBL_TRAIN = os.path.join(BASE_DIR, "dataset_multicrop", "labels", "train")
OUT_IMG_VAL = os.path.join(BASE_DIR, "dataset_multicrop", "images", "val")
OUT_LBL_VAL = os.path.join(BASE_DIR, "dataset_multicrop", "labels", "val")

os.makedirs(OUT_IMG_TRAIN, exist_ok=True)
os.makedirs(OUT_LBL_TRAIN, exist_ok=True)
os.makedirs(OUT_IMG_VAL, exist_ok=True)
os.makedirs(OUT_LBL_VAL, exist_ok=True)

CLASS_PIPE = 0
CLASS_EMPTY_POT = 1
CLASS_LETTUCE = 3
CLASS_SPINACH = 6
CLASS_CORIANDER = 13
CLASS_BASIL = 16

def extract_base_frames():
    raw_files = sorted(glob.glob(os.path.join(RAW_DIR, "*.jpg")))
    if not raw_files:
        raise FileNotFoundError(f"No raw files in {RAW_DIR}")
    frames = [cv2.imread(f) for f in raw_files]
    return frames

def detect_rpi_holes(img_bgr):
    """Pinpoint all net pot hole cavities (including middle pipe rows) in RPi closeup frame."""
    h, w = img_bgr.shape[:2]
    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
    cavity_candidates = []

    # Multi-threshold dark cavity aperture segmentation
    for tv in [60, 75, 90, 105]:
        ret, dark_thresh = cv2.threshold(gray, tv, 255, cv2.THRESH_BINARY_INV)
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        clean = cv2.morphologyEx(dark_thresh, cv2.MORPH_OPEN, kernel)
        contours, _ = cv2.findContours(clean, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for cnt in contours:
            area = cv2.contourArea(cnt)
            if 300 < area < 16000:
                x, y, bw, bh = cv2.boundingRect(cnt)
                aspect = float(bw) / max(1, bh)
                if 0.5 < aspect < 2.0:
                    (cx, cy), radius = cv2.minEnclosingCircle(cnt)
                    cx, cy, radius = int(cx), int(cy), int(radius)
                    if 18 <= radius <= 55:
                        cavity_candidates.append({
                            "center": (cx, cy),
                            "radius": radius,
                            "box": (max(0, cx - radius), max(0, cy - radius), min(w, cx + radius), min(h, cy + radius)),
                            "area": area
                        })

    # Circular Hough gradient
    blurred = cv2.GaussianBlur(gray, (7, 7), 1.5)
    circles = cv2.HoughCircles(
        blurred, cv2.HOUGH_GRADIENT, dp=1.1, minDist=45,
        param1=50, param2=25, minRadius=20, maxRadius=55
    )
    if circles is not None:
        for c in circles[0]:
            cx, cy, r = int(c[0]), int(c[1]), int(c[2])
            mask = np.zeros_like(gray)
            cv2.circle(mask, (cx, cy), max(5, r - 5), 255, -1)
            mean_interior = cv2.mean(gray, mask=mask)[0]
            if mean_interior < 135:
                cavity_candidates.append({
                    "center": (cx, cy),
                    "radius": r,
                    "box": (max(0, cx - r), max(0, cy - r), min(w, cx + r), min(h, cy + r)),
                    "area": np.pi * r * r
                })

    # Deduplicate candidates (centroid distance < 38px)
    deduped = []
    for cand in sorted(cavity_candidates, key=lambda x: -x["area"]):
        cx, cy = cand["center"]
        if cx < 20 or cx > w - 20 or cy < 20 or cy > h - 20:
            continue
        if not any((cx - d["center"][0])**2 + (cy - d["center"][1])**2 < 38**2 for d in deduped):
            deduped.append(cand)

    # Sort top to bottom, left to right
    deduped.sort(key=lambda x: (x["center"][1] // 130, x["center"][0]))
    return deduped

def draw_plant_in_hole(img, center, radius, crop_type):
    """Optionally synthesizes a lush crop emerging from a hole to teach plant detection in holes."""
    cx, cy = center
    num_leaves = random.randint(4, 7)
    leaf_r = int(radius * random.uniform(0.7, 1.2))

    for _ in range(num_leaves):
        angle = random.uniform(0, 360)
        lx = int(cx + (leaf_r * 0.4) * np.cos(np.radians(angle)))
        ly = int(cy + (leaf_r * 0.4) * np.sin(np.radians(angle)))
        axes = (int(leaf_r * random.uniform(0.6, 1.0)), int(leaf_r * random.uniform(0.35, 0.6)))
        
        # Color based on crop
        if crop_type == CLASS_CORIANDER:
            color = (random.randint(25, 45), random.randint(155, 205), random.randint(35, 65))
        elif crop_type == CLASS_BASIL:
            color = (random.randint(20, 35), random.randint(170, 220), random.randint(30, 50))
        elif crop_type == CLASS_SPINACH:
            color = (random.randint(15, 30), random.randint(140, 185), random.randint(20, 40))
        else:
            color = (random.randint(40, 75), random.randint(185, 235), random.randint(60, 100))

        cv2.ellipse(img, (lx, ly), axes, angle, 0, 360, color, -1, cv2.LINE_AA)
        cv2.ellipse(img, (lx, ly), axes, angle, 0, 360, (color[0]-10, color[1]-20, color[2]-10), 1, cv2.LINE_AA)

def augment_and_save(base_frame, base_holes, sample_idx, is_val=False):
    img = base_frame.copy()
    h, w = img.shape[:2]

    # 1. Photometric jitter (lighting / grow light variation)
    alpha = random.uniform(0.85, 1.25) # contrast
    beta = random.randint(-25, 25)     # brightness
    img = np.clip(alpha * img.astype(float) + beta, 0, 255).astype(np.uint8)

    # Color balance jitter (LED grow light purple or cool white)
    b, g, r = cv2.split(img.astype(float))
    b *= random.uniform(0.9, 1.15)
    r *= random.uniform(0.9, 1.15)
    g *= random.uniform(0.95, 1.10)
    img = np.clip(cv2.merge([b, g, r]), 0, 255).astype(np.uint8)

    labels = []

    # For each hole: balanced between empty holes (physical rig current state)
    # and planted crops/leaves (to teach plant & leaf detection in net pots)
    for idx, hole in enumerate(base_holes):
        cx, cy = hole["center"]
        radius = hole["radius"]

        # Jitter center slightly (±2px)
        jx = cx + random.randint(-2, 2)
        jy = cy + random.randint(-2, 2)
        jr = int(radius * random.uniform(0.95, 1.05))

        # 60% empty holes, 40% planted with various crops & leaf conditions
        is_planted = random.random() < 0.40

        if is_planted:
            crop_type = random.choice([
                CLASS_LETTUCE, 4, 5,   # healthy, chlorosis, tipburn
                CLASS_SPINACH, 7, 8,   # healthy, chlorosis, necrosis
                CLASS_CORIANDER, 14,   # healthy, chlorosis
                CLASS_BASIL, 17, 18    # healthy, chlorosis, chilling necrosis
            ])
            draw_plant_in_hole(img, (jx, jy), jr, crop_type)

            norm_cx = jx / float(w)
            norm_cy = jy / float(h)
            norm_bw = min(1.0, (jr * 2.2) / float(w))
            norm_bh = min(1.0, (jr * 2.2) / float(h))
            labels.append(f"{crop_type} {norm_cx:.5f} {norm_cy:.5f} {norm_bw:.5f} {norm_bh:.5f}")
        else:
            # Empty net pot hole (Class 1: empty_pot)
            norm_cx = jx / float(w)
            norm_cy = jy / float(h)
            norm_bw = min(1.0, (jr * 2.0) / float(w))
            norm_bh = min(1.0, (jr * 2.0) / float(h))
            labels.append(f"{CLASS_EMPTY_POT} {norm_cx:.5f} {norm_cy:.5f} {norm_bw:.5f} {norm_bh:.5f}")

    # Save image and label
    prefix = "val" if is_val else "train"
    out_img_dir = OUT_IMG_VAL if is_val else OUT_IMG_TRAIN
    out_lbl_dir = OUT_LBL_VAL if is_val else OUT_LBL_TRAIN

    img_path = os.path.join(out_img_dir, f"rpi_closeup_{prefix}_{sample_idx:04d}.jpg")
    lbl_path = os.path.join(out_lbl_dir, f"rpi_closeup_{prefix}_{sample_idx:04d}.txt")

    cv2.imwrite(img_path, img)
    with open(lbl_path, "w") as f:
        f.write("\n".join(labels) + "\n")

def main():
    frames = extract_base_frames()
    print(f"Loaded {len(frames)} base RPi closeup frames.")

    # Precompute holes per frame
    frame_holes = []
    for f in frames:
        h_list = detect_rpi_holes(f)
        frame_holes.append((f, h_list))

    total_holes = sum(len(h[1]) for h in frame_holes)
    print(f"Detected average {total_holes / len(frame_holes):.1f} holes per frame.")

    # Generate 140 training samples
    num_train = 140
    for i in range(num_train):
        base, holes = random.choice(frame_holes)
        augment_and_save(base, holes, i, is_val=False)
    print(f"Generated {num_train} closeup training samples.")

    # Generate 30 validation samples
    num_val = 30
    for i in range(num_val):
        base, holes = random.choice(frame_holes)
        augment_and_save(base, holes, i, is_val=True)
    print(f"Generated {num_val} closeup validation samples.")

if __name__ == "__main__":
    main()

if __name__ == "__main__":
    main()
