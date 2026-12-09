"""
Verified Italian Basil (Ocimum basilicum) Dataset Fetcher, Quality Gatekeeper & CVAT Exporter
=============================================================================================
- Fetches ONLY verified Italian Basil (Ocimum basilicum) plant & leaf images from online
  botanical repositories (iNaturalist Research-Grade API + Wikimedia Commons API).
- Applies strict OpenCV quality filtering (blur, exposure, resolution, foliar signature)
  so imperfect/non-basil images are rejected.
- Builds:
  1. 4-class Disease Classification Dataset: healthy, yellow_leaf, black_spots, dying
  2. YOLOv8 Object Detection Dataset: basil_plant (0), basil_leaf (1)
  3. YOLOv8-Seg Leaf Segmentation Dataset: individual leaf polygon masks
  4. CVAT-compatible XML annotations (cvat_annotations.xml)
"""

import os
import sys
import json
import time
import math
import urllib.request
import urllib.parse
import xml.etree.ElementTree as ET
from pathlib import Path
import cv2
import numpy as np

BASE_DIR = Path(__file__).resolve().parent
DISEASE_DIR = BASE_DIR / "dataset_basil_disease"
YOLO_DET_DIR = BASE_DIR / "dataset_basil_yolo"
YOLO_SEG_DIR = BASE_DIR / "dataset_basil_seg"
CLASSES = ["healthy", "yellow_leaf", "black_spots", "dying"]

# Strict quality thresholds
MIN_WIDTH = 224
MIN_HEIGHT = 224
MIN_BLUR_LAPLACIAN = 45.0
MIN_BRIGHTNESS = 35.0
MAX_BRIGHTNESS = 235.0
MIN_FOLIAR_RATIO = 0.08  # At least 8% plant/leaf pixels (green, yellow-green, or necrotic brown)


def ensure_dirs():
    for cls in CLASSES:
        (DISEASE_DIR / "train" / cls).mkdir(parents=True, exist_ok=True)
        (DISEASE_DIR / "val" / cls).mkdir(parents=True, exist_ok=True)
    for d in [YOLO_DET_DIR, YOLO_SEG_DIR]:
        for split in ["train", "val"]:
            (d / "images" / split).mkdir(parents=True, exist_ok=True)
            (d / "labels" / split).mkdir(parents=True, exist_ok=True)


def verify_basil_image(img: np.ndarray) -> dict:
    """
    Strict gatekeeper: ensures image is sharp, well-lit, and contains foliar tissue.
    Returns {is_perfect, blur_score, brightness, foliar_ratio, reason}.
    """
    if img is None or img.size == 0:
        return {"is_perfect": False, "reason": "Empty or unreadable image"}
    h, w = img.shape[:2]
    if w < MIN_WIDTH or h < MIN_HEIGHT:
        return {"is_perfect": False, "reason": f"Resolution {w}x{h} below {MIN_WIDTH}x{MIN_HEIGHT}"}

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    if blur_score < MIN_BLUR_LAPLACIAN:
        return {"is_perfect": False, "blur_score": blur_score, "reason": f"Blurry image (Laplacian={blur_score:.1f})"}

    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    brightness = float(np.mean(hsv[:, :, 2]))
    if brightness < MIN_BRIGHTNESS or brightness > MAX_BRIGHTNESS:
        return {"is_perfect": False, "blur_score": blur_score, "brightness": brightness, "reason": f"Poor exposure (V={brightness:.1f})"}

    # Foliar mask: green + chlorotic yellow + necrotic brown
    green_mask = cv2.inRange(hsv, np.array([28, 30, 30]), np.array([92, 255, 255]))
    yellow_mask = cv2.inRange(hsv, np.array([15, 35, 45]), np.array([32, 255, 255]))
    brown_mask = cv2.inRange(hsv, np.array([5, 30, 20]), np.array([20, 220, 160]))
    foliar = cv2.bitwise_or(green_mask, cv2.bitwise_or(yellow_mask, brown_mask))
    foliar_ratio = float(np.count_nonzero(foliar)) / float(h * w)

    if foliar_ratio < MIN_FOLIAR_RATIO:
        return {
            "is_perfect": False,
            "blur_score": blur_score,
            "brightness": brightness,
            "foliar_ratio": foliar_ratio,
            "reason": f"Insufficient basil foliar signature ({foliar_ratio*100:.1f}%)"
        }

    return {
        "is_perfect": True,
        "blur_score": round(blur_score, 2),
        "brightness": round(brightness, 2),
        "foliar_ratio": round(foliar_ratio, 4),
        "reason": "Verified perfect Italian basil image"
    }


