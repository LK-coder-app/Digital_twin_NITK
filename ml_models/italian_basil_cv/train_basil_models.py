"""
Italian Basil Multi-Model CV Training Pipeline
==============================================
Trains and exports to PyTorch (.pt/.pth) and ONNX (.onnx):
1. YOLOv8n Object Detection: basil_plant & basil_leaf bounding boxes
2. YOLOv8n-Seg Segmentation: individual Italian basil leaf masks
3. EfficientNet-B0 Disease Classifier: healthy, yellow_leaf, black_spots, dying
4. MobileNetV3-Small Lightweight Classifier: edge-optimized alternative
"""

import os
import json
import time
from pathlib import Path
import torch
import torch.nn as nn
import torch.optim as optim
from torch.utils.data import DataLoader
from torchvision import datasets, transforms, models
from ultralytics import YOLO

BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "weights"
MODELS_DIR.mkdir(parents=True, exist_ok=True)
DISEASE_DIR = BASE_DIR / "dataset_basil_disease"
CLASSES = ["black_spots", "dying", "healthy", "yellow_leaf"]  # alphabetical for ImageFolder


def train_classifier(arch: str, epochs: int = 8, batch_size: int = 8):
    print(f"\n[TRAIN-{arch.upper()}] Starting training on Italian Basil disease classes...")
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    train_tf = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.RandomHorizontalFlip(),
        transforms.RandomVerticalFlip(),
        transforms.RandomRotation(20),
        transforms.ColorJitter(brightness=0.12, contrast=0.12),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    val_tf = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])

    train_ds = datasets.ImageFolder(DISEASE_DIR / "train", transform=train_tf)
    val_ds = datasets.ImageFolder(DISEASE_DIR / "val", transform=val_tf)
    train_loader = DataLoader(train_ds, batch_size=batch_size, shuffle=True)
    val_loader = DataLoader(val_ds, batch_size=batch_size, shuffle=False)

    num_classes = len(train_ds.classes)
    if arch == "efficientnet_b0":
        model = models.efficientnet_b0(weights=models.EfficientNet_B0_Weights.DEFAULT)
        model.classifier[1] = nn.Linear(model.classifier[1].in_features, num_classes)
    elif arch == "mobilenet_v3":
        model = models.mobilenet_v3_small(weights=models.MobileNet_V3_Small_Weights.DEFAULT)
        model.classifier[3] = nn.Linear(model.classifier[3].in_features, num_classes)
    else:
        raise ValueError(f"Unsupported architecture: {arch}")

    model = model.to(device)
    criterion = nn.CrossEntropyLoss()
    optimizer = optim.AdamW(model.parameters(), lr=3e-4, weight_decay=1e-4)

    best_acc = 0.0
    pth_path = MODELS_DIR / f"{arch}_basil_disease.pth"

    for epoch in range(epochs):
        model.train()
        running_loss = 0.0
        for imgs, labels in train_loader:
            imgs, labels = imgs.to(device), labels.to(device)
            optimizer.zero_grad()
            out = model(imgs)
            loss = criterion(out, labels)
            loss.backward()
            optimizer.step()
            running_loss += loss.item()

        model.eval()
        correct, total = 0, 0
        with torch.no_grad():
            for imgs, labels in val_loader:
                imgs, labels = imgs.to(device), labels.to(device)
                preds = model(imgs).argmax(dim=1)
                correct += int((preds == labels).sum().item())
                total += len(labels)
        val_acc = correct / max(1, total)
        print(f"  Epoch {epoch+1}/{epochs} | loss={running_loss/max(1,len(train_loader)):.4f} | val_acc={val_acc:.3f}")
        if val_acc >= best_acc:
            best_acc = val_acc
            torch.save({
                "model_state": model.state_dict(),
                "classes": train_ds.classes,
                "arch": arch,
                "val_acc": best_acc,
            }, pth_path)

    # Export to ONNX
    onnx_path = MODELS_DIR / f"{arch}_basil_disease.onnx"
    model.eval()
    dummy = torch.randn(1, 3, 224, 224, device=device)
    try:
        torch.onnx.export(
            model, dummy, str(onnx_path),
            input_names=["input"], output_names=["logits"],
            opset_version=14
        )
        print(f"[TRAIN-{arch.upper()}] Saved PTH ({pth_path.name}) & ONNX ({onnx_path.name}), best_val_acc={best_acc:.3f}")
    except Exception as e:
        print(f"[WARN] ONNX export for {arch}: {e}")

    return {"arch": arch, "best_val_acc": round(best_acc, 4), "classes": train_ds.classes, "pth": str(pth_path), "onnx": str(onnx_path)}


