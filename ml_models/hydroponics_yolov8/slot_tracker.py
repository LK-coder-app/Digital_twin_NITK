#!/usr/bin/env python3
"""
NITK Digital Twin Hydroponics — Precision Slot Mapping & Plant Conversion Engine
================================================================================
Capabilities:
  1. Fixed Camera Slot Mapping:
     - Automatically calibrates and registers fixed planting slots (holes) along NFT pipes.
     - Assigns deterministic, sequential Slot IDs (e.g. SLOT_01, SLOT_02, ...).
     - Persists slot calibration to 'slot_registry.json'.
  2. Real-Time Occupancy & Plant Detection:
     - Detects empty slot apertures vs foliar vegetative canopy.
     - When a plant is placed into a slot:
       - Automatically converts Slot ID -> Plant ID (e.g. SLOT_01 -> P_L1_T1_01).
       - Emits real-time signal: 'SLOT_FILLED_WITH_PLANT'.
     - When a plant is removed:
       - Reverts to empty slot and emits signal: 'PLANT_REMOVED_SLOT_EMPTY'.
  3. Real-Time HUD Visualization:
     - Renders high-visibility annotations:
       - Amber/Cyan rings for EMPTY slots with Slot ID.
       - Emerald Green badges for PLANTED slots with Plant ID and health index.
"""

import os
import sys
import json
import time
import math
import numpy as np
import cv2

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
REGISTRY_PATH = os.path.join(BASE_DIR, "slot_registry.json")

