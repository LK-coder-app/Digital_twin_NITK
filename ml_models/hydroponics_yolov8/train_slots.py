#!/usr/bin/env python3
"""
Fine-Tune YOLOv8-Nano on Hydroponic Slot & Plant Detection
==========================================================
Detects:
  0: empty_slot
  1: plant
  2: pipe
"""

import os
import sys
from ultralytics import YOLO

def main():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    data_yaml = os.path.join(base_dir, "data_slots.yaml")
    weights = os.path.join(base_dir, "yolov8n.pt")

    print("=" * 65)
    print("  HYDRO-TWIN — FINE-TUNING YOLOv8-NANO FOR SLOT & PLANT DETECTION")
    print("=" * 65)
    print(f"Dataset config: {data_yaml}")
    print(f"Base model:     {weights}")
    print("=" * 65)

    model = YOLO(weights)

    # Train for 15 epochs (fast, highly accurate on transfer learning)
    results = model.train(
        data=data_yaml,
        epochs=15,
        batch=16,
        imgsz=640,
        patience=10,
        save=True,
        project=os.path.join(base_dir, "runs"),
        name="slot_plant_detector",
        exist_ok=True,
        verbose=True
    )

    best_weights = os.path.join(base_dir, "runs", "slot_plant_detector", "weights", "best.pt")
    final_target = os.path.join(base_dir, "yolov8n-slot-detector.pt")

    if os.path.exists(best_weights):
        import shutil
        shutil.copyfile(best_weights, final_target)
        print(f"\n[+] Saved fine-tuned model to: {final_target}")

        best_model = YOLO(final_target)
        onnx_file = best_model.export(format="onnx", imgsz=640, opset=12, simplify=True)
        print(f"[+] Exported ONNX to: {onnx_file}")
    else:
        print("[!] best.pt not found, saving current weights")
        model.save(final_target)

    print("\n[SUCCESS] Fine-tuning complete!")

if __name__ == "__main__":
    main()