def train_yolo_models(epochs: int = 30):
    results = {}
    base_det_pt = Path(r"E:\Digital_Twin\Digital_twin_dev\yolov8n.pt")
    det_init = str(base_det_pt) if base_det_pt.exists() else "yolov8n.pt"

    print(f"\n[TRAIN-YOLO-DET] Training YOLOv8n Italian Basil Plant & Leaf Detector ({epochs} epochs)...")
    det_model = YOLO(det_init)
    det_res = det_model.train(
        data=str(BASE_DIR / "basil_detect.yaml"),
        epochs=epochs,
        imgsz=416,
        batch=8,
        patience=12,
        project=str(BASE_DIR / "runs"),
        name="basil_detect",
        exist_ok=True,
        verbose=False,
    )
    best_det = BASE_DIR / "runs" / "basil_detect" / "weights" / "best.pt"
    plant_metrics = {}
    leaf_det_metrics = {}
    if best_det.exists():
        target_det = MODELS_DIR / "yolov8n-basil-detect.pt"
        target_det.write_bytes(best_det.read_bytes())
        val_det = YOLO(str(target_det)).val(data=str(BASE_DIR / "basil_detect.yaml"), imgsz=416, verbose=False)
        try:
            # Class 0: basil_plant, Class 1: basil_leaf
            p0, r0, ap50_0, ap_0 = val_det.box.class_result(0)
            p1, r1, ap50_1, ap_1 = val_det.box.class_result(1)
            plant_metrics = {
                "precision": round(float(p0), 4),
                "recall": round(float(r0), 4),
                "mAP50": round(float(ap50_0), 4),
                "mAP50_95": round(float(ap_0), 4),
            }
            leaf_det_metrics = {
                "box_precision": round(float(p1), 4),
                "box_recall": round(float(r1), 4),
                "box_mAP50": round(float(ap50_1), 4),
                "box_mAP50_95": round(float(ap_1), 4),
            }
        except Exception as e:
            print(f"[WARN] Per-class det metrics extraction: {e}")
        try:
            YOLO(str(target_det)).export(format="onnx", imgsz=416)
        except Exception as e:
            print(f"[WARN] YOLO-det ONNX export: {e}")
        results["yolo_detect"] = str(target_det)

    print(f"\n[TRAIN-YOLO-SEG] Training YOLOv8n-Seg Italian Basil Individual Leaf Segmentation ({epochs} epochs)...")
    seg_model = YOLO("yolov8n-seg.pt")
    seg_model.train(
        data=str(BASE_DIR / "basil_seg.yaml"),
        epochs=epochs,
        imgsz=416,
        batch=8,
        patience=12,
        project=str(BASE_DIR / "runs"),
        name="basil_seg",
        exist_ok=True,
        verbose=False,
    )
    best_seg = BASE_DIR / "runs" / "basil_seg" / "weights" / "best.pt"
    leaf_seg_metrics = {}
    if best_seg.exists():
        target_seg = MODELS_DIR / "yolov8n-basil-seg.pt"
        target_seg.write_bytes(best_seg.read_bytes())
        val_seg = YOLO(str(target_seg)).val(data=str(BASE_DIR / "basil_seg.yaml"), imgsz=416, verbose=False)
        try:
            leaf_seg_metrics = {
                "mask_precision": round(float(val_seg.seg.mp), 4),
                "mask_recall": round(float(val_seg.seg.mr), 4),
                "mask_mAP50": round(float(val_seg.seg.map50), 4),
                "mask_mAP50_95": round(float(val_seg.seg.map), 4),
            }
        except Exception as e:
            print(f"[WARN] Seg metrics extraction: {e}")
        try:
            YOLO(str(target_seg)).export(format="onnx", imgsz=416)
        except Exception as e:
            print(f"[WARN] YOLO-seg ONNX export: {e}")
        results["yolo_seg"] = str(target_seg)

    results["plant_detection_accuracy"] = plant_metrics
    results["leaf_detection_and_segmentation_accuracy"] = {**leaf_det_metrics, **leaf_seg_metrics}
    return results


def main():
    t0 = time.time()
    metrics = {"trained_at": time.strftime("%Y-%m-%d %H:%M:%S"), "species": "Ocimum basilicum (Italian Basil)"}
    eff = train_classifier("efficientnet_b0", epochs=12)
    mob = train_classifier("mobilenet_v3", epochs=12)
    yolo_res = train_yolo_models(epochs=25)

    metrics["efficientnet_b0"] = eff
    metrics["mobilenet_v3"] = mob
    metrics["yolo"] = yolo_res
    metrics["separate_accuracy_summary"] = {
        "1_plant_detection": yolo_res.get("plant_detection_accuracy", {}),
        "2_leaf_detection_and_segmentation": yolo_res.get("leaf_detection_and_segmentation_accuracy", {}),
        "3_disease_classification": {
            "efficientnet_b0_val_acc": eff.get("best_val_acc"),
            "mobilenet_v3_val_acc": mob.get("best_val_acc"),
            "classes": eff.get("classes"),
        },
    }
    metrics["elapsed_sec"] = round(time.time() - t0, 1)

    with open(BASE_DIR / "training_metrics.json", "w") as f:
        json.dump(metrics, f, indent=2)
    print("\n[TRAINING COMPLETE] Metrics saved to training_metrics.json")
    print(json.dumps(metrics["separate_accuracy_summary"], indent=2))


if __name__ == "__main__":
    main()
