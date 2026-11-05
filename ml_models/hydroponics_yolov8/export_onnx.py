#!/usr/bin/env python3
"""
ONNX Model Verification & Benchmark Tool for Raspberry Pi 5
===========================================================
Tests loading and running an exported ONNX model with OpenCV DNN
and outputs inference latency in milliseconds and FPS.
"""

import argparse
import time
import numpy as np

try:
    import cv2
except ImportError:
    import sys
    print("OpenCV required. Install: pip install opencv-python numpy")
    sys.exit(1)


def benchmark_onnx(model_path: str, imgsz: int = 640, num_runs: int = 20):
    print("=" * 60)
    print(f"Benchmarking ONNX Model: {model_path}")
    print(f"Input size: {imgsz}x{imgsz} | Iterations: {num_runs}")
    print("=" * 60)

    # 1. Load ONNX via OpenCV DNN
    net = cv2.dnn.readNetFromONNX(model_path)
    net.setPreferableBackend(cv2.dnn.DNN_BACKEND_OPENCV)
    net.setPreferableTarget(cv2.dnn.DNN_TARGET_CPU)

    # 2. Warm up
    dummy_input = np.random.randint(0, 255, (imgsz, imgsz, 3), dtype=np.uint8)
    blob = cv2.dnn.blobFromImage(dummy_input, 1/255.0, (imgsz, imgsz), swapRB=True, crop=False)
    net.setInput(blob)
    _ = net.forward()

    # 3. Timed runs
    latencies = []
    for i in range(num_runs):
        start = time.perf_counter()
        net.setInput(blob)
        _ = net.forward()
        dur = (time.perf_counter() - start) * 1000.0
        latencies.append(dur)

    avg_ms = np.mean(latencies)
    std_ms = np.std(latencies)
    fps = 1000.0 / avg_ms

    print(f"Average Inference Latency: {avg_ms:.2f} ms ± {std_ms:.2f} ms")
    print(f"Inference Throughput:      {fps:.1f} FPS")
    print("=" * 60)


if __name__ == "__main__":
    import sys
    model_path = sys.argv[1] if len(sys.argv) > 1 else "yolov8n-hydroponics.onnx"
    benchmark_onnx(model_path)
