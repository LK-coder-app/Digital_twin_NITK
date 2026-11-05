#!/usr/bin/env python3
"""
Multi-Crop YOLOv8-Nano Fine-Tuning & ONNX Exporter
===================================================
Fine-tunes YOLOv8-Nano on the 22-class Hydroponic Multi-Crop Phenotyping Dataset:
  - 5 Crops: Coriander, Lettuce, Basil, Spinach, Tomato
  - Conditions: Healthy, Chlorosis, Necrosis
  - Diseases: Powdery Mildew, Downy Mildew, Bacterial Leaf Spot, Blossom End Rot, Chilling Shock
  - Infrastructure: PVC Pipes, Empty Net Pots, Algae Biofilm
"""

import argparse
import os
import sys

def main():
    parser = argparse.ArgumentParser(description="Fine-tune YOLOv8 for Multi-Crop Hydroponics")
    parser.add_argument("--epochs", type=int, default=30, help="Number of training epochs")
    parser.add_argument("--batch", type=int, default=16, help="Batch size")
    parser.add_argument("--imgsz", type=int, default=640, help="Image resolution")
    parser.add_argument("--model", type=str, default="yolov8n.pt", help="Base model weights")
    parser.add_argument("--resume", action="store_true", help="Resume training from checkpoint")
    args = parser.parse_args()

    try:
        from ultralytics import YOLO
        import torch
        # Configure high-parallelism multi-threading on CPU
        torch.set_num_threads(14)
    except ImportError:
        print("[ERROR] Ultralytics required. Run inside .venv environment.")
        sys.exit(1)

    base_dir = os.path.dirname(os.path.abspath(__file__))
    data_yaml = os.path.join(base_dir, "data_multicrop.yaml")

    last_pt = os.path.join(base_dir, "runs", "multicrop_detector", "weights", "last.pt")
    if args.resume and os.path.exists(last_pt):
        print(f"[INFO] Resuming training from checkpoint: {last_pt}")
        model = YOLO(last_pt)
        results = model.train(resume=True)
    else:
        # Load base model
        model = YOLO(args.model)
        results = model.train(
            data=data_yaml,
            epochs=args.epochs,
            batch=args.batch,
            imgsz=args.imgsz,
            cos_lr=True,
            box=8.5,
            cls=1.5,
            dfl=1.8,
            patience=15,
            workers=8,
            save=True,
            plots=True,
            project=os.path.join(base_dir, "runs"),
            name="multicrop_detector",
            exist_ok=True,
            verbose=True
        )

    # 3. Locate best checkpoint
    best_weights = os.path.join(base_dir, "runs", "multicrop_detector", "weights", "best.pt")
    if hasattr(model, "trainer") and model.trainer and hasattr(model.trainer, "best") and os.path.exists(str(model.trainer.best)):
        best_weights = str(model.trainer.best)

    # 4. Export to optimized ONNX for Edge & Backend deployment
    export_target = os.path.join(base_dir, "yolov8n-multicrop-hydro.onnx")
    print("\n" + "=" * 70)
    print(f"[INFO] Exporting fine-tuned model to ONNX: {export_target}")
    
    if os.path.exists(best_weights):
        best_model = YOLO(best_weights)
        onnx_file = best_model.export(
            format="onnx",
            imgsz=args.imgsz,
            dynamic=False,
            simplify=True,
            opset=12
        )
        # Move or rename if necessary
        if onnx_file != export_target and os.path.exists(onnx_file):
            import shutil
            shutil.copyfile(onnx_file, export_target)
            print(f"[SUCCESS] Multi-Crop ONNX model saved to: {export_target}")
    else:
        model.export(format="onnx", imgsz=args.imgsz, opset=12)

    print("=" * 70)
    print("  FINE-TUNING & ONNX EXPORT COMPLETE!")
    print("=" * 70)

if __name__ == "__main__":
    main()
