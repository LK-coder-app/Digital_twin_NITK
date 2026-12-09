"""
Inbuilt Italian Basil CV + Sensor-Anomaly Diagnostic Agent
=========================================================
Combines:
1. OpenCV preprocessing (CLAHE, bilateral denoise, ExG + HSV foliar segmentation)
2. YOLOv8 plant/leaf detection + YOLOv8-Seg leaf masks (with OpenCV contour fallback)
3. PlantCV-style phenotyping (leaf area px, perimeter, solidity, yellow%, black_spot%)
4. EfficientNet-B0 / MobileNetV3 disease classification (healthy, yellow_leaf, black_spots, dying)
5. Inbuilt Disease-Sensor Root-Cause Agent:
   - When 'dying' (or severe stress) is detected, cross-checks PostgreSQL TDS, Turbidity,
     and Water Temperature for anomalies even under uncertain/noisy/stale sensor readings.
"""

import os
import sys
import json
import argparse
from pathlib import Path
from datetime import datetime, timezone
import cv2
import numpy as np
import psycopg2

try:
    import torch
    import torch.nn as nn
    from torchvision import transforms, models
    HAS_TORCHVISION = True
except ImportError:
    HAS_TORCHVISION = False

try:
    from ultralytics import YOLO
    HAS_YOLO = True
except ImportError:
    HAS_YOLO = False

BASE_DIR = Path(__file__).resolve().parent
WEIGHTS_DIR = BASE_DIR / "weights"
LEAF_SEG_WEIGHTS = WEIGHTS_DIR / "fine_tuned_leaf_seg.pt"
_LEAF_SEG_MODEL = None
DB_URL = os.getenv("DIGITAL_TWIN_DB_URL", "postgresql://postgres:postgres@127.0.0.1:5432/Digital_twin")


def _get_leaf_seg_model():
    """Lazy-load fine_tuned_leaf_seg.pt once per process."""
    global _LEAF_SEG_MODEL
    if _LEAF_SEG_MODEL is None and HAS_YOLO and LEAF_SEG_WEIGHTS.exists():
        _LEAF_SEG_MODEL = YOLO(str(LEAF_SEG_WEIGHTS))
    return _LEAF_SEG_MODEL


def fetch_recent_sensor_window(limit: int = 8) -> dict:
    """
    Fetches recent TDS, Turbidity, and Water Temperature from Digital_twin."Testbeds"
    and computes mean, slope, noise variance, and sensor uncertainty [0.0 - 1.0].
    """
    try:
        conn = psycopg2.connect(DB_URL, connect_timeout=3)
        cur = conn.cursor()
        cur.execute(
            'SELECT tds, turbidity, water_temperature, ph, timestamp '
            'FROM "Testbeds" WHERE testbed_id = %s ORDER BY timestamp DESC LIMIT %s',
            ("hydroponics", limit),
        )
        rows = cur.fetchall()
        cur.close()
        conn.close()
    except Exception as e:
        return {
            "available": False,
            "error": str(e),
            "uncertainty": 0.95,
            "tds": None,
            "turbidity": None,
            "water_temperature": None,
        }

    if not rows:
        return {"available": False, "uncertainty": 0.95, "tds": None, "turbidity": None, "water_temperature": None}

    tds_vals = [float(r[0]) for r in rows if r[0] is not None]
    turb_vals = [float(r[1]) for r in rows if r[1] is not None]
    wt_vals = [float(r[2]) for r in rows if r[2] is not None]
    latest_ts = rows[0][4]

    age_sec = max(0.0, (datetime.now(timezone.utc) - latest_ts.astimezone(timezone.utc)).total_seconds())
    # Uncertainty rises if data is stale (> 10 min) or noisy (high std/mean)
    staleness_u = min(0.75, age_sec / 3600.0 * 0.15)
    tds_std = float(np.std(tds_vals)) if len(tds_vals) > 1 else 50.0
    noise_u = min(0.25, (tds_std / max(1.0, float(np.mean(tds_vals)))) if tds_vals else 0.25)
    uncertainty = round(min(0.95, staleness_u + noise_u), 3)

    return {
        "available": True,
        "tds": round(float(np.mean(tds_vals)), 2) if tds_vals else None,
        "tds_latest": tds_vals[0] if tds_vals else None,
        "turbidity": round(float(np.mean(turb_vals)), 2) if turb_vals else None,
        "turbidity_latest": turb_vals[0] if turb_vals else None,
        "water_temperature": round(float(np.mean(wt_vals)), 2) if wt_vals else None,
        "water_temp_latest": wt_vals[0] if wt_vals else None,
        "age_seconds": round(age_sec, 1),
        "uncertainty": uncertainty,
    }


