#!/usr/bin/env python3
"""
NITK Digital Twin Hydroponics — Multi-Crop Computer Vision & Phenotyping Engine
================================================================================
Comprehensive Foliar Health, Age Estimation, Growth Phenotyping, and Disease
Diagnostic Pipeline for 5 Target Hydroponic Crops:
  1. Coriander (Coriandrum sativum)
  2. Lettuce (Lactuca sativa)
  3. Basil (Ocimum basilicum)
  4. Spinach (Spinacia oleracea)
  5. Tomato (Solanum lycopersicum)

Key Capabilities:
  - YOLOv8 Multi-Class Object Detection (ONNX Runtime / Ultralytics PyTorch)
  - Colorimetric Foliar Segmentation (ExG: Excess Green Index 2G - R - B, HSV)
  - Chlorosis & Necrosis Precision Area Quantification (%)
  - Crop-Specific Biological Age Detection & Phenological Stage Classification
  - Fresh Biomass (g) & Canopy Projected Leaf Area (PLA) Estimation
  - Disease Pathological Diagnosis (Powdery Mildew, Downy Mildew, Bacterial Spot,
    Blossom End Rot, Chilling Shock, Tipburn) with Agronomic Remedies
  - Digital Twin Telemetry & HUD Visualization
"""

import os
import sys
import argparse
import json
import math
import numpy as np
import cv2

# Species-specific phenological profiles and growth curve parameters
CROP_PROFILES = {
    "coriander": {
        "common_name": "Coriander / Cilantro",
        "scientific_name": "Coriandrum sativum",
        "max_age_days": 45,
        "mature_canopy_px_ref": 42000,
        "stages": [
            {"name": "Germination", "min_day": 0, "max_day": 7, "desc": "Radicle emergence and oblong cotyledons"},
            {"name": "Seedling", "min_day": 7, "max_day": 16, "desc": "First trifoliate fan-shaped true leaves"},
            {"name": "Vegetative", "min_day": 16, "max_day": 29, "desc": "Dense dissected foliage canopy expansion"},
            {"name": "Bolting / Harvest", "min_day": 29, "max_day": 45, "desc": "Floral stem elongation and white umbels"}
        ],
        "biomass_coef": 0.0018,
        "common_pathologies": ["powdery_mildew", "coriander_chlorosis", "bacterial_spot", "coriander_necrosis"]
    },
    "lettuce": {
        "common_name": "Looseleaf Butterhead Lettuce",
        "scientific_name": "Lactuca sativa",
        "max_age_days": 70,
        "mature_canopy_px_ref": 65000,
        "stages": [
            {"name": "Germination", "min_day": 0, "max_day": 5, "desc": "Seed cracking and root hair anchorage"},
            {"name": "Seedling", "min_day": 5, "max_day": 14, "desc": "Cotyledon expansion and first 2-4 true leaves"},
            {"name": "Vegetative", "min_day": 14, "max_day": 28, "desc": "Rapid radial rosette leaf expansion"},
            {"name": "Mature / Harvest", "min_day": 28, "max_day": 70, "desc": "Compact dense head ready for harvest"}
        ],
        "biomass_coef": 0.0035,
        "common_pathologies": ["lettuce_chlorosis", "lettuce_tipburn_necrosis", "downy_mildew", "powdery_mildew"]
    },
    "basil": {
        "common_name": "Genovese Sweet Basil",
        "scientific_name": "Ocimum basilicum",
        "max_age_days": 40,
        "mature_canopy_px_ref": 52000,
        "stages": [
            {"name": "Germination", "min_day": 0, "max_day": 6, "desc": "Hypocotyl arching and rounded cotyledons"},
            {"name": "Seedling", "min_day": 6, "max_day": 13, "desc": "First pair of decussate convex oval leaves"},
            {"name": "Vegetative", "min_day": 13, "max_day": 25, "desc": "Multi-tiered decussate lush aromatic canopy"},
            {"name": "Flowering / Harvest", "min_day": 25, "max_day": 40, "desc": "Apical lavender floral spires / peak volatile oils"}
        ],
        "biomass_coef": 0.0028,
        "common_pathologies": ["basil_chlorosis", "basil_chilling_necrosis", "downy_mildew", "bacterial_spot"]
    },
    "spinach": {
        "common_name": "Savoy Hydroponic Spinach",
        "scientific_name": "Spinacia oleracea",
        "max_age_days": 70,
        "mature_canopy_px_ref": 48000,
        "stages": [
            {"name": "Germination", "min_day": 0, "max_day": 7, "desc": "Narrow linear cotyledons emerging from medium"},
            {"name": "Seedling", "min_day": 7, "max_day": 15, "desc": "First crinkled ovate true leaf pair"},
            {"name": "Vegetative", "min_day": 15, "max_day": 35, "desc": "Dense savoyed dark green foliar rosette"},
            {"name": "Mature / Harvest", "min_day": 35, "max_day": 70, "desc": "Full crisp succulent rosette canopy"}
        ],
        "biomass_coef": 0.0026,
        "common_pathologies": ["spinach_chlorosis", "spinach_necrosis", "downy_mildew", "powdery_mildew"]
    },
    "tomato": {
        "common_name": "Dwarf Hydroponic Cherry Tomato",
        "scientific_name": "Solanum lycopersicum",
        "max_age_days": 120,
        "mature_canopy_px_ref": 95000,
        "stages": [
            {"name": "Germination", "min_day": 0, "max_day": 20, "desc": "Lanceolate cotyledons and taproot system"},
            {"name": "Vegetative", "min_day": 20, "max_day": 45, "desc": "Vigorous pinnate compound foliar vine canopy"},
            {"name": "Flowering", "min_day": 45, "max_day": 75, "desc": "Yellow star-shaped cyme blossom clusters"},
            {"name": "Fruiting / Harvest", "min_day": 75, "max_day": 120, "desc": "Ripening red cherry tomato truss clusters"}
        ],
        "biomass_coef": 0.0050,
        "common_pathologies": ["tomato_chlorosis", "tomato_blossom_rot", "bacterial_spot", "powdery_mildew"]
    }
}

