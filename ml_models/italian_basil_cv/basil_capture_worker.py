"""
10-Minute Periodic Italian Basil Capture & PostgreSQL Dataset Worker
====================================================================
- Captures live frames from configured cameras (closeup / overhead).
- Runs strict OpenCV Italian Basil Quality Gatekeeper (verify_basil_image).
- Only 'perfect' Italian Basil images are saved to captured_dataset/ and flagged
  is_perfect_image = TRUE in PostgreSQL (basil_cv_captures).
- Imperfect/blurry/dark/non-basil images are logged with rejection_reason and excluded
  from model training.
- Runs continuous diagnostic inference and persists results to basil_cv_diagnostics.
"""

import os
import sys
import json
import time
import urllib.request
from pathlib import Path
from datetime import datetime, timezone
import cv2
import numpy as np
import psycopg2

BASE_DIR = Path(__file__).resolve().parent
CAPTURE_DIR = BASE_DIR / "captured_dataset"
CAPTURE_DIR.mkdir(parents=True, exist_ok=True)
DB_URL = os.getenv("DIGITAL_TWIN_DB_URL", "postgresql://postgres:postgres@127.0.0.1:5432/Digital_twin")

from fetch_verified_basil_dataset import verify_basil_image
from basil_cv_diagnostic_agent import run_diagnosis


def fetch_frame(url: str) -> np.ndarray | None:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "BioCircaCapture/1.0"})
        with urllib.request.urlopen(req, timeout=4) as resp:
            if resp.status == 200:
                arr = np.frombuffer(resp.read(), dtype=np.uint8)
                return cv2.imdecode(arr, cv2.IMREAD_COLOR)
    except Exception:
        return None
    return None


def capture_and_log(camera_id: str, frame_url: str, run_diag: bool = True) -> dict:
    img = fetch_frame(frame_url)
    if img is None:
        return {"camera_id": camera_id, "captured": False, "reason": f"Camera feed unreachable at {frame_url}"}

    h, w = img.shape[:2]
    qc = verify_basil_image(img)
    is_perfect = bool(qc.get("is_perfect", False))
    ts_tag = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")

    saved_path = ""
    diag_result = None

    if is_perfect:
        out_file = CAPTURE_DIR / f"{camera_id}_{ts_tag}.jpg"
        cv2.imwrite(str(out_file), img)
        saved_path = str(out_file)
        if run_diag:
            diag_result = run_diagnosis(saved_path, camera_id=camera_id)
    else:
        # Save temporarily for diagnostic check if needed, but mark is_perfect_image=FALSE
        tmp_file = BASE_DIR / f"_tmp_{camera_id}.jpg"
        cv2.imwrite(str(tmp_file), img)
        if run_diag:
            diag_result = run_diagnosis(str(tmp_file), camera_id=camera_id)
        try:
            tmp_file.unlink()
        except Exception:
            pass

    plant_count = diag_result.get("phenotyping", {}).get("plant_count", 0) if diag_result else 0
    leaf_count = diag_result.get("phenotyping", {}).get("leaf_count", 0) if diag_result else 0

    # Persist to PostgreSQL
    try:
        conn = psycopg2.connect(DB_URL, connect_timeout=3)
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO basil_cv_captures
            (camera_id, image_path, width, height, blur_score, brightness, green_ratio,
             is_verified_basil, is_perfect_image, rejection_reason, plant_count, leaf_count, metadata)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (
                camera_id,
                saved_path or "rejected_not_saved",
                w,
                h,
                qc.get("blur_score"),
                qc.get("brightness"),
                qc.get("foliar_ratio"),
                is_perfect,
                is_perfect,
                None if is_perfect else qc.get("reason"),
                plant_count,
                leaf_count,
                json.dumps({"source_url": frame_url}),
            ),
        )
        capture_id = cur.fetchone()[0]

        if diag_result and "disease_class" in diag_result:
            s = diag_result.get("sensors", {})
            ag = diag_result.get("diagnostic_agent", {})
            ph = diag_result.get("phenotyping", {})
            cur.execute(
                """
                INSERT INTO basil_cv_diagnostics
                (camera_id, slot_number, plant_id, disease_class, confidence, model_used,
                 yellow_leaf_pct, black_spot_pct, leaf_area_px, tds_value, turbidity_value,
                 water_temp_value, sensor_uncertainty, root_cause, recommendation)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    camera_id,
                    diag_result.get("slot_number"),
                    None,
                    diag_result["disease_class"],
                    diag_result["confidence"],
                    diag_result["model_used"],
                    ph.get("yellow_leaf_pct", 0),
                    ph.get("black_spot_pct", 0),
                    ph.get("leaf_area_px", 0),
                    s.get("tds_latest"),
                    s.get("turbidity_latest"),
                    s.get("water_temp_latest"),
                    ag.get("sensor_uncertainty", 0),
                    ag.get("root_cause"),
                    ag.get("recommendation"),
                ),
            )
        conn.commit()
        cur.close()
        conn.close()
    except Exception as e:
        return {"camera_id": camera_id, "captured": True, "is_perfect": is_perfect, "db_error": str(e), "diagnosis": diag_result}

    return {
        "camera_id": camera_id,
        "captured": True,
        "capture_id": capture_id,
        "is_perfect_image": is_perfect,
        "quality": qc,
        "saved_path": saved_path,
        "diagnosis": diag_result,
    }


if __name__ == "__main__":
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument("--camera", default="cam_L1_A")
    p.add_argument("--url", default="http://127.0.0.1:8088/frame")
    args = p.parse_args()
    res = capture_and_log(args.camera, args.url)
    print(json.dumps(res, indent=2))
