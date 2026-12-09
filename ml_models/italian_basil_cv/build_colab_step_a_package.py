"""
Step A Package Builder: Real Italian Basil Dataset + Colab Training Zip
======================================================================
Combines ONLY real images (NO synthetic disease spots/marks):
1. jofuepa/basil-dataset (GitHub): real basil plants + ground-truth segmentation masks
2. preview_curated/1_hydroponic_sapling_to_mature (12 real hydroponic/potted basil)
3. captured_dataset/ (9 real 10-min Rasp Camera 1 basil saplings frames)
4. preview_curated/2_real_yellow_leaf_mildew (12 real Peronospora belbahrii disease frames)

Outputs:
- E:\Digital_Twin\Digital_twin_dev\colab_basil_dataset.zip
- Copies colab_basil_dataset.zip & Train_Italian_Basil_CV_Colab.ipynb to Downloads
"""

import os
import json
import shutil
import zipfile
import urllib.request
import concurrent.futures
from pathlib import Path
import cv2
import numpy as np

BASE_DIR = Path(__file__).resolve().parent
PKG_DIR = BASE_DIR / "colab_package"
ZIP_OUT = Path(r"E:\Digital_Twin\Digital_twin_dev\colab_basil_dataset.zip")
DOWNLOADS = Path(r"C:\Users\marve\Downloads")


def reset_pkg():
    if PKG_DIR.exists():
        shutil.rmtree(PKG_DIR)
    for sub in [
        "basil_detect/images/train", "basil_detect/images/val",
        "basil_detect/labels/train", "basil_detect/labels/val",
        "basil_seg/images/train", "basil_seg/images/val",
        "basil_seg/labels/train", "basil_seg/labels/val",
        "basil_disease/train/healthy", "basil_disease/val/healthy",
        "basil_disease/train/yellow_leaf", "basil_disease/val/yellow_leaf",
        "basil_disease/train/black_spots", "basil_disease/val/black_spots",
        "basil_disease/train/dying", "basil_disease/val/dying",
    ]:
        (PKG_DIR / sub).mkdir(parents=True, exist_ok=True)