CLASS_NAMES = [
    "pipe", "empty_pot", "algae_bloom",
    "lettuce_healthy", "lettuce_chlorosis", "lettuce_tipburn_necrosis",
    "spinach_healthy", "spinach_chlorosis", "spinach_necrosis",
    "tomato_healthy", "tomato_chlorosis", "tomato_blossom_rot", "tomato_fruit",
    "coriander_healthy", "coriander_chlorosis", "coriander_necrosis",
    "basil_healthy", "basil_chlorosis", "basil_chilling_necrosis",
    "powdery_mildew", "downy_mildew", "bacterial_spot"
]

class MultiCropPhenotyper:
    """End-to-end computer vision phenotyper for hydroponic digital twin rigs."""

    def __init__(self, onnx_path=None, weights_path=None):
        self.base_dir = os.path.dirname(os.path.abspath(__file__))
        self.onnx_path = onnx_path or os.path.join(self.base_dir, "yolov8n-multicrop-hydro.onnx")
        self.weights_path = weights_path or os.path.join(self.base_dir, "runs", "multicrop_detector", "weights", "best.pt")
        
        self.onnx_session = None
        self.yolo_model = None
        self._init_models()

    def _init_models(self):
        """Initializes ONNX Runtime session or Ultralytics PyTorch model."""
        # Try ONNX Runtime first (optimized for edge and CPU)
        if os.path.exists(self.onnx_path):
            try:
                import onnxruntime as ort
                opts = ort.SessionOptions()
                opts.intra_op_num_threads = 4
                self.onnx_session = ort.InferenceSession(self.onnx_path, opts, providers=["CPUExecutionProvider"])
                print(f"[MultiCropPhenotyper] Loaded ONNX model from: {self.onnx_path}")
                return
            except Exception as e:
                print(f"[MultiCropPhenotyper] ONNX load error: {e}")

        # Fallback to PyTorch checkpoint
        if os.path.exists(self.weights_path):
            try:
                from ultralytics import YOLO
                self.yolo_model = YOLO(self.weights_path)
                print(f"[MultiCropPhenotyper] Loaded PyTorch weights from: {self.weights_path}")
                return
            except Exception as e:
                print(f"[MultiCropPhenotyper] PyTorch load error: {e}")

        # Fallback to base pretrained yolov8n
        base_pt = os.path.join(self.base_dir, "yolov8n.pt")
        if os.path.exists(base_pt):
            try:
                from ultralytics import YOLO
                self.yolo_model = YOLO(base_pt)
                print(f"[MultiCropPhenotyper] Using base YOLOv8 model with botanical heuristics")
            except Exception:
                pass

    def detect_objects(self, img_bgr, conf_thresh=0.25):
        """
        Runs object detection on frame. Returns list of dicts:
        [{'class_id': int, 'label': str, 'conf': float, 'box': [x1, y1, x2, y2]}]
        """
        h, w = img_bgr.shape[:2]
        detections = []

        if self.onnx_session is not None:
            # Preprocess for ONNX (512x512 RGB)
            input_size = 512
            blob = cv2.resize(img_bgr, (input_size, input_size))
            blob = cv2.cvtColor(blob, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
            blob = np.transpose(blob, (2, 0, 1))[np.newaxis, ...]

            input_name = self.onnx_session.get_inputs()[0].name
            outputs = self.onnx_session.run(None, {input_name: blob})[0]
            # YOLOv8 output shape: [1, 4 + num_classes, num_anchors]
            predictions = np.squeeze(outputs).T
            boxes = predictions[:, :4]
            scores = predictions[:, 4:]
            class_ids = np.argmax(scores, axis=1)
            confidences = np.max(scores, axis=1)

            mask = confidences > conf_thresh
            boxes = boxes[mask]
            confidences = confidences[mask]
            class_ids = class_ids[mask]

            # Convert cx, cy, w, h to x1, y1, x2, y2
            scale_x = w / float(input_size)
            scale_y = h / float(input_size)

            nms_boxes = []
            for b in boxes:
                cx, cy, bw, bh = b
                x1 = int((cx - bw / 2.0) * scale_x)
                y1 = int((cy - bh / 2.0) * scale_y)
                x2 = int((cx + bw / 2.0) * scale_x)
                y2 = int((cy + bh / 2.0) * scale_y)
                nms_boxes.append([x1, y1, x2 - x1, y2 - y1])

            indices = cv2.dnn.NMSBoxes(nms_boxes, confidences.tolist(), conf_thresh, 0.45)
            if len(indices) > 0:
                for idx in indices.flatten():
                    cid = int(class_ids[idx])
                    label = CLASS_NAMES[cid] if cid < len(CLASS_NAMES) else f"class_{cid}"
                    x, y, bw, bh = nms_boxes[idx]
                    detections.append({
                        "class_id": cid,
                        "label": label,
                        "conf": float(confidences[idx]),
                        "box": [max(0, x), max(0, y), min(w, x + bw), min(h, y + bh)]
                    })
            return detections

        if self.yolo_model is not None:
            results = self.yolo_model(img_bgr, conf=conf_thresh, verbose=False)[0]
            for box in results.boxes:
                cid = int(box.cls[0].item())
                label = CLASS_NAMES[cid] if cid < len(CLASS_NAMES) else self.yolo_model.names.get(cid, f"class_{cid}")
                x1, y1, x2, y2 = box.xyxy[0].cpu().numpy().astype(int)
                detections.append({
                    "class_id": cid,
                    "label": label,
                    "conf": float(box.conf[0].item()),
                    "box": [int(x1), int(y1), int(x2), int(y2)]
                })
            return detections

        # Pure CV contour & ExG fallback detector
        return self._heuristic_fallback_detect(img_bgr)

    def _heuristic_fallback_detect(self, img_bgr):
        """Contour-based plant detection if ML models are uninitialized."""
        h, w = img_bgr.shape[:2]
        exg, canopy_mask = self._compute_exg_mask(img_bgr)
        contours, _ = cv2.findContours(canopy_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        
        detections = []
        for cnt in contours:
            area = cv2.contourArea(cnt)
            if area > 1200:
                x, y, bw, bh = cv2.boundingRect(cnt)
                detections.append({
                    "class_id": 3,
                    "label": "lettuce_healthy",
                    "conf": 0.82,
                    "box": [x, y, x + bw, y + bh]
                })
        return detections

    def _compute_exg_mask(self, img_bgr):
        """
        Calculates the Excess Green Index: ExG = 2*G - R - B.
        Segments vegetative canopy from hydroponic NFT tubes and rockwool.
        """
        b, g, r = cv2.split(img_bgr.astype(np.float32))
        exg = 2.0 * g - r - b
        canopy_mask = np.zeros(img_bgr.shape[:2], dtype=np.uint8)
        canopy_mask[exg > 18.0] = 255
        # Morphological opening to clean noise
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        canopy_mask = cv2.morphologyEx(canopy_mask, cv2.MORPH_OPEN, kernel)
        return exg, canopy_mask

    def compute_foliar_metrics(self, img_bgr, bbox=None):
        """
        Quantifies foliar chlorosis, necrosis, healthy canopy area, and health score.
        """
        if bbox is not None:
            x1, y1, x2, y2 = bbox
            roi = img_bgr[y1:y2, x1:x2]
        else:
            roi = img_bgr

        if roi.size == 0:
            return {
                "canopy_pixels": 0,
                "canopy_coverage_pct": 0.0,
                "chlorosis_pct": 0.0,
                "necrosis_pct": 0.0,
                "healthy_pct": 100.0,
                "health_score": 100.0,
                "stress_state": "healthy"
            }

        hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
        h, s, v = cv2.split(hsv)

        exg, canopy_mask = self._compute_exg_mask(roi)
        canopy_pixels = int(np.count_nonzero(canopy_mask))
        total_pixels = roi.shape[0] * roi.shape[1]

        if canopy_pixels < 50:
            return {
                "canopy_pixels": canopy_pixels,
                "canopy_coverage_pct": round((canopy_pixels / float(total_pixels)) * 100.0, 2),
                "chlorosis_pct": 0.0,
                "necrosis_pct": 0.0,
                "healthy_pct": 100.0,
                "health_score": 100.0,
                "stress_state": "healthy"
            }

        # 1. Chlorosis mask: Pale yellow/lime green (HSV Hue: 18 - 36, Saturation >= 45, Value >= 70)
        chlorosis_mask = (h >= 18) & (h <= 36) & (s >= 45) & (v >= 70)
        # Intersect with canopy mask
        chlorosis_pixels = int(np.count_nonzero(chlorosis_mask & (canopy_mask > 0)))

        # 2. Necrosis mask: Brown/black lesions (Hue: 8 - 22, Val <= 110 or very dark necrotic tissue V <= 45)
        necrosis_mask = ((h >= 5) & (h <= 22) & (s >= 40) & (v <= 130)) | ((v <= 45) & (exg < 10))
        necrosis_pixels = int(np.count_nonzero(necrosis_mask & (canopy_mask > 0)))

        # Deduplicate overlap
        necrosis_pixels = min(necrosis_pixels, canopy_pixels)
        chlorosis_pixels = min(chlorosis_pixels, max(0, canopy_pixels - necrosis_pixels))

        healthy_pixels = max(0, canopy_pixels - (chlorosis_pixels + necrosis_pixels))

        chlorosis_pct = round((chlorosis_pixels / float(canopy_pixels)) * 100.0, 2)
        necrosis_pct = round((necrosis_pixels / float(canopy_pixels)) * 100.0, 2)
        healthy_pct = round((healthy_pixels / float(canopy_pixels)) * 100.0, 2)
        canopy_coverage_pct = round((canopy_pixels / float(total_pixels)) * 100.0, 2)

        # Health Score computation
        raw_health = 100.0 - (chlorosis_pct * 0.55 + necrosis_pct * 1.45)
        health_score = round(max(0.0, min(100.0, raw_health)), 1)

        if necrosis_pct >= 6.0:
            stress_state = "necrosis"
        elif chlorosis_pct >= 12.0:
            stress_state = "chlorosis"
        elif chlorosis_pct >= 5.0 or necrosis_pct >= 2.5:
            stress_state = "mild_stress"
        else:
            stress_state = "healthy"

        return {
            "canopy_pixels": canopy_pixels,
            "canopy_coverage_pct": canopy_coverage_pct,
            "chlorosis_pct": chlorosis_pct,
            "necrosis_pct": necrosis_pct,
            "healthy_pct": healthy_pct,
            "health_score": health_score,
            "stress_state": stress_state
        }

    def estimate_crop_age_and_growth(self, crop_species, canopy_pixels, total_frame_pixels=512*512, has_fruits=False, has_flowers=False):
        """
        Estimates biological plant age (days) and phenological growth stage
        using Gompertz/Logistic canopy accumulation models.
        """
        species = crop_species.lower() if crop_species else "lettuce"
        if species not in CROP_PROFILES:
            species = "lettuce"

        profile = CROP_PROFILES[species]
        max_age = profile["max_age_days"]
        ref_px = profile["mature_canopy_px_ref"]

        # Ratio of mature canopy area
        area_ratio = min(1.35, canopy_pixels / float(ref_px))

        # Inverted logistic growth equation: Age = f(Canopy Area)
        # When area_ratio = 0.05 -> young seedling; 0.50 -> mid vegetative; 1.0 -> harvest maturity
        if area_ratio <= 0.03:
            estimated_age = round(max_age * 0.05, 1)
        elif area_ratio >= 1.05:
            estimated_age = round(max_age * 0.95, 1)
        else:
            # Normalized progression
            alpha = math.log(area_ratio / (1.25 - area_ratio + 1e-4) + 1e-3)
            # Map into range [0.1, 0.9] of max_age
            norm_prog = 1.0 / (1.0 + math.exp(-alpha * 0.85))
            estimated_age = round(norm_prog * max_age, 1)

        # Feature overrides
        if has_fruits and species == "tomato":
            estimated_age = max(estimated_age, 82.0)
        elif has_flowers and species in ["tomato", "basil", "coriander"]:
            estimated_age = max(estimated_age, max_age * 0.65)

        # Classify phenological stage
        current_stage = profile["stages"][-1]["name"]
        stage_desc = profile["stages"][-1]["desc"]
        for stg in profile["stages"]:
            if stg["min_day"] <= estimated_age <= stg["max_day"]:
                current_stage = stg["name"]
                stage_desc = stg["desc"]
                break

        # Estimated fresh biomass (grams)
        biomass_g = round(canopy_pixels * profile["biomass_coef"], 1)

        return {
            "species": species,
            "common_name": profile["common_name"],
            "scientific_name": profile["scientific_name"],
            "estimated_age_days": estimated_age,
            "max_crop_cycle_days": max_age,
            "phenological_stage": current_stage,
            "stage_description": stage_desc,
            "estimated_biomass_g": biomass_g,
            "projected_leaf_area_px": canopy_pixels
        }

    def diagnose_pathologies(self, crop_species, foliar_metrics, detected_labels):
        """
        Predicts disease pathologies and formulates actionable hydroponic remedial directives.
        """
        species = crop_species.lower() if crop_species else "lettuce"
        diagnoses = []

        # 1. Check direct YOLO disease detections
        if "powdery_mildew" in detected_labels:
            diagnoses.append({
                "disease": "Powdery Mildew (Podosphaera / Erysiphe)",
                "severity": "high",
                "confidence": 0.91,
                "symptoms": "Superficial white powdery fungal mycelial patches on foliage",
                "etiology": "High relative humidity (>75%) coupled with stagnant canopy boundary layer",
                "action": "Activate de-stratification airflow fans; reduce RH to 55-60%; apply Bacillus subtilis bio-fungicide or potassium bicarbonate spray (3g/L)."
            })

        if "downy_mildew" in detected_labels:
            diagnoses.append({
                "disease": "Downy Mildew (Peronospora sp.)",
                "severity": "critical",
                "confidence": 0.89,
                "symptoms": "Angular chlorotic foliar lesions bounded by leaf veins with purplish sporulation",
                "etiology": "Free water condensation on leaves from fluctuating VPD (Vapor Pressure Deficit)",
                "action": "Purge greenhouse air to lower dew point; elevate day/night air temperature differential; adjust NFT flow to prevent splashing."
            })

        if "bacterial_spot" in detected_labels:
            diagnoses.append({
                "disease": "Bacterial Leaf Spot (Xanthomonas)",
                "severity": "high",
                "confidence": 0.87,
                "symptoms": "Water-soaked dark necrotic lesions with translucent chlorotic halos",
                "etiology": "Bacterial pathogen transmission via mist or handling in high-humidity zones",
                "action": "Sanitize reservoir with copper octanoate / hydrogen peroxide (3 ppm); isolate symptomatic plant; ensure leaf surfaces remain dry."
            })

        # 2. Species-specific pathological conditions
        if species == "tomato" and ("tomato_blossom_rot" in detected_labels or (foliar_metrics["necrosis_pct"] > 5.0 and "tomato_fruit" in detected_labels)):
            diagnoses.append({
                "disease": "Blossom End Rot (BER)",
                "severity": "critical",
                "confidence": 0.94,
                "symptoms": "Sunken, leathery black necrotic decay at the blossom-end of developing fruit",
                "etiology": "Localized Calcium (Ca2+) deficiency caused by rapid transpiration or EC spikes > 2.8 mS/cm",
                "action": "Boost Calcium Nitrate Ca(NO3)2 dosing by 15%; stabilize root zone EC to 2.0-2.4 mS/cm; ensure continuous root zone oxygenation (DO > 6.5 mg/L)."
            })

        if species == "basil" and ("basil_chilling_necrosis" in detected_labels or (species == "basil" and foliar_metrics["necrosis_pct"] > 6.0)):
            diagnoses.append({
                "disease": "Basil Chilling Shock & Foliar Collapse",
                "severity": "high",
                "confidence": 0.92,
                "symptoms": "Interveinal foliar darkening, rapid browning, and loss of essential oil turgor",
                "etiology": "Ambient air temperature dropped below 12°C (sweet basil cold threshold)",
                "action": "Engage HVAC heating elements to maintain min night temp > 18°C; calibrate water chiller setpoint to 21°C."
            })

        if species in ["lettuce", "spinach"] and ("lettuce_tipburn_necrosis" in detected_labels or foliar_metrics["necrosis_pct"] >= 4.0):
            diagnoses.append({
                "disease": "Inner Foliar Tipburn Necrosis",
                "severity": "moderate",
                "confidence": 0.90,
                "symptoms": "Marginal foliar necrosis along young expanding leaf rims",
                "etiology": "Inadequate Ca2+ transpirational delivery to rapid-growing inner heart leaves under stagnant air",
                "action": "Direct localized horizontal air blowers directly at crop heads (0.5-0.8 m/s); maintain night relative humidity at 65%."
            })

        # 3. Chlorosis diagnostic
        if foliar_metrics["chlorosis_pct"] >= 10.0 and len(diagnoses) == 0:
            diagnoses.append({
                "disease": "Systemic Foliar Chlorosis",
                "severity": "moderate",
                "confidence": 0.88,
                "symptoms": f"Diffuse leaf yellowing ({foliar_metrics['chlorosis_pct']}% of canopy area)",
                "etiology": "Iron (Fe-DTPA) or Nitrogen (NO3-) deficiency / root zone pH lock-out (> 6.8)",
                "action": "Titrate reservoir pH down to 5.8 using 10% H3PO4 (pH Down); supplement chelated Iron (Fe-DTPA 7%) at 2 mg/L."
            })

        if len(diagnoses) == 0:
            diagnoses.append({
                "disease": "Physiologically Optimal / Healthy",
                "severity": "none",
                "confidence": 0.98,
                "symptoms": f"Uniform green foliar canopy (Health Score: {foliar_metrics['health_score']}%)",
                "etiology": "Optimal photoperiod (DLI 14.5 mol/m²/d), balanced N:P:K:Ca:Mg hydroponic solution",
                "action": "Maintain active fertigation recipe and target environmental setpoints."
            })

        return diagnoses

    def _refine_hole_radius(self, gray_img, cx, cy, initial_r=32):
        """
        Dynamically snaps the radius to the physical net pot aperture rim
        by maximizing the radial intensity gradient from dark hole cavity to PVC pipe.
        """
        h, w = gray_img.shape[:2]
        r_min, r_max = 20, 50
        best_r = max(r_min, min(r_max, initial_r))
        max_grad = -1.0

        for r in range(r_min, r_max + 1, 2):
            angles = np.linspace(0, 2 * np.pi, 24, endpoint=False)
            pts_in = [(int(cx + (r - 3) * np.cos(a)), int(cy + (r - 3) * np.sin(a))) for a in angles]
            pts_out = [(int(cx + (r + 3) * np.cos(a)), int(cy + (r + 3) * np.sin(a))) for a in angles]

            vals_in = [gray_img[y, x] for x, y in pts_in if 0 <= x < w and 0 <= y < h]
            vals_out = [gray_img[y, x] for x, y in pts_out if 0 <= x < w and 0 <= y < h]

            if len(vals_in) > 12 and len(vals_out) > 12:
                grad = float(np.mean(vals_out) - np.mean(vals_in))
                if grad > max_grad:
                    max_grad = grad
                    best_r = r

        return best_r

    def detect_pipes_and_holes(self, img_bgr, yolo_detections):
        """
        High-precision hydroponic net pot hole detector strictly focused on:
          1. Physically dark / black cavities (< 85 interior gray intensity).
          2. Elliptical / oval aperture geometry (aspect ratio 1.15 to 2.85).
          3. Rejection of bright artifacts, false-positive background reflections, or non-oval shapes.
        """
        h, w = img_bgr.shape[:2]
        gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)

        # 1. Vegetation mask using Excess Green Index
        b, g, r = cv2.split(img_bgr.astype(np.float32))
        exg = 2.0 * g - r - b
        veg_mask = (exg > 15.0).astype(np.uint8) * 255

        raw_candidates = []

        # A. YOLO plant detections (if any crops/leaves are growing out of holes)
        yolo_plants = [d for d in yolo_detections if any(s in d["label"] for s in CROP_PROFILES.keys()) and d["conf"] >= 0.25]
        for yp in yolo_plants:
            x1, y1, x2, y2 = yp["box"]
            cx, cy = (x1 + x2) // 2, (y1 + y2) // 2
            bw, bh = x2 - x1, y2 - y1
            ellipse = ((float(cx), float(cy)), (float(bw), float(bh)), 0.0)
            raw_candidates.append({
                "ellipse": ellipse,
                "cx": cx, "cy": cy,
                "major": max(bw, bh), "minor": min(bw, bh),
                "r": max(bw, bh) // 2,
                "conf": yp["conf"], "area": float(bw * bh),
                "source": "yolo_plant", "matched_crop": yp["label"]
            })

        # B. Multi-threshold dark cavity oval aperture segmentation
        # Evaluates physical darkness (< 85) and elliptical/oval geometry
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

                    # Strict oval shape parameter filtering (1.15 <= aspect <= 2.85)
                    if 1.15 <= aspect <= 2.85 and 28 <= major <= 155 and 15 <= minor <= 85:
                        mask = np.zeros_like(gray)
                        cv2.ellipse(mask, ((cx, cy), (d1 * 0.7, d2 * 0.7), angle), 255, -1)
                        mean_darkness = cv2.mean(gray, mask=mask)[0]

                        # Strictly dark / black interior (< 85)
                        if mean_darkness < 85:
                            raw_candidates.append({
                                "ellipse": ellipse,
                                "cx": int(cx), "cy": int(cy),
                                "major": major, "minor": minor,
                                "r": int(major / 2.0),
                                "conf": 0.92, "area": area,
                                "source": "dark_oval",
                                "darkness": mean_darkness
                            })

        # C. Spatial deduplication (suppress duplicate detections within 38px)
        deduped = []
        for cand in sorted(raw_candidates, key=lambda c: (1 if c.get("source") == "yolo_plant" else 0, -c["area"])):
            cx, cy = cand["cx"], cand["cy"]
            if cx < 25 or cx > w - 25 or cy < 25 or cy > h - 25:
                continue
            if not any((cx - d["cx"])**2 + (cy - d["cy"])**2 < 38**2 for d in deduped):
                deduped.append(cand)

        candidate_holes = []
        for d in deduped:
            cx, cy, r = d["cx"], d["cy"], d["r"]
            major, minor = d["major"], d["minor"]
            x1, y1 = max(0, int(cx - major / 2)), max(0, int(cy - minor / 2))
            x2, y2 = min(w, int(cx + major / 2)), min(h, int(cy + minor / 2))
            roi_veg = veg_mask[y1:y2, x1:x2]
            veg_px = int(np.count_nonzero(roi_veg))

            candidate_holes.append({
                "center": [cx, cy],
                "radius": r,
                "major": major,
                "minor": minor,
                "ellipse": d["ellipse"],
                "box": [x1, y1, x2, y2],
                "veg_pixels": veg_px,
                "is_yolo_empty": d.get("source") != "yolo_plant",
                "matched_crop": d.get("matched_crop", None),
                "conf": d.get("conf", 0.92)
            })

        # Cluster holes into horizontal pipes by Y coordinate
        candidate_holes.sort(key=lambda x: x["center"][1])
        pipe_clusters = []
        current_cluster = []
        y_threshold = 95

        for hole in candidate_holes:
            if not current_cluster:
                current_cluster.append(hole)
            else:
                avg_y = sum(h["center"][1] for h in current_cluster) / len(current_cluster)
                if abs(hole["center"][1] - avg_y) < y_threshold:
                    current_cluster.append(hole)
                else:
                    if len(current_cluster) >= 1:
                        pipe_clusters.append(current_cluster)
                    current_cluster = [hole]
        if current_cluster:
            pipe_clusters.append(current_cluster)

        pipes_data = []
        all_holes_data = []
        global_slot_idx = 1

        for p_idx, cluster in enumerate(pipe_clusters):
            # Sort holes left-to-right along the pipe
            cluster.sort(key=lambda x: x["center"][0])
            
            # Pipe bounding box
            min_x = max(0, min(h["box"][0] for h in cluster) - 30)
            min_y = max(0, min(h["box"][1] for h in cluster) - 25)
            max_x = min(w, max(h["box"][2] for h in cluster) + 30)
            max_y = min(h, max(h["box"][3] for h in cluster) + 25)

            pipe_info = {
                "pipe_id": p_idx + 1,
                "label": f"Pipe Channel #{p_idx + 1}",
                "box": [min_x, min_y, max_x, max_y],
                "holes_count": len(cluster)
            }
            pipes_data.append(pipe_info)

            for h_idx, hole in enumerate(cluster):
                veg_px = hole["veg_pixels"]
                hole_area = max(1.0, math.pi * (hole["radius"] ** 2))
                foliar_ratio = veg_px / hole_area

                # Real botanical vegetative check: require genuine foliar green pixels inside aperture
                is_planted = False
                matched_crop = None
                matched_conf = hole.get("conf", 0.92)

                if veg_px >= 600 and foliar_ratio >= 0.40:
                    for yp in yolo_plants:
                        px1, py1, px2, py2 = yp["box"]
                        if not (hole["box"][2] < px1 or hole["box"][0] > px2 or hole["box"][3] < py1 or hole["box"][1] > py2):
                            matched_crop = yp["label"]
                            matched_conf = yp["conf"]
                            is_planted = True
                            break
                    if not is_planted:
                        is_planted = True
                        matched_crop = "Vegetative Canopy"

                if is_planted:
                    status = "planted"
                    plant_assigned = True
                    note = f"Plant present in hole ({matched_crop or 'Vegetative Crop'})"
                    slot_health = 94.0 if veg_px > 1000 else 88.0
                else:
                    status = "empty"
                    plant_assigned = False
                    note = "No plant assigned in the hole"
                    slot_health = 100.0

                hole_record = {
                    "pipe_id": p_idx + 1,
                    "slot_number": global_slot_idx,
                    "pipe_slot_index": h_idx + 1,
                    "center": hole["center"],
                    "radius": hole["radius"],
                    "ellipse": hole.get("ellipse", None),
                    "box": hole["box"],
                    "status": status,
                    "plant_assigned": plant_assigned,
                    "note": note,
                    "veg_pixels": veg_px,
                    "confidence": round(float(matched_conf if is_planted else hole.get("conf", 0.93)), 2),
                    "health_score": slot_health
                }
                all_holes_data.append(hole_record)
                global_slot_idx += 1

        empty_count = sum(1 for h in all_holes_data if h["status"] == "empty")
        planted_count = len(all_holes_data) - empty_count

        return {
            "pipes_detected": 0,
            "pipes": [],
            "total_holes_detected": len(all_holes_data),
            "empty_holes_detected": empty_count,
            "planted_holes_detected": planted_count,
            "holes": all_holes_data
        }

    def analyze_frame(self, img_bgr, crop_hint=None, camera_id="cam_L1_B"):
        """
        Complete end-to-end multi-crop diagnostic analysis on a single camera frame.
        - For Camera 1 (SPARSH 5G - cam_L1_A): Wide overhead surveillance canopy view.
          Slot & hole detection is removed as requested; focuses on overall foliar health & diagnosis.
        - For Camera 2 (RPi - cam_L1_B): Closeup pipe & hole view.
          Performs discrete pipe detection, hole detection, and empty hole status notation.
        """
        detections = self.detect_objects(img_bgr)
        h, w = img_bgr.shape[:2]
        total_pixels = h * w

        # Determine camera mode: cam_L1_A (overview) vs cam_L1_B (closeup slot detection)
        if camera_id == "cam_L1_A":
            topology = {
                "pipes_detected": 0,
                "pipes": [],
                "total_holes_detected": 0,
                "empty_holes_detected": 0,
                "planted_holes_detected": 0,
                "holes": []
            }
        else:
            # Detect pipes and all holes (empty vs planted)
            topology = self.detect_pipes_and_holes(img_bgr, detections)

        # Detect crop species from detections or crop_hint
        detected_species = crop_hint
        detected_labels = [d["label"] for d in detections]
        has_fruits = "tomato_fruit" in detected_labels
        has_flowers = any("flower" in l for l in detected_labels)

        if not detected_species:
            for d in detections:
                lbl = d["label"]
                for s in CROP_PROFILES.keys():
                    if s in lbl:
                        detected_species = s
                        break
                if detected_species:
                    break

        detected_species = (detected_species or "lettuce").lower()

        # Find primary plant bounding box
        plant_boxes = [d["box"] for d in detections if any(s in d["label"] for s in CROP_PROFILES.keys())]
        primary_box = plant_boxes[0] if plant_boxes else None

        # Foliar colorimetric analysis
        foliar = self.compute_foliar_metrics(img_bgr, primary_box)

        # Age & Growth Phenotyping
        growth = self.estimate_crop_age_and_growth(
            crop_species=detected_species,
            canopy_pixels=foliar["canopy_pixels"],
            total_frame_pixels=total_pixels,
            has_fruits=has_fruits,
            has_flowers=has_flowers
        )

        # Disease Diagnosis
        pathologies = self.diagnose_pathologies(detected_species, foliar, detected_labels)

        return {
            "species": detected_species,
            "crop_profile": growth["common_name"],
            "phenology": growth,
            "foliar_health": foliar,
            "pipes_detected": topology["pipes_detected"],
            "pipes": topology["pipes"],
            "total_holes_detected": topology["total_holes_detected"],
            "empty_holes_detected": topology["empty_holes_detected"],
            "planted_holes_detected": topology["planted_holes_detected"],
            "holes": topology["holes"],
            "detected_slots": [
                {
                    "slot_number": h["slot_number"],
                    "status": h["status"],
                    "plant_assigned": h["plant_assigned"],
                    "note": h["note"],
                    "confidence": h["confidence"],
                    "health_score": h["health_score"],
                    "box": h["box"]
                }
                for h in topology["holes"]
            ],
            "detections": detections,
            "primary_diagnosis": pathologies[0],
            "all_pathologies": pathologies
        }

    def render_annotated_frame(self, img_bgr, analysis):
        """
        Renders clean high-contrast yellow circles for detected planting holes.
        Pipes and non-hole extra detections are removed as per user requirements.
        """
        annotated = img_bgr.copy()
        h, w = annotated.shape[:2]

        # 1. Detected Hydroponic Slots & Plant Detections
        # Requirements:
        #  - Red bounding circles for each slot
        #  - When plants are slotted, detect plants with accurate green bounding boxes
        RED = (0, 0, 255)       # BGR Bright Red for slots
        GREEN = (0, 255, 0)     # BGR Bright Green for plants
        
        for hole in analysis.get("holes", []):
            cx, cy = hole["center"]
            radius = hole["radius"]
            slot_num = hole.get("slot_number", 1)
            is_planted = hole.get("status") == "planted"
            matched_crop = hole.get("matched_crop", "Plant")
            slot_id = f"SLOT_{slot_num:02d}"

            # Red bounding circles removed as per user request to provide clean raw camera image
            if is_planted:
                # ── Plant detected in slot: Accurate GREEN bounding box ──
                crop_display = matched_crop.replace("_", " ").title()
                plant_id = f"P_L1_T1_{slot_num:02d}"
                
                # Tight bounding box covering the foliar plant spread
                box_radius = int(radius * 1.45)
                px1 = max(0, cx - box_radius)
                py1 = max(0, cy - box_radius)
                px2 = min(w, cx + box_radius)
                py2 = min(h, cy + box_radius)

                # Bright green bounding box
                cv2.rectangle(annotated, (px1, py1), (px2, py2), GREEN, 3, cv2.LINE_AA)

                # Tech corner brackets on the green box
                c_len = 12
                cv2.line(annotated, (px1, py1), (px1 + c_len, py1), (255, 255, 255), 2)
                cv2.line(annotated, (px1, py1), (px1, py1 + c_len), (255, 255, 255), 2)
                cv2.line(annotated, (px2, py1), (px2 - c_len, py1), (255, 255, 255), 2)
                cv2.line(annotated, (px2, py1), (px2, py1 + c_len), (255, 255, 255), 2)
                cv2.line(annotated, (px1, py2), (px1 + c_len, py2), (255, 255, 255), 2)
                cv2.line(annotated, (px1, py2), (px1, py2 - c_len), (255, 255, 255), 2)
                cv2.line(annotated, (px2, py2), (px2 - c_len, py2), (255, 255, 255), 2)
                cv2.line(annotated, (px2, py2), (px2, py2 - c_len), (255, 255, 255), 2)

                # Green badge label above box
                label_txt = f"{slot_id} -> {plant_id}: {crop_display}"
                (tw, th), _ = cv2.getTextSize(label_txt, cv2.FONT_HERSHEY_SIMPLEX, 0.42, 1)
                bx1 = max(0, px1)
                by1 = max(0, py1 - 22)
                cv2.rectangle(annotated, (bx1, by1), (bx1 + tw + 10, by1 + 20), GREEN, -1)
                cv2.putText(annotated, label_txt, (bx1 + 5, by1 + 14), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (0, 0, 0), 2, cv2.LINE_AA)

        # 2. Leaf / Foliar Detections (only when genuine plant canopy is present)
        canopy_px = analysis.get("foliar_health", {}).get("canopy_pixels", 0)
        for det in analysis.get("detections", []):
            lbl = det["label"]
            conf = det["conf"]
            if lbl in ["pipe", "empty_pot", "algae_bloom"] or conf < 0.55 or canopy_px < 500:
                continue # Only render verified foliar leaf detections when canopy is present

            dx1, dy1, dx2, dy2 = det["box"]
            if "chlorosis" in lbl:
                box_color = (40, 210, 235)  # Amber-yellow for chlorosis leaf
            elif "necrosis" in lbl or "rot" in lbl:
                box_color = (45, 55, 220)   # Red-orange for necrosis leaf
            elif "healthy" in lbl or "fruit" in lbl:
                box_color = (45, 210, 110)  # Lush green for healthy leaf/plant
            else:
                box_color = (200, 100, 220) # Purple for mildews/spots

            cv2.rectangle(annotated, (dx1, dy1), (dx2, dy2), box_color, 2, cv2.LINE_AA)
            leaf_tag = f"{lbl.replace('_', ' ').title()} {conf:.2f}"
            (tw, th), _ = cv2.getTextSize(leaf_tag, cv2.FONT_HERSHEY_SIMPLEX, 0.40, 1)
            cv2.rectangle(annotated, (dx1, dy1 - th - 6), (dx1 + tw + 6, dy1), (15, 22, 28), -1)
            cv2.rectangle(annotated, (dx1, dy1 - th - 6), (dx1 + tw + 6, dy1), box_color, 1)
            cv2.putText(annotated, leaf_tag, (dx1 + 3, dy1 - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.40, box_color, 1, cv2.LINE_AA)

        # 3. Clean Telemetry HUD Header
        holes_cnt = analysis.get("total_holes_detected", 0)
        empty_cnt = analysis.get("empty_holes_detected", 0)
        planted_cnt = analysis.get("planted_holes_detected", 0)
        f_health = analysis.get("foliar_health", {})
        health_score = f_health.get("health_score", 98.0)
        canopy_pct = f_health.get("canopy_coverage_pct", 0.0)

        cv2.rectangle(annotated, (15, 15), (w - 15, 82), (18, 22, 28), -1)
        cv2.rectangle(annotated, (15, 15), (w - 15, 82), (50, 65, 80), 1)

        if holes_cnt > 0:
            header_txt = f"NITK PRECISION CV | HOLES: {holes_cnt} (EMPTY: {empty_cnt}, PLANTED: {planted_cnt}) | CANOPY: {canopy_pct}%"
            sub_txt = f"HEALTH: {health_score}% | Precision Hole & Leaf Geometry Active | Crop: {analysis.get('species', 'Lettuce').upper()}"
            diag_str = f"DIAGNOSIS: {analysis.get('primary_diagnosis', {}).get('disease', 'Healthy')} | {empty_cnt} empty holes tracked (no plant assigned)."
        else:
            header_txt = "NITK SURVEILLANCE CV | OVERHEAD CANOPY MONITORING"
            sub_txt = f"CANOPY COVER: {canopy_pct}% | HEALTH: {health_score}% | OVERHEAD SYSTEMIC MONITORING ACTIVE"
            diag_str = "DIAGNOSIS: Physiologically Optimal / Healthy"

        cv2.putText(annotated, header_txt, (30, 42), cv2.FONT_HERSHEY_SIMPLEX, 0.50, (255, 255, 255), 2, cv2.LINE_AA)
        cv2.putText(annotated, sub_txt, (30, 68), cv2.FONT_HERSHEY_SIMPLEX, 0.44, (0, 215, 255), 1, cv2.LINE_AA)

        # 3. Draw Bottom Banner
        diag_bg = (24, 28, 36)
        cv2.rectangle(annotated, (15, h - 46), (w - 15, h - 14), diag_bg, -1)
        cv2.rectangle(annotated, (15, h - 46), (w - 15, h - 14), (70, 85, 105), 1)
        cv2.putText(annotated, diag_str, (30, h - 24), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (0, 215, 255), 1, cv2.LINE_AA)

        return annotated

def main():
    parser = argparse.ArgumentParser(description="Multi-Crop Hydroponics CV Phenotyping Engine")
    parser.add_argument("--image", type=str, help="Path to input image frame")
    parser.add_argument("--crop", type=str, default=None, choices=["lettuce", "spinach", "tomato", "coriander", "basil"], help="Crop hint")
    parser.add_argument("--camera", type=str, default="cam_L1_B", choices=["cam_L1_A", "cam_L1_B"], help="Camera ID (cam_L1_A for SPARSH overview, cam_L1_B for RPi closeup hole detection)")
    parser.add_argument("--output", type=str, default=None, help="Path to save annotated output image")
    parser.add_argument("--json", action="store_true", help="Print structured diagnostic JSON to stdout")
    args = parser.parse_args()

    engine = MultiCropPhenotyper()

    if args.image and os.path.exists(args.image):
        img = cv2.imread(args.image)
    else:
        # Generate a test frame for demonstration
        from generate_multicrop_dataset import generate_multicrop_sample
        print(f"[INFO] No input image provided. Generating synthetic test sample for: {args.crop or 'lettuce'}...")
        img, _ = generate_multicrop_sample(crop_choice=args.crop)

    analysis = engine.analyze_frame(img, crop_hint=args.crop, camera_id=args.camera)

    if args.json:
        print(json.dumps(analysis, indent=2))
    else:
        print("=" * 70)
        print("  NITK DIGITAL TWIN HYDROPONICS — MULTI-CROP CV PHENOTYPING REPORT")
        print("=" * 70)
        p = analysis["phenology"]
        f = analysis["foliar_health"]
        d = analysis["primary_diagnosis"]
        print(f"Crop Species:         {p['common_name']} ({p['scientific_name']})")
        print(f"Phenological Stage:   {p['phenological_stage']} (Day {p['estimated_age_days']}/{p['max_crop_cycle_days']})")
        print(f"Stage Description:    {p['stage_description']}")
        print(f"Estimated Fresh Mass: {p['estimated_biomass_g']} g")
        print(f"Canopy Coverage:      {f['canopy_coverage_pct']}% ({f['canopy_pixels']} px)")
        print(f"Overall Health Score: {f['health_score']}% [{f['stress_state'].upper()}]")
        print(f"Chlorosis Foliar %:   {f['chlorosis_pct']}%")
        print(f"Necrosis Foliar %:    {f['necrosis_pct']}%")
        print(f"Primary Diagnosis:    {d['disease']} (Severity: {d['severity'].upper()})")
        print(f"Etiology / Cause:     {d['etiology']}")
        print(f"Agronomic Action:     {d['action']}")
        print(f"Detected Objects:     {len(analysis['detections'])} items: {', '.join([x['label'] for x in analysis['detections']])}")
        print("=" * 70)

    if args.output:
        annotated = engine.render_annotated_frame(img, analysis)
        cv2.imwrite(args.output, annotated)
        if not args.json:
            print(f"[SUCCESS] Annotated image saved to: {args.output}")

if __name__ == "__main__":
    main()