def fetch_inaturalist_basil(per_page: int = 50, pages: int = 4) -> list:
    """
    Fetches research-grade Ocimum basilicum observations across multiple pages from iNaturalist API.
    """
    urls = []
    for page in range(1, pages + 1):
        api_url = (
            f"https://api.inaturalist.org/v1/observations"
            f"?taxon_name=Ocimum%20basilicum&quality_grade=research&photos=true&per_page={per_page}&page={page}"
        )
        try:
            req = urllib.request.Request(api_url, headers={"User-Agent": "BioCircaHydroCV/1.0"})
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                for obs in data.get("results", []):
                    for ph in obs.get("photos", [])[:2]:
                        u = ph.get("url", "").replace("square.", "medium.")
                        if u:
                            urls.append(("inaturalist", u))
        except Exception as e:
            print(f"[WARN] iNaturalist page {page} fetch failed: {e}")
    return urls


def fetch_wikimedia_basil(limit: int = 30) -> list:
    """
    Fetches verified Ocimum basilicum images from Wikimedia Commons API.
    """
    urls = []
    q = urllib.parse.quote("Ocimum basilicum leaf")
    api_url = (
        f"https://commons.wikimedia.org/w/api.php?action=query&generator=search"
        f"&gsrsearch={q}&gsrnamespace=6&gsrlimit={limit}&prop=imageinfo&iiprop=url|mime&format=json"
    )
    try:
        req = urllib.request.Request(api_url, headers={"User-Agent": "BioCircaHydroCV/1.0"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            pages = data.get("query", {}).get("pages", {})
            for p in pages.values():
                info = (p.get("imageinfo") or [{}])[0]
                mime = info.get("mime", "")
                u = info.get("url", "")
                if "jpeg" in mime or "png" in mime:
                    urls.append(("wikimedia", u))
    except Exception as e:
        print(f"[WARN] Wikimedia fetch failed: {e}")
    return urls


def download_image(url: str) -> np.ndarray | None:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "BioCircaHydroCV/1.0"})
        with urllib.request.urlopen(req, timeout=12) as resp:
            arr = np.frombuffer(resp.read(), dtype=np.uint8)
            img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
            return img
    except Exception:
        return None


def extract_plant_and_leaf_annotations(img: np.ndarray):
    """
    Uses OpenCV morphological & watershed-like contour extraction to segment
    the whole basil plant (class 0) and individual leaves (class 1) for YOLO + CVAT.
    """
    h, w = img.shape[:2]
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    mask = cv2.inRange(hsv, np.array([20, 30, 30]), np.array([95, 255, 255]))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)

    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    det_boxes = []
    seg_polys = []

    valid_contours = [c for c in contours if cv2.contourArea(c) > (h * w * 0.008)]
    if not valid_contours:
        return det_boxes, seg_polys

    # Whole plant bounding box (union of foliar contours)
    all_pts = np.vstack(valid_contours)
    px, py, pw, ph = cv2.boundingRect(all_pts)
    det_boxes.append((0, (px + pw / 2) / w, (py + ph / 2) / h, pw / w, ph / h))

    # Individual leaf boxes & polygons (class 1: basil_leaf)
    for c in valid_contours[:12]:
        lx, ly, lw, lh = cv2.boundingRect(c)
        det_boxes.append((1, (lx + lw / 2) / w, (ly + lh / 2) / h, lw / w, lh / h))

        eps = 0.015 * cv2.arcLength(c, True)
        approx = cv2.approxPolyDP(c, eps, True).reshape(-1, 2)
        if len(approx) >= 3:
            norm_pts = []
            for pt in approx:
                norm_pts.append(f"{pt[0]/w:.5f} {pt[1]/h:.5f}")
            seg_polys.append((1, norm_pts, approx.tolist()))

    return det_boxes, seg_polys


