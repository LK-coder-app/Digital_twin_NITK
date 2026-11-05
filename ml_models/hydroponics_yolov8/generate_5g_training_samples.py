#!/usr/bin/env python3
"""
SPARSH 5G Camera Multi-Crop Data Generator & Adaptation
========================================================
Combines live captured frames from the SPARSH 5G camera with multi-crop foliar
pathologies and anatomy for domain-adapted YOLOv8 fine-tuning.
"""

import os
import glob
import random
import cv2
import numpy as np
from generate_multicrop_dataset import generate_multicrop_sample, CLASS_MAP

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SPARSH_DIR = os.path.join(BASE_DIR, "dataset_sparsh_5g", "images")
TRAIN_IMG_DIR = os.path.join(BASE_DIR, "dataset_multicrop", "images", "train")
TRAIN_LBL_DIR = os.path.join(BASE_DIR, "dataset_multicrop", "labels", "train")
VAL_IMG_DIR = os.path.join(BASE_DIR, "dataset_multicrop", "images", "val")
VAL_LBL_DIR = os.path.join(BASE_DIR, "dataset_multicrop", "labels", "val")

CROPS = ["coriander", "lettuce", "basil", "spinach", "tomato"]
CONDITIONS = ["healthy", "chlorosis", "necrosis"]

def generate_5g_samples(count=60, is_val=False):
    target_img_dir = VAL_IMG_DIR if is_val else TRAIN_IMG_DIR
    target_lbl_dir = VAL_LBL_DIR if is_val else TRAIN_LBL_DIR
    prefix = "sparsh5g_val" if is_val else "sparsh5g_train"

    sparsh_files = glob.glob(os.path.join(SPARSH_DIR, "*.jpg"))
    if not sparsh_files:
        print("[WARN] No SPARSH 5G frames found, using synthetic background.")
        sparsh_files = [None]

    print(f"[INFO] Generating {count} 5G Camera domain samples ({'validation' if is_val else 'training'})...")

    for i in range(count):
        crop = CROPS[i % len(CROPS)]
        cond = CONDITIONS[(i // len(CROPS)) % len(CONDITIONS)]

        # Generate multi-crop sample
        sample_img, bboxes = generate_multicrop_sample(crop_choice=crop, cond_choice=cond)

        # Blend with real SPARSH 5G frame background if available
        bg_file = random.choice(sparsh_files)
        if bg_file and os.path.exists(bg_file):
            bg = cv2.imread(bg_file)
            bg = cv2.resize(bg, (sample_img.shape[1], sample_img.shape[0]))
            # Realistic alpha blend: keep 65% crop foreground, 35% real 5G sensor noise/lighting
            alpha = random.uniform(0.70, 0.85)
            blended = cv2.addWeighted(sample_img, alpha, bg, 1 - alpha, 0)
        else:
            blended = sample_img

        # Subtle noise and sensor augmentation matching 5G RTSP stream
        if random.random() > 0.5:
            noise = np.random.normal(0, 4, blended.shape).astype(np.uint8)
            blended = cv2.add(blended, noise)

        filename = f"{prefix}_{i:03d}"
        img_out = os.path.join(target_img_dir, f"{filename}.jpg")
        lbl_out = os.path.join(target_lbl_dir, f"{filename}.txt")

        cv2.imwrite(img_out, blended)

        with open(lbl_out, "w") as f:
            for cls_id, cx, cy, w, h in bboxes:
                f.write(f"{cls_id} {cx:.6f} {cy:.6f} {w:.6f} {h:.6f}\n")

    print(f"[SUCCESS] Generated {count} samples in {target_img_dir}")

if __name__ == "__main__":
    generate_5g_samples(count=50, is_val=False)
    generate_5g_samples(count=15, is_val=True)
