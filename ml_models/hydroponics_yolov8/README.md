# Smart Hydroponics — 2-Stage Hybrid CV Pipeline Toolkit
==============================================================

This directory contains the complete training, dataset generation, and ONNX deployment toolkit for the **2-Stage Hybrid Computer Vision Engine** running on the Raspberry Pi 5.

## Why the 2-Stage Hybrid Architecture?
Classical computer vision alone (Excess Green Index, HSV color thresholding) triggers false alarms when the hydroponic rig has no plants (e.g. reflections on wet PVC pipes or dark shadows).

The **2-Stage Hybrid Pipeline** solves this:
1. **Stage 1 (Deep Learning Object Detector — YOLOv8-Nano):**
   - High-speed object detection running locally on the Raspberry Pi 5 CPU via OpenCV DNN.
   - Detects actual lettuce heads and explicitly detects empty net pots (`empty_pot`).
   - If confidence $< 0.45$ or only empty pots exist $\implies$ **0 Plants Detected (Standby)**, completely eliminating ghost plants.
2. **Stage 2 (Foliar Phenotyping Metrics — Bio-Index Engine):**
   - Computes ExG chlorophyll density, leaf area index, chlorosis %, and necrosis % **strictly within the bounding box of confirmed plants**.

---

## Target Classes
| Class ID | Label | Description |
| :--- | :--- | :--- |
| `0` | `healthy_lettuce` | Normal green foliar rosette with high ExG index |
| `1` | `chlorosis_lettuce` | Interveinal foliar yellowing (Nitrogen/Iron/Magnesium deficiency) |
| `2` | `necrosis_lettuce` | Tipburn lesion or necrotic tissue death (Calcium deficiency) |
| `3` | `empty_pot` | Empty net pot / bare rockwool substrate (**Crucial negative class**) |

---

## Training Options

### Option A: 1-Click Training in Google Colab (Fastest & Free GPU)
1. Open Google Colab: [https://colab.research.google.com](https://colab.research.google.com)
2. Upload `Train_Hydroponics_YOLOv8.ipynb`.
3. Select **Runtime > Change runtime type > T4 GPU**.
4. Click **Run All**. It trains the model in ~8–12 minutes and automatically downloads `yolov8n-hydroponics.onnx` to your computer!

### Option B: Local Training
```bash
cd ml_models/hydroponics_yolov8

# 1. Generate or supplement the dataset
python3 generate_dataset.py

# 2. Train YOLOv8-Nano (requires 'pip install ultralytics')
python3 train.py --epochs 50 --batch 16 --imgsz 640
```

---

## Deploying to Raspberry Pi 5
Once you have `best.onnx` (or `yolov8n-hydroponics.onnx`):
```bash
# Copy model to Raspberry Pi 5
scp yolov8n-hydroponics.onnx hydroponics@192.168.0.44:/opt/smart-hydroponics-rpi/models/

# Restart the CV node service on the Pi
ssh hydroponics@192.168.0.44 "echo 123456 | sudo -S systemctl restart smart-hydroponics-cv.service"
```
The Raspberry Pi 5 node automatically detects the ONNX file and switches to full Deep Learning Stage 1 detection!