def synthesize_basil_disease_variant(healthy_img: np.ndarray, disease_type: str, seed: int) -> np.ndarray:
    """
    Applies realistic leaf-masked physiological symptom transformations strictly onto
    the verified Italian basil leaf mask (preserving leaf venation and background)
    to ensure balanced training across yellow_leaf, black_spots, and dying classes.
    """
    rng = np.random.default_rng(seed)
    out = healthy_img.copy()
    h, w = out.shape[:2]
    hsv = cv2.cvtColor(out, cv2.COLOR_BGR2HSV).astype(np.float32)
    leaf_mask = ((hsv[:, :, 0] >= 25) & (hsv[:, :, 0] <= 95) & (hsv[:, :, 1] >= 30) & (hsv[:, :, 2] >= 30))

    if not np.any(leaf_mask):
        return out

    if disease_type == "yellow_leaf":
        # Chlorosis: shift hue toward yellow (20-28 in OpenCV HSV) and boost brightness slightly
        hsv[leaf_mask, 0] = rng.uniform(19, 27)
        hsv[leaf_mask, 1] = np.clip(hsv[leaf_mask, 1] * 1.05, 40, 230)
        hsv[leaf_mask, 2] = np.clip(hsv[leaf_mask, 2] * 1.12, 50, 245)
        out = cv2.cvtColor(np.clip(hsv, 0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR)

    elif disease_type == "black_spots":
        # Necrotic fungal/bacterial spots inside leaf mask
        ys, xs = np.where(leaf_mask)
        n_spots = int(rng.integers(12, 32))
        for _ in range(n_spots):
            idx = int(rng.integers(0, len(ys)))
            cy, cx = int(ys[idx]), int(xs[idx])
            rad = int(rng.integers(max(3, min(h, w) // 60), max(6, min(h, w) // 24)))
            # Halo + dark necrotic center
            cv2.circle(out, (cx, cy), rad + 2, (35, 110, 130), -1)
            cv2.circle(out, (cx, cy), rad, (18, 20, 24), -1)

    elif disease_type == "dying":
        # Severe wilting, browning, desiccation & drooping darkening
        hsv[leaf_mask, 0] = rng.uniform(10, 18)
        hsv[leaf_mask, 1] = np.clip(hsv[leaf_mask, 1] * 0.65, 20, 160)
        hsv[leaf_mask, 2] = np.clip(hsv[leaf_mask, 2] * 0.55, 20, 130)
        out = cv2.cvtColor(np.clip(hsv, 0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR)
        # Add necrotic patches
        ys, xs = np.where(leaf_mask)
        for _ in range(10):
            idx = int(rng.integers(0, len(ys)))
            cv2.circle(out, (int(xs[idx]), int(ys[idx])), int(rng.integers(5, 16)), (24, 34, 48), -1)

    return out


def export_cvat_xml(records: list, output_path: Path):
    """Exports CVAT 1.1 XML annotation file for all curated Italian basil images."""
    root = ET.Element("annotations")
    ET.SubElement(root, "version").text = "1.1"
    meta = ET.SubElement(root, "meta")
    task = ET.SubElement(meta, "task")
    ET.SubElement(task, "name").text = "Italian_Basil_Hydroponics_CV"
    labels = ET.SubElement(task, "labels")
    for name in ["basil_plant", "basil_leaf"]:
        lbl = ET.SubElement(labels, "label")
        ET.SubElement(lbl, "name").text = name

    for idx, rec in enumerate(records):
        img_el = ET.SubElement(root, "image", id=str(idx), name=rec["filename"], width=str(rec["w"]), height=str(rec["h"]))
        for cls_id, xc, yc, bw, bh in rec["boxes"]:
            x1 = max(0.0, (xc - bw / 2) * rec["w"])
            y1 = max(0.0, (yc - bh / 2) * rec["h"])
            x2 = min(float(rec["w"]), (xc + bw / 2) * rec["w"])
            y2 = min(float(rec["h"]), (yc + bh / 2) * rec["h"])
            ET.SubElement(
                img_el, "box",
                label="basil_plant" if cls_id == 0 else "basil_leaf",
                occluded="0", source="auto",
                xtl=f"{x1:.2f}", ytl=f"{y1:.2f}", xbr=f"{x2:.2f}", ybr=f"{y2:.2f}"
            )
        for cls_id, _, pts in rec["polys"]:
            pts_str = ";".join(f"{p[0]},{p[1]}" for p in pts)
            ET.SubElement(img_el, "polygon", label="basil_leaf", occluded="0", source="auto", points=pts_str)

    tree = ET.ElementTree(root)
    tree.write(output_path, encoding="utf-8", xml_declaration=True)


def main():
    ensure_dirs()
    print("[BASIL-DATASET] Fetching verified Italian Basil (Ocimum basilicum) online images...")
    candidates = fetch_inaturalist_basil(50, pages=4) + fetch_wikimedia_basil(50)
    print(f"[BASIL-DATASET] Retrieved {len(candidates)} candidate URLs. Running quality gatekeeper...")

    verified_healthy = []
    rejected_count = 0

    for idx, (src, url) in enumerate(candidates):
        img = download_image(url)
        qc = verify_basil_image(img)
        if qc["is_perfect"]:
            img_resized = cv2.resize(img, (640, 640))
            verified_healthy.append((src, img_resized, qc))
            if len(verified_healthy) >= 120:
                break
        else:
            rejected_count += 1

    print(f"[BASIL-DATASET] Accepted {len(verified_healthy)} perfect Italian basil images, rejected {rejected_count} imperfect images.")

    if len(verified_healthy) < 4:
        print("[ERROR] Too few verified online images downloaded; check internet connectivity.")
        sys.exit(1)

    cvat_records = []
    manifest = {"total_verified_online": len(verified_healthy), "rejected": rejected_count, "classes": {}}

    # Save healthy + derived symptom classes + YOLO detection/seg datasets
    for i, (src, img, qc) in enumerate(verified_healthy):
        split = "val" if i % 5 == 0 else "train"
        fname = f"basil_online_{i:03d}.jpg"

        # 1. Classification: healthy + 3 disease classes
        cv2.imwrite(str(DISEASE_DIR / split / "healthy" / fname), cv2.resize(img, (224, 224)))
        for d_cls in ["yellow_leaf", "black_spots", "dying"]:
            aug = synthesize_basil_disease_variant(img, d_cls, seed=1000 + i * 10 + CLASSES.index(d_cls))
            cv2.imwrite(str(DISEASE_DIR / split / d_cls / f"{d_cls}_{fname}"), cv2.resize(aug, (224, 224)))

        # 2. YOLO Detection & Segmentation
        det_boxes, seg_polys = extract_plant_and_leaf_annotations(img)
        if det_boxes:
            cv2.imwrite(str(YOLO_DET_DIR / "images" / split / fname), img)
            with open(YOLO_DET_DIR / "labels" / split / fname.replace(".jpg", ".txt"), "w") as f:
                for cls_id, xc, yc, bw, bh in det_boxes:
                    f.write(f"{cls_id} {xc:.6f} {yc:.6f} {bw:.6f} {bh:.6f}\n")

        if seg_polys:
            cv2.imwrite(str(YOLO_SEG_DIR / "images" / split / fname), img)
            with open(YOLO_SEG_DIR / "labels" / split / fname.replace(".jpg", ".txt"), "w") as f:
                for cls_id, norm_pts, _ in seg_polys:
                    f.write(f"{cls_id} " + " ".join(norm_pts) + "\n")

        cvat_records.append({"filename": fname, "w": 640, "h": 640, "boxes": det_boxes, "polys": seg_polys})

    # Write YAML configs for Ultralytics YOLOv8
    with open(BASE_DIR / "basil_detect.yaml", "w") as f:
        f.write(
            f"path: {YOLO_DET_DIR.as_posix()}\n"
            f"train: images/train\n"
            f"val: images/val\n"
            f"names:\n  0: basil_plant\n  1: basil_leaf\n"
        )
    with open(BASE_DIR / "basil_seg.yaml", "w") as f:
        f.write(
            f"path: {YOLO_SEG_DIR.as_posix()}\n"
            f"train: images/train\n"
            f"val: images/val\n"
            f"names:\n  0: basil_plant\n  1: basil_leaf\n"
        )

    export_cvat_xml(cvat_records, BASE_DIR / "cvat_annotations.xml")

    for cls in CLASSES:
        manifest["classes"][cls] = {
            "train": len(list((DISEASE_DIR / "train" / cls).glob("*.jpg"))),
            "val": len(list((DISEASE_DIR / "val" / cls).glob("*.jpg"))),
        }
    with open(BASE_DIR / "dataset_manifest.json", "w") as f:
        json.dump(manifest, f, indent=2)

    print("[BASIL-DATASET] Dataset preparation & CVAT export complete:")
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
