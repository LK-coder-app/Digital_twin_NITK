#!/usr/bin/env python3
"""
Dedicated YOLOv8 Dataset Generator for Hydroponic Hole & Pipe Detection
======================================================================
Trains YOLOv8 specifically for high-accuracy circular net pot hole detection
and NFT pipe localization on real Raspberry Pi 5 camera closeup frames.
"""

import os
import glob
import random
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
CLASS_EMPTY_POT = 1  # Hole aperture

def extract_ground_truth_holes(img):
    """
    High-precision extraction for dark, elliptical/oval net pot holes on PVC pipes.
    Enforces user constraints:
      1. Strictly dark / black interior (< 85 gray level).
      2. Elliptical / oval shape geometry (aspect ratio 1.15 to 2.85).
      3. Precise bounding boxes aligned to the oval apertures.
    """
    h, w = img.shape[:2]
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    candidate_ovals = []

    for tv in [50, 65, 80, 95]:
        _, binary = cv2.threshold(gray, tv, 255, cv2.THRESH_BINARY_INV)
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        clean = cv2.morphologyEx(binary, cv2.MORPH_OPEN, kernel)
        contours, _ = cv2.findContours(clean, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        
        for cnt in contours:
            area = cv2.contourArea(cnt)
            if 350 < area < 16000 and len(cnt) >= 5:
                ellipse = cv2.fitEllipse(cnt)
                (cx, cy), (d1, d2), angle = ellipse
                major, minor = max(d1, d2), min(d1, d2)
                aspect = major / max(1.0, minor)
                
                # Oval shape criteria (elliptical, aspect ratio 1.15 to 2.85)
                if 1.15 <= aspect <= 2.85 and 28 <= major <= 150 and 15 <= minor <= 80:
                    mask = np.zeros_like(gray)
                    cv2.ellipse(mask, ((cx, cy), (d1 * 0.7, d2 * 0.7), angle), 255, -1)
                    mean_dark = cv2.mean(gray, mask=mask)[0]
                    
                    # Strictly dark / black interior (< 85)
                    if mean_dark < 85:
                        rad_x = int(major / 2.0)
                        rad_y = int(minor / 2.0)
                        candidate_ovals.append({
                            "ellipse": ellipse,
                            "box": [max(0, int(cx - rad_x)), max(0, int(cy - rad_y)),
                                    min(w, int(cx + rad_x)), min(h, int(cy + rad_y))],
                            "cx": int(cx),
                            "cy": int(cy),
                            "major": major,
                            "minor": minor,
                            "aspect": aspect,
                            "angle": angle,
                            "darkness": mean_dark,
                            "area": area
                        })

    # Spatial deduplication within 38px
    deduped = []
    for cand in sorted(candidate_ovals, key=lambda c: (c["darkness"], -c["area"])):
        cx, cy = cand["cx"], cand["cy"]
        if cx < 25 or cx > w - 25 or cy < 25 or cy > h - 25:
            continue
        if not any((cx - d["cx"])**2 + (cy - d["cy"])**2 < 38**2 for d in deduped):
            deduped.append(cand)

    deduped.sort(key=lambda x: (x["cy"] // 120, x["cx"]))
    return deduped

def generate_samples():
    raw_files = sorted(glob.glob(os.path.join(RAW_DIR, "*.jpg")))
    if not raw_files:
        raise FileNotFoundError(f"No raw frames in {RAW_DIR}")

    print(f"[INFO] Loaded {len(raw_files)} raw Raspberry Pi closeup frames.")

    # Base ground-truth holes per frame
    frame_holes = []
    for fpath in raw_files:
        img = cv2.imread(fpath)
        holes = extract_ground_truth_holes(img)
        frame_holes.append((img, holes))
        print(f"  Frame {os.path.basename(fpath)}: {len(holes)} ground-truth holes detected.")

    num_train = 120
    num_val = 30

    for idx in range(num_train + num_val):
        is_val = idx >= num_train
        base_img, holes = random.choice(frame_holes)
        img = base_img.copy()
        h, w = img.shape[:2]

        # Augmentation 1: Photometric jitter (brightness & contrast)
        alpha = random.uniform(0.75, 1.25)
        beta = random.randint(-25, 25)
        img = cv2.convertScaleAbs(img, alpha=alpha, beta=beta)

        # Augmentation 2: Color temperature / white balance shift
        b, g, r = cv2.split(img.astype(np.float32))
        b *= random.uniform(0.9, 1.1)
        r *= random.uniform(0.9, 1.1)
        img = cv2.merge([
            np.clip(b, 0, 255).astype(np.uint8),
            g.astype(np.uint8),
            np.clip(r, 0, 255).astype(np.uint8)
        ])

        # Augmentation 3: Optional slight Gaussian blur or sensor noise
        if random.random() < 0.4:
            img = cv2.GaussianBlur(img, (3, 3), 0)

        # Compute YOLO normalized bounding boxes (ONLY Holes, NO Pipes)
        labels = []

        # Holes (empty_pot) - Pure hole aperture detection
        for hole in holes:
            x1, y1, x2, y2 = hole["box"]
            # Small random jitter to bounding box (±2px)
            x1 = max(0, x1 + random.randint(-2, 2))
            y1 = max(0, y1 + random.randint(-2, 2))
            x2 = min(w, x2 + random.randint(-2, 2))
            y2 = min(h, y2 + random.randint(-2, 2))

            bw = x2 - x1
            bh = y2 - y1
            cx = x1 + bw / 2.0
            cy = y1 + bh / 2.0

            # Normalize to [0, 1]
            ncx = cx / float(w)
            ncy = cy / float(h)
            nbw = bw / float(w)
            nbh = bh / float(h)

            labels.append(f"{CLASS_EMPTY_POT} {ncx:.5f} {ncy:.5f} {nbw:.5f} {nbh:.5f}\n")

        # Save files
        split = "val" if is_val else "train"
        img_dir = OUT_IMG_VAL if is_val else OUT_IMG_TRAIN
        lbl_dir = OUT_LBL_VAL if is_val else OUT_LBL_TRAIN

        filename = f"rpi_holes_{split}_{idx:04d}"
        img_out = os.path.join(img_dir, f"{filename}.jpg")
        lbl_out = os.path.join(lbl_dir, f"{filename}.txt")

        cv2.imwrite(img_out, img)
        with open(lbl_out, "w") as f:
            f.writelines(labels)

    print(f"[SUCCESS] Generated {num_train} training and {num_val} validation samples with dedicated hole labels.")

if __name__ == "__main__":
    generate_samples()