def fetch_jofuepa_samples(max_per_stage: int = 20):
    req = urllib.request.Request(
        "https://api.github.com/repos/jofuepa/basil-dataset/git/trees/main?recursive=1",
        headers={"User-Agent": "BioCircaStepA/1.0"}
    )
    tree = json.loads(urllib.request.urlopen(req, timeout=20).read().decode()).get("tree", [])
    paths = [x["path"] for x in tree]

    # Pick original patches across W4_I .. W4_IV and matching masks
    orig_files = [p for p in paths if p.startswith("dataset/patch_images/original_patches/") and p.lower().endswith((".png", ".jpg"))]
    mask_files = {p for p in paths if p.startswith("dataset/patch_images/masks/") and p.lower().endswith(".png")}

    # Group by week folder (W4_I_ORIGINAL, W4_II_ORIGINAL, W4_III_ORIGINAL, W4_IV_ORIGINAL)
    selected = []
    by_week = {}
    for p in orig_files:
        wk = p.split("/")[3]
        by_week.setdefault(wk, []).append(p)

    for wk, flist in sorted(by_week.items()):
        for p in flist[:max_per_stage]:
            # Map patch path to mask path if present
            # e.g. original_patches/W4_I_ORIGINAL/plant_1/1_IMG_xxx.png -> masks/W4_I_MASKS/plant_1/1_IMG_xxx.mask.0.png
            parts = p.split("/")
            mask_wk = wk.replace("_ORIGINAL", "_MASKS")
            stem = Path(parts[-1]).stem
            m_cand = f"dataset/patch_images/masks/{mask_wk}/{parts[4]}/{stem}.mask.0.png"
            selected.append((p, m_cand if m_cand in mask_files else None))

    def download_one(item):
        img_rel, mask_rel = item
        raw_base = "https://raw.githubusercontent.com/jofuepa/basil-dataset/main/"
        try:
            img_bytes = urllib.request.urlopen(raw_base + img_rel, timeout=12).read()
            img = cv2.imdecode(np.frombuffer(img_bytes, np.uint8), cv2.IMREAD_COLOR)
            if img is None:
                return None
            mask = None
            if mask_rel:
                m_bytes = urllib.request.urlopen(raw_base + mask_rel, timeout=12).read()
                mask = cv2.imdecode(np.frombuffer(m_bytes, np.uint8), cv2.IMREAD_GRAYSCALE)
            return (Path(img_rel).stem, img, mask)
        except Exception:
            return None

    print(f"[STEP-A] Downloading {len(selected)} real basil plant + mask pairs from jofuepa/basil-dataset...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
        results = [r for r in ex.map(download_one, selected) if r is not None]
    print(f"[STEP-A] Downloaded {len(results)} real basil samples with ground-truth masks.")
    return results


def write_yolo_from_mask_or_hsv(img: np.ndarray, mask: np.ndarray | None, det_lbl: Path, seg_lbl: Path):
    h, w = img.shape[:2]
    if mask is None:
        hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
        mask = cv2.inRange(hsv, np.array([25, 30, 30]), np.array([95, 255, 255]))
    else:
        if mask.shape[:2] != (h, w):
            mask = cv2.resize(mask, (w, h), interpolation=cv2.INTER_NEAREST)
        _, mask = cv2.threshold(mask, 20, 255, cv2.THRESH_BINARY)

    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    valid = [c for c in contours if cv2.contourArea(c) > (h * w * 0.005)]
    if not valid:
        return False

    all_pts = np.vstack(valid)
    px, py, pw, ph = cv2.boundingRect(all_pts)
    det_lines = [f"0 {(px+pw/2)/w:.6f} {(py+ph/2)/h:.6f} {pw/w:.6f} {ph/h:.6f}\n"]
    seg_lines = []

    for c in valid[:12]:
        lx, ly, lw, lh = cv2.boundingRect(c)
        det_lines.append(f"1 {(lx+lw/2)/w:.6f} {(ly+lh/2)/h:.6f} {lw/w:.6f} {lh/h:.6f}\n")
        eps = 0.012 * cv2.arcLength(c, True)
        approx = cv2.approxPolyDP(c, eps, True).reshape(-1, 2)
        if len(approx) >= 3:
            pts = " ".join(f"{pt[0]/w:.5f} {pt[1]/h:.5f}" for pt in approx)
            seg_lines.append(f"1 {pts}\n")

    det_lbl.write_text("".join(det_lines), encoding="utf-8")
    if seg_lines:
        seg_lbl.write_text("".join(seg_lines), encoding="utf-8")
    return True


def main():
    reset_pkg()
    samples = fetch_jofuepa_samples(max_per_stage=20)

    count_det = 0
    count_healthy = 0

    # 1. Add jofuepa real greenhouse basil + masks
    for idx, (stem, img, mask) in enumerate(samples):
        split = "val" if idx % 5 == 0 else "train"
        fname = f"gh_{idx:03d}_{stem}.jpg"
        cv2.imwrite(str(PKG_DIR / f"basil_detect/images/{split}/{fname}"), img)
        cv2.imwrite(str(PKG_DIR / f"basil_seg/images/{split}/{fname}"), img)
        ok = write_yolo_from_mask_or_hsv(
            img, mask,
            PKG_DIR / f"basil_detect/labels/{split}/{Path(fname).stem}.txt",
            PKG_DIR / f"basil_seg/labels/{split}/{Path(fname).stem}.txt",
        )
        if ok:
            count_det += 1
        cv2.imwrite(str(PKG_DIR / f"basil_disease/{split}/healthy/{fname}"), cv2.resize(img, (224, 224)))
        count_healthy += 1

    # 2. Add curated real hydroponic/potted sapling-to-mature basil
    hydro_dir = BASE_DIR / "preview_curated/1_hydroponic_sapling_to_mature"
    if hydro_dir.exists():
        for i, f in enumerate(sorted(hydro_dir.glob("*.jpg"))):
            img = cv2.imread(str(f))
            if img is None:
                continue
            split = "val" if i % 5 == 0 else "train"
            fname = f"hydro_{f.name}"
            cv2.imwrite(str(PKG_DIR / f"basil_detect/images/{split}/{fname}"), img)
            cv2.imwrite(str(PKG_DIR / f"basil_seg/images/{split}/{fname}"), img)
            write_yolo_from_mask_or_hsv(
                img, None,
                PKG_DIR / f"basil_detect/labels/{split}/{Path(fname).stem}.txt",
                PKG_DIR / f"basil_seg/labels/{split}/{Path(fname).stem}.txt",
            )
            cv2.imwrite(str(PKG_DIR / f"basil_disease/{split}/healthy/{fname}"), cv2.resize(img, (224, 224)))
            count_det += 1
            count_healthy += 1

    # 3. Add live 10-min Rasp Camera 1 captured basil saplings
    cap_dir = BASE_DIR / "captured_dataset"
    if cap_dir.exists():
        for i, f in enumerate(sorted(cap_dir.glob("*.jpg"))):
            img = cv2.imread(str(f))
            if img is None:
                continue
            split = "val" if i % 4 == 0 else "train"
            fname = f"live_{f.name}"
            cv2.imwrite(str(PKG_DIR / f"basil_detect/images/{split}/{fname}"), img)
            cv2.imwrite(str(PKG_DIR / f"basil_seg/images/{split}/{fname}"), img)
            write_yolo_from_mask_or_hsv(
                img, None,
                PKG_DIR / f"basil_detect/labels/{split}/{Path(fname).stem}.txt",
                PKG_DIR / f"basil_seg/labels/{split}/{Path(fname).stem}.txt",
            )
            cv2.imwrite(str(PKG_DIR / f"basil_disease/{split}/healthy/{fname}"), cv2.resize(img, (224, 224)))
            count_det += 1
            count_healthy += 1

    # 4. Add real Peronospora belbahrii (downy mildew / yellow leaf)
    mildew_dir = BASE_DIR / "preview_curated/2_real_yellow_leaf_mildew"
    count_yellow = 0
    if mildew_dir.exists():
        for i, f in enumerate(sorted(mildew_dir.glob("*.jpg"))):
            img = cv2.imread(str(f))
            if img is None:
                continue
            split = "val" if i % 4 == 0 else "train"
            cv2.imwrite(str(PKG_DIR / f"basil_disease/{split}/yellow_leaf/mildew_{f.name}"), cv2.resize(img, (224, 224)))
            count_yellow += 1

    # Zip package
    if ZIP_OUT.exists():
        ZIP_OUT.unlink()
    with zipfile.ZipFile(ZIP_OUT, "w", zipfile.ZIP_DEFLATED) as zf:
        for root, _, files in os.walk(PKG_DIR):
            for file in files:
                fp = Path(root) / file
                zf.write(fp, fp.relative_to(PKG_DIR))

    # Copy to Downloads for user
    if DOWNLOADS.exists():
        shutil.copy(ZIP_OUT, DOWNLOADS / ZIP_OUT.name)
        nb = BASE_DIR / "Train_Italian_Basil_CV_Colab.ipynb"
        if nb.exists():
            shutil.copy(nb, DOWNLOADS / nb.name)

    print(json.dumps({
        "zip_path": str(ZIP_OUT),
        "zip_size_mb": round(ZIP_OUT.stat().st_size / (1024 * 1024), 2),
        "yolo_det_seg_samples": count_det,
        "disease_healthy": count_healthy,
        "disease_real_yellow_mildew": count_yellow,
        "disease_real_black_spots_note": "Add Roboflow basil-disease-detection-gs black_spots images if needed",
        "disease_real_dying_note": "Add Roboflow basil-disease-detection-gs fusarium_wilt images if needed",
    }, indent=2))


if __name__ == "__main__":
    main()