def correlate_dying_root_cause(disease_class: str, pheno: dict, sensors: dict) -> dict:
    """
    Inbuilt Agent: Cross-checks TDS, Turbidity, and Water Temperature when plant is dying
    (or stressed) to determine exact physical cause even under uncertain sensor readings.
    """
    tds = sensors.get("tds_latest") or sensors.get("tds")
    turb = sensors.get("turbidity_latest") or sensors.get("turbidity")
    wtemp = sensors.get("water_temp_latest") or sensors.get("water_temperature")
    u = float(sensors.get("uncertainty", 0.5))

    if disease_class == "healthy":
        return {
            "root_cause": "None — Italian Basil plant & leaves are healthy",
            "cause_scores": {},
            "sensor_uncertainty": u,
            "recommendation": "Maintain current nutrient EC/TDS and circulation schedule.",
        }

    if disease_class == "yellow_leaf":
        cause = "Foliar Chlorosis (Nitrogen / Iron / Magnesium uptake imbalance)"
        if tds is not None and tds < 500:
            cause = f"Nitrogen/Nutrient Deficiency (Low TDS={tds:.0f} ppm)"
        return {
            "root_cause": cause,
            "cause_scores": {"nutrient_deficiency": 0.78, "ph_lockout": 0.22},
            "sensor_uncertainty": u,
            "recommendation": "Check pH (5.8-6.2 target) and top up A+B nutrient solution if TDS < 600 ppm.",
        }

    if disease_class == "black_spots":
        cause = "Fungal / Bacterial Leaf Spot Lesion (High humidity or splash contamination)"
        if turb is not None and turb > 22.0:
            cause += f" compounded by elevated reservoir turbidity ({turb:.1f} NTU)"
        return {
            "root_cause": cause,
            "cause_scores": {"foliar_pathogen": 0.72, "reservoir_biofilm": 0.28},
            "sensor_uncertainty": u,
            "recommendation": "Prune affected black-spot leaves, increase canopy airflow, and inspect water turbidity.",
        }

    # DISEASE == 'dying': Deep multi-sensor probabilistic fusion (handles uncertain/missing sensors)
    scores = {
        "nutrient_low_starvation": 0.0,
        "nutrient_high_salt_burn": 0.0,
        "water_temp_high_hypoxia": 0.0,
        "water_temp_low_cold_shock": 0.0,
        "turbidity_root_rot_exudate": 0.0,
    }
    reasons = []
    recs = []

    if tds is not None:
        if tds < 450:
            sev = min(1.0, (450 - tds) / 250.0) * (1.0 - 0.3 * u)
            scores["nutrient_low_starvation"] = round(sev, 3)
            reasons.append(f"Nutrient level LOW (TDS={tds:.1f} ppm < 450 ppm optimal)")
            recs.append("Dose concentrated hydroponic A+B nutrients to restore 650-850 ppm.")
        elif tds > 1050:
            sev = min(1.0, (tds - 1050) / 400.0) * (1.0 - 0.3 * u)
            scores["nutrient_high_salt_burn"] = round(sev, 3)
            reasons.append(f"Nutrient level HIGH / Osmotic Salt Burn (TDS={tds:.1f} ppm > 1050 ppm)")
            recs.append("Dilute reservoir immediately with fresh RO water to lower EC/TDS.")
    else:
        scores["nutrient_low_starvation"] = 0.25
        reasons.append("TDS probe uncertain/offline — visual wilting suggests possible osmotic imbalance")

    if wtemp is not None:
        if wtemp > 26.0:
            sev = min(1.0, (wtemp - 26.0) / 6.0) * (1.0 - 0.3 * u)
            scores["water_temp_high_hypoxia"] = round(sev, 3)
            reasons.append(f"Water temperature HIGH ({wtemp:.1f}°C > 26°C) causing DO hypoxia & root stress")
            recs.append("Increase pump aeration pulses and chill reservoir below 23°C.")
        elif wtemp < 16.5:
            sev = min(1.0, (16.5 - wtemp) / 6.0) * (1.0 - 0.3 * u)
            scores["water_temp_low_cold_shock"] = round(sev, 3)
            reasons.append(f"Water temperature LOW ({wtemp:.1f}°C < 16.5°C) causing cold root shock")
            recs.append("Warm nutrient solution toward 20-22°C.")
    else:
        scores["water_temp_high_hypoxia"] = 0.2

    if turb is not None and turb > 22.0:
        sev = min(1.0, (turb - 22.0) / 25.0) * (1.0 - 0.3 * u)
        scores["turbidity_root_rot_exudate"] = round(sev, 3)
        reasons.append(f"Turbidity HIGH ({turb:.1f} NTU > 22 NTU) indicating root exudates/biofilm/rot")
        recs.append("Flush and sanitize reservoir; inspect basil roots for Pythium/browning.")

    if not reasons:
        # Sensor readings appear nominal or uncertain, infer from visual morphology
        if pheno.get("black_spot_pct", 0) > 8.0:
            reasons.append("Sensors nominal/uncertain; severe necrotic lesions indicate advanced root/foliar pathogen")
        else:
            reasons.append("Sensors nominal/uncertain; visual desiccation indicates root-zone vascular failure or pump stall")
        recs.append("Verify WiZ pump circulation & ARIES pipe vibration, and inspect root oxygenation.")

    top_cause = " + ".join(reasons)
    return {
        "root_cause": top_cause,
        "cause_scores": scores,
        "sensor_uncertainty": u,
        "recommendation": " ".join(recs),
    }


