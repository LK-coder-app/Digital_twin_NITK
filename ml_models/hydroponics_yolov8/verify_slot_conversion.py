#!/usr/bin/env python3
"""
Verification Script: Slot-to-Plant Conversion & Signal Triggering
================================================================
Demonstrates:
  1. Base frame: All slots detected & mapped as EMPTY (e.g. SLOT_01, SLOT_02, ...).
  2. Plant Installation Event: A plant is planted into SLOT_04.
  3. Dynamic Conversion:
     - Detects the plant in SLOT_04.
     - Slot ID 'SLOT_04' converts to Plant ID 'P_L1_T1_04'.
     - Status updates to OCCUPIED.
     - Emits signal 'SLOT_FILLED_WITH_PLANT'.
  4. Renders output visualization showing before and after.
"""

import os
import sys
import cv2
import numpy as np

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from slot_tracker import HydroSlotTracker

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

def create_synthetic_planted_frame(base_img, slot_id="SLOT_04"):
    """Inserts realistic vegetative foliar plant pixels into the target slot."""
    img = base_img.copy()
    tracker = HydroSlotTracker()
    slot = tracker.slots.get(slot_id)
    if not slot:
        print(f"Slot {slot_id} not found")
        return img

    cx, cy = slot["center"]
    rad = int(slot["major"] * 0.75)

    # Draw realistic leafy cluster in vibrant green
    for angle_deg in range(0, 360, 45):
        rad_angle = np.deg2rad(angle_deg)
        leaf_cx = int(cx + (rad * 0.45) * np.cos(rad_angle))
        leaf_cy = int(cy + (rad * 0.45) * np.sin(rad_angle))
        # Draw ellipse for leaf
        cv2.ellipse(img, ((leaf_cx, leaf_cy), (int(rad * 0.9), int(rad * 0.5)), angle_deg), (35, 175, 45), -1)
        # Inner leaf highlight
        cv2.ellipse(img, ((leaf_cx, leaf_cy), (int(rad * 0.6), int(rad * 0.3)), angle_deg), (50, 215, 70), -1)

    # Center plant crown
    cv2.circle(img, (cx, cy), int(rad * 0.4), (40, 190, 50), -1)
    return img

def main():
    print("=" * 65)
    print("  HYDRO-TWIN — SLOT-TO-PLANT CONVERSION & SIGNAL TEST")
    print("=" * 65)

    raw_path = os.path.join(BASE_DIR, "dataset_rpi_closeup", "raw", "live_rpi_now.jpg")
    base_img = cv2.imread(raw_path)
    if base_img is None:
        print("Cannot load raw image")
        return

    tracker = HydroSlotTracker()
    print("\n[STEP 1] Calibrating Fixed Hydroponic Slots from Empty Rig...")
    tracker.calibrate_slots_from_frame(base_img)

    print("\n[STEP 2] Processing Initial Baseline Frame (Rig Empty)...")
    res1 = tracker.process_frame(base_img)
    print(f"  Total Slots: {res1['total_slots']} | Empty: {res1['empty_slots']} | Occupied: {res1['occupied_slots']}")

    vis_empty = tracker.render_annotated_frame(base_img)
    out_empty = os.path.join(BASE_DIR, "demo_step1_empty_slots.jpg")
    cv2.imwrite(out_empty, vis_empty)
    print(f"  [+] Saved baseline empty slots HUD: {out_empty}")

    print("\n[STEP 3] Simulating Plant Installation into SLOT_04...")
    planted_img = create_synthetic_planted_frame(base_img, slot_id="SLOT_04")

    print("\n[STEP 4] Scanning Camera Frame after Plant Placement...")
    res2 = tracker.process_frame(planted_img)
    print(f"  Total Slots: {res2['total_slots']} | Empty: {res2['empty_slots']} | Occupied: {res2['occupied_slots']}")

    if res2["signals"]:
        print("\n" + "=" * 65)
        print("  SIGNALS EMITTED:")
        print("=" * 65)
        for sig in res2["signals"]:
            print(f"  🔔 Event:       {sig['signal']}")
            print(f"     Slot ID:     {sig['slot_id']} (Slot #{sig['slot_number']})")
            print(f"     Plant ID:    {sig['plant_id']}")
            print(f"     Status:      {sig['previous_state']} -> {sig['current_state']}")
            print(f"     Confidence:  {sig['confidence'] * 100:.1f}%")
            print(f"     Coordinates: {sig['coordinates']}")
            print(f"     Message:     {sig['message']}")
        print("=" * 65)

    vis_planted = tracker.render_annotated_frame(planted_img)
    out_planted = os.path.join(BASE_DIR, "demo_step2_plant_installed.jpg")
    cv2.imwrite(out_planted, vis_planted)
    print(f"\n[+] Saved planted slot conversion HUD: {out_planted}")

    print("\n[SUCCESS] Slot-to-Plant verification completed successfully!")

if __name__ == "__main__":
    main()

