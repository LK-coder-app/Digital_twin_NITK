#!/usr/bin/env python3
"""
Generate Focused Hydroponic Slot & Plant Detection Dataset
===========================================================
Classes:
  0: empty_slot (Net pot holes / slot apertures without plants)
  1: plant (Foliar vegetative canopy / plant installed in slot)
  2: pipe (NFT PVC channel)
"""

import os
import glob
import shutil
import random

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SRC_IMG_TRAIN = os.path.join(BASE_DIR, "dataset_multicrop", "images", "train")
SRC_LBL_TRAIN = os.path.join(BASE_DIR, "dataset_multicrop", "labels", "train")
SRC_IMG_VAL = os.path.join(BASE_DIR, "dataset_multicrop", "images", "val")
SRC_LBL_VAL = os.path.join(BASE_DIR, "dataset_multicrop", "labels", "val")

DEST_DIR = os.path.join(BASE_DIR, "dataset_slot_plant")
OUT_IMG_TRAIN = os.path.join(DEST_DIR, "images", "train")
OUT_LBL_TRAIN = os.path.join(DEST_DIR, "labels", "train")
OUT_IMG_VAL = os.path.join(DEST_DIR, "images", "val")
OUT_LBL_VAL = os.path.join(DEST_DIR, "labels", "val")

for p in [OUT_IMG_TRAIN, OUT_LBL_TRAIN, OUT_IMG_VAL, OUT_LBL_VAL]:
    os.makedirs(p, exist_ok=True)

# Remap classes:
# In dataset_multicrop:
# 0 -> pipe -> 2
# 1 -> empty_pot -> 0 (empty_slot)
# 2..18 -> plants -> 1 (plant)
def remap_class(old_cls):
    if old_cls == 1:
        return 0  # empty_slot
    elif old_cls == 0:
        return 2  # pipe
    elif 2 <= old_cls <= 21:
        return 1  # plant
    return None

def process_split(src_img_dir, src_lbl_dir, out_img_dir, out_lbl_dir, max_samples=None):
    img_files = sorted(glob.glob(os.path.join(src_img_dir, "*.jpg")))
    if max_samples and len(img_files) > max_samples:
        random.seed(42)
        img_files = random.sample(img_files, max_samples)

    count = 0
    slot_count = 0
    plant_count = 0

    for img_path in img_files:
        base_name = os.path.splitext(os.path.basename(img_path))[0]
        lbl_path = os.path.join(src_lbl_dir, base_name + ".txt")

        if not os.path.exists(lbl_path):
            continue

        new_lines = []
        with open(lbl_path, "r") as f:
            for line in f:
                parts = line.strip().split()
                if len(parts) >= 5:
                    old_cls = int(parts[0])
                    new_cls = remap_class(old_cls)
                    if new_cls is not None:
                        new_lines.append(f"{new_cls} " + " ".join(parts[1:5]))
                        if new_cls == 0:
                            slot_count += 1
                        elif new_cls == 1:
                            plant_count += 1

        if new_lines:
            dest_img = os.path.join(out_img_dir, os.path.basename(img_path))
            dest_lbl = os.path.join(out_lbl_dir, base_name + ".txt")
            shutil.copyfile(img_path, dest_img)
            with open(dest_lbl, "w") as f:
                f.write("\n".join(new_lines) + "\n")
            count += 1

    return count, slot_count, plant_count

print("[*] Processing train set...")
tr_count, tr_slots, tr_plants = process_split(SRC_IMG_TRAIN, SRC_LBL_TRAIN, OUT_IMG_TRAIN, OUT_LBL_TRAIN, max_samples=350)
print(f"  Train: {tr_count} images | {tr_slots} empty slots | {tr_plants} plants")

print("[*] Processing val set...")
val_count, val_slots, val_plants = process_split(SRC_IMG_VAL, SRC_LBL_VAL, OUT_IMG_VAL, OUT_LBL_VAL, max_samples=70)
print(f"  Val: {val_count} images | {val_slots} empty slots | {val_plants} plants")

# Write data_slots.yaml
yaml_content = f"""# YOLOv8 Hydroponics Precision Slot & Plant Detection
path: {DEST_DIR.replace(os.sep, '/')}
train: images/train
val: images/val

names:
  0: empty_slot
  1: plant
  2: pipe
"""

yaml_path = os.path.join(BASE_DIR, "data_slots.yaml")
with open(yaml_path, "w") as f:
    f.write(yaml_content)

print(f"[+] Created {yaml_path}")