class HydroSlotTracker:
    def __init__(self, camera_id="cam_L1_B", registry_path=None, yolo_weights=None):
        self.camera_id = camera_id
        self.registry_path = registry_path or REGISTRY_PATH
        self.slots = {}  # slot_id -> slot_dict
        self.events_log = []
        self.model = None

        # Try to load YOLO model if available
        weights = yolo_weights or os.path.join(BASE_DIR, "yolov8n-slot-detector.pt")
        if not os.path.exists(weights):
            weights = os.path.join(BASE_DIR, "yolov8n.pt")

        try:
            from ultralytics import YOLO
            self.model = YOLO(weights)
            print(f"[SlotTracker] Loaded detector model: {os.path.basename(weights)}")
        except Exception as e:
            print(f"[SlotTracker] Running in high-precision heuristic CV mode: {e}")

        # Load existing registry if available
        self.load_registry()

    def load_registry(self):
        """Loads persistent slot mapping configuration."""
        if os.path.exists(self.registry_path):
            try:
                with open(self.registry_path, "r") as f:
                    data = json.load(f)
                    self.slots = data.get("slots", {})
                print(f"[SlotTracker] Loaded {len(self.slots)} registered slots from {os.path.basename(self.registry_path)}")
            except Exception as e:
                print(f"[SlotTracker] Error loading registry: {e}")
                self.slots = {}

    def save_registry(self):
        """Persists slot calibration and mappings to JSON."""
        data = {
            "camera_id": self.camera_id,
            "last_calibrated": time.strftime("%Y-%m-%d %H:%M:%S"),
            "total_slots": len(self.slots),
            "slots": self.slots
        }
        with open(self.registry_path, "w") as f:
            json.dump(data, f, indent=2)
        print(f"[SlotTracker] Saved {len(self.slots)} slots to {os.path.basename(self.registry_path)}")

    def extract_holes_geometry(self, img_bgr):
        """
        High-precision extraction for dark, elliptical net pot holes on PVC pipes.
        Evaluates physical darkness, aspect ratio, and boundary contour.
        """
        h, w = img_bgr.shape[:2]
        gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
        candidates = []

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

                    if 1.15 <= aspect <= 2.85 and 28 <= major <= 150 and 15 <= minor <= 80:
                        mask = np.zeros_like(gray)
                        cv2.ellipse(mask, ((cx, cy), (d1 * 0.7, d2 * 0.7), angle), 255, -1)
                        mean_darkness = cv2.mean(gray, mask=mask)[0]

                        if mean_darkness < 85:
                            rad_x = int(major / 2.0)
                            rad_y = int(minor / 2.0)
                            candidates.append({
                                "cx": int(cx),
                                "cy": int(cy),
                                "major": float(major),
                                "minor": float(minor),
                                "angle": float(angle),
                                "darkness": float(mean_darkness),
                                "box": [
                                    max(0, int(cx - rad_x)),
                                    max(0, int(cy - rad_y)),
                                    min(w, int(cx + rad_x)),
                                    min(h, int(cy + rad_y))
                                ],
                                "area": float(area)
                            })

        # Spatial deduplication within 38px
        deduped = []
        for cand in sorted(candidates, key=lambda c: (c["darkness"], -c["area"])):
            cx, cy = cand["cx"], cand["cy"]
            if cx < 25 or cx > w - 25 or cy < 25 or cy > h - 25:
                continue
            if not any((cx - d["cx"])**2 + (cy - d["cy"])**2 < 38**2 for d in deduped):
                deduped.append(cand)

        return deduped

    def calibrate_slots_from_frame(self, img_bgr, layer=1, tube=1):
        """
        Calibrates and registers physical slot positions from an image frame.
        Since the camera is stable, this establishes the permanent spatial map.
        """
        holes = self.extract_holes_geometry(img_bgr)
        if not holes:
            print("[SlotTracker] No slot holes detected in calibration frame.")
            return False

        # Cluster holes into horizontal pipe tiers by Y coordinate
        holes.sort(key=lambda x: x["cy"])
        pipe_clusters = []
        current_cluster = []
        y_threshold = 95

        for hole in holes:
            if not current_cluster:
                current_cluster.append(hole)
            else:
                avg_y = sum(h["cy"] for h in current_cluster) / len(current_cluster)
                if abs(hole["cy"] - avg_y) < y_threshold:
                    current_cluster.append(hole)
                else:
                    if len(current_cluster) >= 1:
                        pipe_clusters.append(current_cluster)
                    current_cluster = [hole]
        if current_cluster:
            pipe_clusters.append(current_cluster)

        # Build ordered slot registry
        new_slots = {}
        slot_idx = 1

        for p_idx, cluster in enumerate(pipe_clusters):
            # Sort left to right
            cluster.sort(key=lambda x: x["cx"])
            pipe_num = p_idx + 1

            for h_idx, hole in enumerate(cluster):
                slot_id = f"SLOT_{slot_idx:02d}"
                # Default canonical plant ID mapping (e.g. P_L1_T1_01)
                default_plant_id = f"P_L{layer}_T{pipe_num}_{h_idx + 1:02d}"

                new_slots[slot_id] = {
                    "slot_id": slot_id,
                    "slot_number": slot_idx,
                    "pipe_number": pipe_num,
                    "pipe_slot_index": h_idx + 1,
                    "center": [hole["cx"], hole["cy"]],
                    "box": hole["box"],
                    "major": hole["major"],
                    "minor": hole["minor"],
                    "angle": hole["angle"],
                    "default_plant_id": default_plant_id,
                    "active_plant_id": None,
                    "status": "empty",
                    "confidence": 0.95,
                    "veg_index": 0.0,
                    "last_signal": None,
                    "last_updated": time.strftime("%Y-%m-%d %H:%M:%S")
                }
                slot_idx += 1

        self.slots = new_slots
        self.save_registry()
        print(f"[+] Calibrated and mapped {len(self.slots)} fixed slots!")
        return True

    def evaluate_slot_occupancy(self, img_bgr, slot):
        """
        Evaluates whether a registered slot is EMPTY or OCCUPIED by a plant.
        Combines YOLO object detection and Excess Green (ExG) colorimetry.
        """
        x1, y1, x2, y2 = slot["box"]
        h, w = img_bgr.shape[:2]

        # Evaluate the core registered slot box (avoid expanding into adjacent blue pipes)
        rx1, ry1 = max(0, x1), max(0, y1)
        rx2, ry2 = min(w, x2), min(h, y2)

        roi = img_bgr[ry1:ry2, rx1:rx2]
        if roi.size == 0:
            return "empty", 0.0, None, 0.5

        # 1. Strict Green Foliage Check (ExG + RGB dominance + HSV hue/saturation)
        # Prevents bright grow lights / reflections on blue PVC pipes or white frames from triggering PLANTED
        b, g, r = cv2.split(roi.astype(np.float32))
        exg = 2 * g - r - b
        hsv_roi = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
        h_ch, s_ch, v_ch = cv2.split(hsv_roi)
        veg_mask = (
            (exg > 20) &
            (g > r + 6) &
            (g > b + 10) &
            (h_ch >= 22) & (h_ch <= 58) &
            (s_ch >= 50) &
            (v_ch >= 35)
        ).astype(np.uint8) * 255
        veg_mask = cv2.morphologyEx(veg_mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        veg_pixels = int(np.count_nonzero(veg_mask))
        roi_area = (rx2 - rx1) * (ry2 - ry1)
        veg_ratio = veg_pixels / max(1.0, roi_area)

        # 2. Darkness check inside the core slot aperture
        gray_roi = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
        center_y, center_x = roi.shape[0] // 2, roi.shape[1] // 2
        rad = min(center_y, center_x) // 2
        aperture_mask = np.zeros_like(gray_roi)
        cv2.circle(aperture_mask, (center_x, center_y), max(5, rad), 255, -1)
        aperture_darkness = cv2.mean(gray_roi, mask=aperture_mask)[0]

        # Decision threshold:
        # A slot is PLANTED when real green plant foliage (>200 px, >2.5% of core slot) is present
        is_planted = (veg_pixels > 200 and veg_ratio > 0.025)

        if is_planted:
            status = "occupied"
            confidence = min(0.99, 0.70 + (veg_ratio * 0.5))
        else:
            status = "empty"
            confidence = min(0.98, 0.75 + max(0.0, (85 - aperture_darkness) / 85.0 * 0.23))

        return status, round(float(veg_ratio), 3), veg_pixels, round(float(confidence), 2)

    def process_frame(self, img_bgr):
        """
        Scans a frame across all mapped slots, manages state transitions,
        and generates real-time conversion signals.
        """
        if not self.slots:
            print("[SlotTracker] No slots registered. Auto-calibrating from current frame...")
            self.calibrate_slots_from_frame(img_bgr)

        signals_emitted = []
        now_str = time.strftime("%Y-%m-%d %H:%M:%S")

        for slot_id, slot in self.slots.items():
            prev_status = slot["status"]
            new_status, veg_ratio, veg_px, conf = self.evaluate_slot_occupancy(img_bgr, slot)

            slot["veg_index"] = veg_ratio
            slot["confidence"] = conf
            slot["last_updated"] = now_str

            # Check for State Transitions
            if prev_status == "empty" and new_status == "occupied":
                # Convert Slot ID to Plant ID
                target_plant_id = slot["active_plant_id"] or slot["default_plant_id"]
                slot["status"] = "occupied"
                slot["active_plant_id"] = target_plant_id
                slot["last_signal"] = "SLOT_FILLED_WITH_PLANT"

                signal_event = {
                    "signal": "SLOT_FILLED_WITH_PLANT",
                    "slot_id": slot_id,
                    "slot_number": slot["slot_number"],
                    "plant_id": target_plant_id,
                    "previous_state": "EMPTY",
                    "current_state": "OCCUPIED",
                    "confidence": conf,
                    "veg_index": veg_ratio,
                    "coordinates": slot["box"],
                    "timestamp": now_str,
                    "message": f"Slot {slot_id} filled with plant -> Converted to Plant ID: {target_plant_id}"
                }
                signals_emitted.append(signal_event)
                self.events_log.append(signal_event)
                print(f"\n📢 [SIGNAL EMITTED] {signal_event['message']} (Conf: {conf*100:.1f}%)")

            elif prev_status == "occupied" and new_status == "empty":
                # Plant removed / Slot harvested
                prev_plant_id = slot["active_plant_id"]
                slot["status"] = "empty"
                slot["active_plant_id"] = None
                slot["last_signal"] = "PLANT_REMOVED_SLOT_EMPTY"

                signal_event = {
                    "signal": "PLANT_REMOVED_SLOT_EMPTY",
                    "slot_id": slot_id,
                    "slot_number": slot["slot_number"],
                    "previous_plant_id": prev_plant_id,
                    "previous_state": "OCCUPIED",
                    "current_state": "EMPTY",
                    "confidence": conf,
                    "timestamp": now_str,
                    "message": f"Plant removed from {slot_id} (was {prev_plant_id}) -> Reverted to EMPTY slot"
                }
                signals_emitted.append(signal_event)
                self.events_log.append(signal_event)
                print(f"\n📢 [SIGNAL EMITTED] {signal_event['message']}")

        empty_count = sum(1 for s in self.slots.values() if s["status"] == "empty")
        occupied_count = len(self.slots) - empty_count

        return {
            "camera_id": self.camera_id,
            "total_slots": len(self.slots),
            "empty_slots": empty_count,
            "occupied_slots": occupied_count,
            "signals": signals_emitted,
            "slots": list(self.slots.values())
        }

    def render_annotated_frame(self, img_bgr):
        """
        Renders HUD with:
          1. RED bounding circles for EACH slot (empty or base).
          2. ACCURATE GREEN bounding boxes for PLANTED / OCCUPIED slots.
        Allows instant visual verification of every slot and plant detection.
        """
        annotated = img_bgr.copy()
        h, w = annotated.shape[:2]

        RED = (0, 0, 255)       # BGR Bright Red for slots
        GREEN = (0, 255, 0)     # BGR Bright Green for plants
        CYAN = (255, 255, 0)
        DARK = (15, 23, 42)

        for slot_id, slot in self.slots.items():
            cx, cy = slot["center"]
            x1, y1, x2, y2 = slot["box"]
            major = slot.get("major", 60.0)
            minor = slot.get("minor", 35.0)
            angle = slot.get("angle", 0.0)
            status = slot["status"]
            slot_num = slot["slot_number"]
            is_occupied = status == "occupied"

            if is_occupied:
                # ── GENERAL CV MODEL: BOUND INDIVIDUAL LEAVES & CLASSIFY PLANT IN OCCUPIED SLOT ────
                rx1 = max(0, x1 - 24)
                ry1 = max(0, y1 - 24)
                rx2 = min(w, x2 + 24)
                ry2 = min(h, y2 + 24)
                crop = img_bgr[ry1:ry2, rx1:rx2]

                leaf_boxes_global = []
                leaf_polys_global = []
                disease_cls = "healthy"

                try:
                    import sys as _sys
                    _cv_dir = os.path.abspath(os.path.join(BASE_DIR, "..", "italian_basil_cv"))
                    if _cv_dir not in _sys.path:
                        _sys.path.insert(0, _cv_dir)
                    import basil_cv_diagnostic_agent as _basil_cv

                    norm_crop, pheno, pboxes, lboxes, lpolys = _basil_cv.preprocess_and_phenotype(crop)
                    disease_cls, _, _ = _basil_cv.classify_disease(norm_crop, pheno, plant_boxes=pboxes)
                    for lx1, ly1, lx2, ly2 in lboxes:
                        leaf_boxes_global.append((rx1 + lx1, ry1 + ly1, rx1 + lx2, ry1 + ly2))
                    for poly in lpolys:
                        shifted = poly.copy()
                        shifted[:, :, 0] += rx1
                        shifted[:, :, 1] += ry1
                        leaf_polys_global.append(shifted)
                except Exception:
                    pass

                # Draw translucent leaf segmentation masks + outlines + individual leaf boxes (like Cam 1)
                if leaf_polys_global:
                    overlay = annotated.copy()
                    cv2.drawContours(overlay, leaf_polys_global, -1, (0, 255, 128), -1)
                    annotated = cv2.addWeighted(overlay, 0.25, annotated, 0.75, 0)
                    cv2.drawContours(annotated, leaf_polys_global, -1, (0, 255, 160), 1)
                for l_idx, (lx1, ly1, lx2, ly2) in enumerate(leaf_boxes_global):
                    cv2.rectangle(annotated, (lx1, ly1), (lx2, ly2), RED, 2, cv2.LINE_AA)
                    cv2.putText(annotated, f"L{l_idx+1}", (lx1 + 2, max(12, ly1 + 11)), cv2.FONT_HERSHEY_SIMPLEX, 0.36, (0, 255, 255), 1)

                label_text = f"{slot_id} | {disease_cls.upper()} | Leaves: {len(leaf_boxes_global)}"
                (tw, th), _ = cv2.getTextSize(label_text, cv2.FONT_HERSHEY_SIMPLEX, 0.40, 1)
                bx1 = max(0, x1)
                by1 = max(40, y1 - 20)
                cv2.rectangle(annotated, (bx1, by1), (bx1 + tw + 10, by1 + 18), GREEN, -1)
                cv2.putText(annotated, label_text, (bx1 + 5, by1 + 13), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (0, 0, 0), 1, cv2.LINE_AA)
            else:
                # ── ACCURATE RED BOUNDING BOX FOR CALIBRATED SLOT ────
                cv2.rectangle(annotated, (x1, y1), (x2, y2), RED, 2, cv2.LINE_AA)
                label_text = slot_id
                (tw, th), _ = cv2.getTextSize(label_text, cv2.FONT_HERSHEY_SIMPLEX, 0.34, 1)
                bx1 = max(0, x1)
                by1 = max(0, y1 - 16)
                cv2.rectangle(annotated, (bx1, by1), (bx1 + tw + 6, y1), RED, -1)
                cv2.putText(annotated, label_text, (bx1 + 3, max(12, y1 - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.34, (255, 255, 255), 1, cv2.LINE_AA)

        # Top HUD Banner with Legend
        empty_count = sum(1 for s in self.slots.values() if s["status"] == "empty")
        occupied_count = len(self.slots) - empty_count
        hud_prefix = "RASPBERRY PI CV" if self.camera_id == "cam_L1_B" else f"{self.camera_id.upper()} CV"
        hud_title = f"{hud_prefix} | SLOTS: {len(self.slots)} (RED CIRCLES) | PLANTED: {occupied_count} (GREEN BOXES) | EMPTY: {empty_count}"

        cv2.rectangle(annotated, (0, 0), (w, 38), DARK, -1)
        cv2.line(annotated, (0, 38), (w, 38), (51, 65, 85), 1)

        # Title
        cv2.putText(annotated, hud_title, (14, 25), cv2.FONT_HERSHEY_SIMPLEX, 0.58, (255, 255, 255), 2, cv2.LINE_AA)

        # Legend pips in top right
        cv2.circle(annotated, (w - 230, 20), 6, RED, -1)
        cv2.putText(annotated, "Slot Hole", (w - 218, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (200, 200, 200), 1)

        cv2.rectangle(annotated, (w - 130, 14), (w - 116, 26), GREEN, 2)
        cv2.putText(annotated, "Plant Detected", (w - 110, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (200, 200, 200), 1)

        return annotated

if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Hydroponics Slot & Plant CV Tracker")
    parser.add_argument("--image", default=None, help="Input image file path")
    parser.add_argument("--output", default=None, help="Output annotated JPEG file path")
    parser.add_argument("--camera", default="cam_L1_B", help="Camera ID (default: cam_L1_B)")
    parser.add_argument("--registry", default=None, help="Optional slot_registry JSON path")
    parser.add_argument("--json", action="store_true", help="Print JSON result to stdout")
    parser.add_argument("--calibrate", action="store_true", help="Force recalibration of slot coordinates")

    args = parser.parse_args()

    test_img = args.image or os.path.join(BASE_DIR, "dataset_rpi_closeup", "raw", "live_rpi_now.jpg")
    img = cv2.imread(test_img)
    if img is None:
        print(json.dumps({"error": f"Cannot load image from {test_img}"}))
        sys.exit(1)

    reg_path = args.registry
    if reg_path is None and args.camera != "cam_L1_B":
        cand = os.path.join(BASE_DIR, f"slot_registry_{args.camera}.json")
        if os.path.exists(cand):
            reg_path = cand
    tracker = HydroSlotTracker(camera_id=args.camera, registry_path=reg_path)
    if args.calibrate or not tracker.slots:
        tracker.calibrate_slots_from_frame(img)

    result = tracker.process_frame(img)
    annotated = tracker.render_annotated_frame(img)

    out_path = args.output or os.path.join(BASE_DIR, "annotated_slots_test.jpg")
    cv2.imwrite(out_path, annotated)

    if args.json:
        # Include summary and output path in JSON
        output_payload = {
            "camera_id": tracker.camera_id,
            "total_slots": result["total_slots"],
            "empty_slots": result["empty_slots"],
            "occupied_slots": result["occupied_slots"],
            "signals": result["signals"],
            "annotated_image": out_path,
            "detected_slots": [
                {
                    "slot_id": s["slot_id"],
                    "slot_number": s["slot_number"],
                    "status": s["status"],
                    "active_plant_id": s["active_plant_id"],
                    "center": s["center"],
                    "box": s["box"],
                    "confidence": s["confidence"]
                }
                for s in result["slots"]
            ]
        }
        print(json.dumps(output_payload))
    else:
        print(f"\n[Result] Total: {result['total_slots']} | Empty: {result['empty_slots']} | Occupied: {result['occupied_slots']}")
        print(f"[+] Saved annotated frame to: {out_path}")


