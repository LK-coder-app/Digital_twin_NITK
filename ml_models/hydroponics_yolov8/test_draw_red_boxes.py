import cv2
import json
from pathlib import Path

reg_path = Path(r'E:\Digital_Twin\Digital_twin_dev\ml_models\hydroponics_yolov8\slot_registry.json')
with open(reg_path) as f:
    reg = json.load(f)

img_path = Path(r'E:\Digital_Twin\camera_screenshot_for_slot_marking.jpg')
img = cv2.imread(str(img_path))
h, w = img.shape[:2]

RED = (0, 0, 255)
GREEN = (0, 255, 0)
DARK = (15, 23, 42)

for slot_id, slot in reg['slots'].items():
    x1, y1, x2, y2 = slot['box']
    cx, cy = slot['center']
    is_occupied = slot.get('status') == 'occupied'

    if is_occupied:
        plant_id = slot.get('active_plant_id') or slot.get('default_plant_id') or 'PLANT'
        cv2.rectangle(img, (x1, y1), (x2, y2), GREEN, 2, cv2.LINE_AA)
        label_text = f"{slot_id} -> {plant_id}"
        (tw, th), _ = cv2.getTextSize(label_text, cv2.FONT_HERSHEY_SIMPLEX, 0.38, 1)
        cv2.rectangle(img, (x1, max(0, y1 - 18)), (x1 + tw + 6, y1), GREEN, -1)
        cv2.putText(img, label_text, (x1 + 3, max(12, y1 - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (0, 0, 0), 1, cv2.LINE_AA)
    else:
        # RED BOUNDING BOX FOR CALIBRATED SLOT
        cv2.rectangle(img, (x1, y1), (x2, y2), RED, 2, cv2.LINE_AA)
        label_text = slot_id
        (tw, th), _ = cv2.getTextSize(label_text, cv2.FONT_HERSHEY_SIMPLEX, 0.34, 1)
        cv2.rectangle(img, (x1, max(0, y1 - 16)), (x1 + tw + 6, y1), RED, -1)
        cv2.putText(img, label_text, (x1 + 3, max(12, y1 - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.34, (255, 255, 255), 1, cv2.LINE_AA)

# Top HUD Banner
cv2.rectangle(img, (0, 0), (w, 36), DARK, -1)
cv2.line(img, (0, 36), (w, 36), (51, 65, 85), 1)
cv2.putText(img, f"RASPBERRY PI CV | {len(reg['slots'])} SLOTS BOUNDED (RED) | 0 PLANTS (GREEN) | CALIBRATED", (14, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.50, (255, 255, 255), 2, cv2.LINE_AA)

out_test = Path(r'E:\Digital_Twin\Digital_twin_dev\ml_models\hydroponics_yolov8\annotated_slots_test.jpg')
cv2.imwrite(str(out_test), img)

# Also save to frontend / artifacts for verification
artifact_out = Path(r'C:\Users\marve\.gemini\antigravity\brain\4f344aa3-29b5-42d7-8f90-46ba2ac00172\slots_red_bounding_boxes.jpg')
cv2.imwrite(str(artifact_out), img)
print("Saved red bounding boxes test image to:", out_test)