def preprocess_and_phenotype(img: np.ndarray) -> tuple[np.ndarray, dict, list, list, list]:
    """
    Precision RGB Color Segmentation (ExG + ExGR) + Watershed Leaf Separation +
    Leaf-Shape & Dimension Filtering (Area, Solidity, Aspect Ratio, Extent).
    Eliminates background pipes/shadows so ONLY real Italian Basil plants & leaves are bounded.
    """
    h, w = img.shape[:2]
    # Gentle illumination normalization + denoising
    norm_img = cv2.bilateralFilter(img, 5, 45, 45)
    b, g, r = cv2.split(norm_img.astype(np.float32))

    # 1. RGB Color Segmentation: Excess Green (ExG) & Excess Green minus Red (ExGR)
    exg = 2.0 * g - r - b
    exr = 1.4 * r - g
    exgr = exg - exr

    rgb_leaf_mask = (
        (exg > 18.0) &
        (exgr > 4.0) &
        (g > r + 6.0) &
        (g > b + 6.0) &
        (g > 35.0)
    ).astype(np.uint8) * 255

    # Include chlorotic yellow tissue ONLY if spatially connected to green basil leaves
    hsv = cv2.cvtColor(norm_img, cv2.COLOR_BGR2HSV)
    yellow_cand = cv2.inRange(hsv, np.array([16, 45, 55]), np.array([30, 255, 255]))
    green_dilated = cv2.dilate(rgb_leaf_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19)))
    connected_yellow = cv2.bitwise_and(yellow_cand, green_dilated)

    foliar_mask = cv2.bitwise_or(rgb_leaf_mask, connected_yellow)
    k_small = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    foliar_mask = cv2.morphologyEx(foliar_mask, cv2.MORPH_OPEN, k_small, iterations=1)
    foliar_mask = cv2.morphologyEx(foliar_mask, cv2.MORPH_CLOSE, k_small, iterations=2)

    # 2. Try fine-tuned YOLOv8-Seg leaf model first; fall back to OpenCV Watershed if unavailable/empty
    valid_leaves = []
    valid_leaf_mask = np.zeros((h, w), dtype=np.uint8)
    seg_backend = "rgb_watershed"

    yolo_model = _get_leaf_seg_model()
    max_yolo_leaf_area = h * w * 0.08
    if yolo_model is not None:
        try:
            y_res = yolo_model.predict(img, imgsz=640, conf=0.30, iou=0.50, verbose=False)[0]
            if y_res.masks is not None and len(y_res.masks.xy) > 0:
                for poly_xy, box_xyxy in zip(y_res.masks.xy, y_res.boxes.xyxy):
                    if len(poly_xy) < 3:
                        continue
                    cnt = np.round(poly_xy).astype(np.int32).reshape((-1, 1, 2))
                    area = float(cv2.contourArea(cnt))
                    if area < 60.0 or area > max_yolo_leaf_area:
                        continue
                    single_mask = np.zeros((h, w), dtype=np.uint8)
                    cv2.drawContours(single_mask, [cnt], -1, 255, -1)
                    foliar_overlap = float(cv2.countNonZero(cv2.bitwise_and(single_mask, foliar_mask)))
                    if foliar_overlap < max(40.0, area * 0.35):
                        continue  # reject white table, hose, tablet, or pot false positives
                    bx1, by1, bx2, by2 = [int(round(float(v))) for v in box_xyxy.tolist()]
                    bx1, by1 = max(0, bx1), max(0, by1)
                    bx2, by2 = min(w - 1, bx2), min(h - 1, by2)
                    if bx2 <= bx1 or by2 <= by1:
                        continue
                    valid_leaves.append((area, [bx1, by1, bx2, by2], cnt))
                    cv2.drawContours(valid_leaf_mask, [cnt], -1, 255, -1)
                if valid_leaves:
                    seg_backend = "yolov8_leaf_seg"
        except Exception:
            valid_leaves = []
            valid_leaf_mask.fill(0)

    if not valid_leaves:
        # Fallback: Separate touching basil leaves using Distance Transform + Watershed
        dist = cv2.distanceTransform(foliar_mask, cv2.DIST_L2, 5)
        dist_max = float(dist.max()) if dist.size > 0 else 0.0
        leaf_contours = []

        if dist_max > 6.0:
            _, sure_fg = cv2.threshold(dist, 0.42 * dist_max, 255, cv2.THRESH_BINARY)
            sure_fg = np.uint8(sure_fg)
            unknown = cv2.subtract(foliar_mask, sure_fg)
            num_labels, markers = cv2.connectedComponents(sure_fg)
            markers = markers + 1
            markers[unknown == 255] = 0
            ws_markers = cv2.watershed(norm_img.copy(), markers)

            for lbl in range(2, num_labels + 1):
                single_mask = np.where(ws_markers == lbl, 255, 0).astype(np.uint8)
                cnts, _ = cv2.findContours(single_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
                if cnts:
                    leaf_contours.append(max(cnts, key=cv2.contourArea))
        else:
            cnts, _ = cv2.findContours(foliar_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            leaf_contours = list(cnts)

        # 3. Leaf Shape & Dimension Filtering
        min_leaf_area = max(350.0, h * w * 0.0008)
        max_leaf_area = h * w * 0.14

        for c in leaf_contours:
            area = float(cv2.contourArea(c))
            if area < min_leaf_area or area > max_leaf_area:
                continue
            lx, ly, lw, lh = cv2.boundingRect(c)
            if lw < 14 or lh < 14:
                continue
            aspect = max(lw, lh) / float(max(1, min(lw, lh)))
            if aspect > 3.6:
                continue  # reject long thin edges/stems
            hull = cv2.convexHull(c)
            hull_area = float(cv2.contourArea(hull))
            solidity = area / max(1.0, hull_area)
            extent = area / float(lw * lh)
            if solidity < 0.50 or extent < 0.32:
                continue  # reject jagged clutter
            valid_leaves.append((area, [lx, ly, lx + lw, ly + lh], c))
            cv2.drawContours(valid_leaf_mask, [c], -1, 255, -1)

    # Sort leaves largest-first and cap to clean top 24 leaves
    valid_leaves.sort(key=lambda x: x[0], reverse=True)
    valid_leaves = valid_leaves[:24]
    leaf_boxes = [item[1] for item in valid_leaves]
    leaf_polys = [item[2] for item in valid_leaves]

    min_leaf_area = max(350.0, h * w * 0.0008)
    # 4. Group validated leaves into tight Plant Bounding Boxes (no whole-frame boxes)
    plant_boxes = []
    if np.count_nonzero(valid_leaf_mask) > 0:
        k_cluster = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (35, 35))
        plant_clusters = cv2.dilate(valid_leaf_mask, k_cluster, iterations=1)
        p_cnts, _ = cv2.findContours(plant_clusters, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for pc in p_cnts:
            if cv2.contourArea(pc) < min_leaf_area * 1.5:
                continue
            px, py, pw, ph = cv2.boundingRect(pc)
            # Tighten back to actual valid_leaf_mask pixels inside cluster
            roi = valid_leaf_mask[py:py+ph, px:px+pw]
            ys, xs = np.where(roi > 0)
            if len(xs) > 0 and len(ys) > 0:
                tx1 = px + int(xs.min())
                ty1 = py + int(ys.min())
                tx2 = px + int(xs.max())
                ty2 = py + int(ys.max())
                plant_boxes.append([tx1, ty1, tx2, ty2])

    # Symptom percentages strictly within validated leaf mask (RGB + HSV tuned for shaded hydroponic leaves)
    leaf_area_px = float(np.count_nonzero(valid_leaf_mask))
    # Chlorosis (yellowing): warm yellow hue [14..25] AND not green-dominant (R >= G - 3)
    yellow_hsv = cv2.inRange(hsv, np.array([14, 55, 60]), np.array([25, 255, 255]))
    yellow_rgb = ((r >= g - 3.0) & (r > b + 15.0)).astype(np.uint8) * 255
    yellow_mask_in = cv2.bitwise_and(yellow_hsv, yellow_rgb)

    # Necrosis / Black spots: genuinely dark/brown/black (V <= 45) AND not green-dominant (G <= R + 4)
    dark_hsv = cv2.inRange(hsv, np.array([0, 10, 5]), np.array([22, 200, 45]))
    dark_rgb = (g <= r + 4.0).astype(np.uint8) * 255
    dark_spot_in = cv2.bitwise_and(dark_hsv, dark_rgb)

    yellow_px = float(cv2.countNonZero(cv2.bitwise_and(yellow_mask_in, valid_leaf_mask)))
    spot_px = float(cv2.countNonZero(cv2.bitwise_and(dark_spot_in, valid_leaf_mask)))
    denom = max(1.0, leaf_area_px)

    pheno = {
        "seg_backend": seg_backend,
        "leaf_area_px": round(leaf_area_px, 1),
        "leaf_count": len(leaf_boxes),
        "plant_count": len(plant_boxes),
        "yellow_leaf_pct": round((yellow_px / denom) * 100.0, 2),
        "black_spot_pct": round((spot_px / denom) * 100.0, 2),
        "canopy_coverage_pct": round((leaf_area_px / float(h * w)) * 100.0, 2),
    }
    return norm_img, pheno, plant_boxes, leaf_boxes, leaf_polys


def classify_disease(
    img: np.ndarray,
    pheno: dict,
    arch: str = "efficientnet_b0",
    plant_boxes: list | None = None,
) -> tuple[str, float, str]:
    # 1. Immediate RGB/HSV chlorosis & necrosis overrides strictly inside segmented leaf masks
    spot_pct = float(pheno.get("black_spot_pct", 0.0))
    yellow_pct = float(pheno.get("yellow_leaf_pct", 0.0))
    if spot_pct > 10.0 and yellow_pct > 20.0:
        return "dying", round(min(0.96, 0.78 + (spot_pct + yellow_pct) / 200.0), 4), f"{arch}+rgb_necrosis_chlorosis"
    if spot_pct > 6.0:
        return "black_spots", round(min(0.95, 0.75 + spot_pct / 100.0), 4), f"{arch}+rgb_necrosis"

    # 2. Crop to leaf/plant canopy when available so background wires/pots don't dilute the classifier
    cls_img = img
    if plant_boxes:
        h, w = img.shape[:2]
        x1 = max(0, min(b[0] for b in plant_boxes) - 12)
        y1 = max(0, min(b[1] for b in plant_boxes) - 12)
        x2 = min(w, max(b[2] for b in plant_boxes) + 12)
        y2 = min(h, max(b[3] for b in plant_boxes) + 12)
        if x2 > x1 + 16 and y2 > y1 + 16:
            cls_img = img[y1:y2, x1:x2]

    pth_path = WEIGHTS_DIR / f"{arch}_basil_disease.pth"
    if not pth_path.exists():
        alt = "mobilenet_v3" if arch == "efficientnet_b0" else "efficientnet_b0"
        if (WEIGHTS_DIR / f"{alt}_basil_disease.pth").exists():
            arch = alt
            pth_path = WEIGHTS_DIR / f"{arch}_basil_disease.pth"

    if HAS_TORCHVISION and pth_path.exists():
        try:
            ckpt = torch.load(pth_path, map_location="cpu")
            classes = ckpt["classes"]
            if arch == "efficientnet_b0":
                model = models.efficientnet_b0(weights=None)
                model.classifier[1] = nn.Linear(model.classifier[1].in_features, len(classes))
            else:
                model = models.mobilenet_v3_small(weights=None)
                model.classifier[3] = nn.Linear(model.classifier[3].in_features, len(classes))
            model.load_state_dict(ckpt["model_state"])
            model.eval()

            tf = transforms.Compose([
                transforms.ToPILImage(),
                transforms.Resize((224, 224)),
                transforms.ToTensor(),
                transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
            ])
            rgb = cv2.cvtColor(cls_img, cv2.COLOR_BGR2RGB)
            tensor = tf(rgb).unsqueeze(0)
            with torch.no_grad():
                probs = torch.softmax(model(tensor), dim=1)[0]
                idx = int(probs.argmax().item())
                pred_cls = classes[idx]
                pred_conf = round(float(probs[idx].item()), 4)
                if pred_cls == "healthy" and yellow_pct > 15.0:
                    return "yellow_leaf", round(min(0.92, 0.72 + yellow_pct / 100.0), 4), f"{arch}+rgb_chlorosis"
                if pred_cls == "yellow_leaf" and yellow_pct < 3.0:
                    return "healthy", round(max(0.85, 1.0 - yellow_pct / 10.0), 4), f"{arch}+rgb_verified"
                if pred_cls == "black_spots" and spot_pct < 2.0 and pred_conf < 0.70:
                    return "healthy", round(max(0.85, 1.0 - spot_pct / 10.0), 4), f"{arch}+rgb_verified"
                if pred_cls == "dying" and spot_pct < 3.0 and yellow_pct < 8.0 and pred_conf < 0.70:
                    return "healthy", round(max(0.85, 1.0 - (spot_pct + yellow_pct) / 10.0), 4), f"{arch}+rgb_verified"
                return pred_cls, pred_conf, arch
        except Exception:
            pass

    # Deterministic PlantCV fallback if weights not yet present
    if yellow_pct > 15.0:
        return "yellow_leaf", 0.84, "plantcv_heuristic"
    return "healthy", 0.92, "plantcv_heuristic"


def draw_basil_annotations(img: np.ndarray, result: dict, leaf_polys: list | None = None) -> np.ndarray:
    """Draws translucent leaf segmentation masks, individual leaf boxes, and tight plant boxes."""
    vis = img.copy()
    cls = result.get("disease_class", "healthy")
    conf = result.get("confidence", 0.0)
    pheno = result.get("phenotyping", {})

    color_map = {
        "healthy": (16, 185, 129),      # Green
        "yellow_leaf": (0, 215, 255),   # Yellow
        "black_spots": (0, 140, 255),   # Orange
        "dying": (68, 68, 239),         # Red
    }
    main_color = color_map.get(cls, (16, 185, 129))

    # Translucent leaf segmentation overlay + outline
    if leaf_polys:
        overlay = vis.copy()
        cv2.drawContours(overlay, leaf_polys, -1, (0, 255, 128), -1)
        vis = cv2.addWeighted(overlay, 0.22, vis, 0.78, 0)
        cv2.drawContours(vis, leaf_polys, -1, (0, 255, 160), 1)

    # Individual leaf bounding boxes
    for idx, (lx1, ly1, lx2, ly2) in enumerate(result.get("leaf_boxes", [])):
        cv2.rectangle(vis, (lx1, ly1), (lx2, ly2), (0, 0, 255), 2)
        cv2.putText(vis, f"L{idx+1}", (lx1 + 2, max(12, ly1 + 11)), cv2.FONT_HERSHEY_SIMPLEX, 0.36, (0, 255, 255), 1)

    # Top HUD banner (leaf count + status)
    backend_tag = "YOLOv8-Seg" if pheno.get("seg_backend") == "yolov8_leaf_seg" else "RGB+Shape Seg"
    hud = f"Ocimum basilicum {backend_tag} | Total Leaves: {pheno.get('leaf_count', 0)} | Status: {cls.upper()} ({int(conf*100)}%)"
    cv2.rectangle(vis, (0, 0), (vis.shape[1], 28), (15, 23, 42), -1)
    cv2.putText(vis, hud, (10, 19), cv2.FONT_HERSHEY_SIMPLEX, 0.50, (255, 255, 255), 1)
    return vis


def run_diagnosis(image_path: str, camera_id: str = "cam_L1_A", slot_number: int | None = None, arch: str = "efficientnet_b0", output_path: str | None = None, skip_db: bool = False) -> dict:
    img = cv2.imread(image_path)
    if img is None:
        return {"error": f"Could not read image: {image_path}"}

    norm_img, pheno, plant_boxes, leaf_boxes, leaf_polys = preprocess_and_phenotype(img)
    disease_class, confidence, model_used = classify_disease(norm_img, pheno, arch=arch, plant_boxes=plant_boxes)
    sensors = {"available": False, "uncertainty": 0.95, "tds": None, "turbidity": None, "water_temperature": None} if skip_db else fetch_recent_sensor_window()
    agent_analysis = correlate_dying_root_cause(disease_class, pheno, sensors)

    result = {
        "species": "Italian Basil (Ocimum basilicum)",
        "camera_id": camera_id,
        "slot_number": slot_number,
        "disease_class": disease_class,
        "confidence": confidence,
        "model_used": model_used,
        "phenotyping": pheno,
        "plant_boxes": plant_boxes,
        "leaf_boxes": leaf_boxes,
        "sensors": sensors,
        "diagnostic_agent": agent_analysis,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }

    if output_path:
        annotated = draw_basil_annotations(img, result, leaf_polys=leaf_polys)
        cv2.imwrite(output_path, annotated)

    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--image", required=True)
    parser.add_argument("--camera", default="cam_L1_A")
    parser.add_argument("--slot", type=int, default=None)
    parser.add_argument("--arch", default="efficientnet_b0")
    parser.add_argument("--output", default=None)
    parser.add_argument("--no-db", action="store_true", help="Skip PostgreSQL sensor lookup for fast live annotation")
    args = parser.parse_args()

    out = run_diagnosis(args.image, args.camera, args.slot, args.arch, args.output, skip_db=args.no_db)
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
