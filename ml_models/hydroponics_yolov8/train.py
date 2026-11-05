#!/usr/bin/env python3
"""
YOLOv8-Nano Training & ONNX Export Script for Smart Hydroponics
==============================================================
Trains YOLOv8n detector on the 4 hydroponic phenotyping classes:
  0: healthy_lettuce
  1: chlorosis_lettuce
  2: necrosis_lettuce
  3: empty_pot

Exports directly to ONNX format ready for Raspberry Pi 5 deployment.
"""

import argparse
import os
import sys

def main():
    parser = argparse.ArgumentParser(description="Train YOLOv8-Nano for Hydroponics Edge CV")
    parser.add_argument("--epochs", type=int, default=50, help="Number of training epochs")
    parser.add_argument("--batch", type=int, default=16, help="Batch size")
    parser.add_argument("--imgsz", type=int, default=640, help="Image resolution")
    parser.add_argument("--model", type=str, default="yolov8n.pt", help="Pretrained weights")
    args = parser.parse_args()

    try:
        from ultralytics import YOLO
    except ImportError:
        print("[ERROR] Ultralytics is required. Install via:")
        print("  pip install ultralytics")
        sys.exit(1)

    base_dir = os.path.dirname(os.path.abspath(__file__))
    data_yaml = os.path.join(base_dir, "data.yaml")

    print("=" * 65)
    print("  NITK SMART HYDROPONICS — STAGE 1 YOLOv8-NANO TRAINING")
    print("=" * 65)
    print(f"Data config: {data_yaml}")
    print(f"Base model:  {args.model}")
    print(f"Epochs:      {args.epochs}")
    print(f"Batch size:  {args.batch}")
    print(f"Image size:  {args.imgsz}")
    print("=" * 65)

    # 1. Load pretrained YOLOv8-Nano
    model = YOLO(args.model)

    # 2. Train model
    results = model.train(
        data=data_yaml,
        epochs=args.epochs,
        batch=args.batch,
        imgsz=args.imgsz,
        patience=15,
        save=True,
        project=os.path.join(base_dir, "runs"),
        name="hydro_detector",
        exist_ok=True,
        verbose=True
    )

    # 3. Export to optimized ONNX for Raspberry Pi 5
    best_weights = os.path.join(base_dir, "runs", "hydro_detector", "weights", "best.pt")
    if hasattr(model, "trainer") and model.trainer and hasattr(model.trainer, "best") and os.path.exists(str(model.trainer.best)):
        best_weights = str(model.trainer.best)

    if os.path.exists(best_weights):
        print(f"\n[INFO] Loading best trained model from: {best_weights}")
        best_model = YOLO(best_weights)
        onnx_path = best_model.export(
            format="onnx",
            imgsz=args.imgsz,
            dynamic=False,
            simplify=True,
            opset=12
        )
        print(f"[SUCCESS] Exported ONNX model to: {onnx_path}")
        print(f"[INFO] Deploy this ONNX file to Raspberry Pi 5 at:")
        print("  /opt/smart-hydroponics-rpi/models/yolov8n-hydroponics.onnx")
    else:
        print(f"[WARN] {best_weights} not found, exporting current weights")
        model.export(format="onnx", imgsz=args.imgsz, opset=12)

    print("=" * 65)


if __name__ == "__main__":
    main()
