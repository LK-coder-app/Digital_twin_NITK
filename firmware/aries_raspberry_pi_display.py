"""
Raspberry Pi Wi-Fi Display Receiver for ARIES IoT v2
Listens on UDP port 5005 for JSON packets from ARIES.ino:
  - mode == "ACTIVE"     -> Shows Hydroponics & ARIES Stats Display
  - mode == "MONITORING" -> Shows Standby Monitoring Mode
  - Swipe Left -> Right  -> Pump ON  (wiz_plug_state == "ON")
  - Swipe Right -> Left  -> Pump OFF (wiz_plug_state == "OFF")

Run on Raspberry Pi:
  python3 aries_raspberry_pi_display.py
"""

import json
import os
import socket
import threading
import time

UDP_IP = "0.0.0.0"
UDP_PORT = 5005

latest_data = {
    "mode": "MONITORING",
    "person_near": False,
    "proximity": 255,
    "ambient_lux": 0,
    "rgb": {"r": 0, "g": 0, "b": 0},
    "last_gesture": "NONE",
    "wiz_plug_state": "OFF",
    "vibration_detected": False,
    "vibration_level": 0.0,
    "last_seen": 0.0,
}
data_lock = threading.Lock()


def udp_listener():
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    sock.bind((UDP_IP, UDP_PORT))
    print(f"[UDP] Listening on {UDP_IP}:{UDP_PORT} for ARIES IoT v2 packets...")

    while True:
        try:
            raw, addr = sock.recvfrom(2048)
            msg = raw.decode("utf-8", errors="ignore").strip()
            if not msg.startswith("{"):
                continue
            parsed = json.loads(msg)
            with data_lock:
                latest_data.update(parsed)
                latest_data["last_seen"] = time.time()
                latest_data["aries_ip"] = addr[0]
        except Exception as exc:
            print(f"[UDP WARN] {exc}")


def run_terminal_mode():
    print("[DISPLAY] No GUI display detected; running in terminal mode.")
    last_mode = None
    while True:
        with data_lock:
            snap = dict(latest_data)
        mode = snap.get("mode", "MONITORING")
        if mode != last_mode:
            print("\n" + "=" * 55)
            print(f"  SWITCHED TO: {mode} MODE")
            print("=" * 55)
            last_mode = mode

        if mode == "ACTIVE":
            rgb = snap.get("rgb", {})
            print(
                f"[ACTIVE] Pump: {snap.get('wiz_plug_state')} | "
                f"Gesture: {snap.get('last_gesture')} | "
                f"Prox: {snap.get('proximity')} | "
                f"Lux: {snap.get('ambient_lux')} | "
                f"RGB: ({rgb.get('r', 0)}, {rgb.get('g', 0)}, {rgb.get('b', 0)})"
            )
        else:
            print(
                f"[MONITORING] Standby | Pump: {snap.get('wiz_plug_state')} | "
                f"Prox: {snap.get('proximity')}"
            )
        time.sleep(0.5)


def run_gui_mode():
    import tkinter as tk

    root = tk.Tk()
    root.title("ARIES IoT v2 — Hydroponics Display")
    root.geometry("800x480")
    root.configure(bg="#0f172a")

    header_lbl = tk.Label(
        root,
        text="HYDROPONICS MONITORING MODE",
        font=("Helvetica", 24, "bold"),
        fg="#38bdf8",
        bg="#0f172a",
    )
    header_lbl.pack(pady=(24, 8))

    sub_lbl = tk.Label(
        root,
        text="Standby — Approach ARIES board to view live stats",
        font=("Helvetica", 13),
        fg="#94a3b8",
        bg="#0f172a",
    )
    sub_lbl.pack(pady=(0, 20))

    pump_lbl = tk.Label(
        root,
        text="PUMP: OFF",
        font=("Helvetica", 28, "bold"),
        fg="#f87171",
        bg="#1e293b",
        width=18,
        pady=12,
    )
    pump_lbl.pack(pady=10)

    stats_frame = tk.Frame(root, bg="#0f172a")
    stats_frame.pack(pady=16, fill="x", padx=40)

    gesture_lbl = tk.Label(
        stats_frame,
        text="Last Gesture: NONE",
        font=("Helvetica", 15),
        fg="#e2e8f0",
        bg="#0f172a",
    )
    gesture_lbl.pack(pady=4)

    prox_lbl = tk.Label(
        stats_frame,
        text="Proximity: 255",
        font=("Helvetica", 15),
        fg="#e2e8f0",
        bg="#0f172a",
    )
    prox_lbl.pack(pady=4)

    lux_lbl = tk.Label(
        stats_frame,
        text="Ambient Light: -- lux | RGB: (--, --, --)",
        font=("Helvetica", 15),
        fg="#e2e8f0",
        bg="#0f172a",
    )
    lux_lbl.pack(pady=4)

    vib_lbl = tk.Label(
        stats_frame,
        text="Vibration: Normal (0.00 m/s²)",
        font=("Helvetica", 15, "bold"),
        fg="#94a3b8",
        bg="#0f172a",
    )
    vib_lbl.pack(pady=4)

    status_lbl = tk.Label(
        root,
        text="Waiting for ARIES IoT v2 on Wi-Fi (UDP :5005)...",
        font=("Helvetica", 11),
        fg="#64748b",
        bg="#0f172a",
    )
    status_lbl.pack(side="bottom", pady=14)

    def refresh_ui():
        with data_lock:
            snap = dict(latest_data)

        mode = snap.get("mode", "MONITORING")
        pump = snap.get("wiz_plug_state", "OFF")
        gesture = snap.get("last_gesture", "NONE")
        prox = snap.get("proximity", 255)
        lux = snap.get("ambient_lux", 0)
        rgb = snap.get("rgb", {})
        vib_detected = snap.get("vibration_detected", False)
        vib_level = snap.get("vibration_level", 0.0)
        last_seen = snap.get("last_seen", 0.0)
        aries_ip = snap.get("aries_ip", "unknown")

        if pump == "ON":
            pump_lbl.config(text="PUMP: ON", fg="#4ade80")
        else:
            pump_lbl.config(text="PUMP: OFF", fg="#f87171")

        if mode == "ACTIVE":
            root.configure(bg="#0b132b")
            header_lbl.config(
                text="HYDROPONICS ACTIVE DISPLAY",
                fg="#4ade80",
                bg="#0b132b",
            )
            sub_lbl.config(
                text="Person Detected — Wave hand close over ARIES sensor to toggle Pump ON/OFF",
                fg="#cbd5e1",
                bg="#0b132b",
            )
            stats_frame.configure(bg="#0b132b")
            gesture_lbl.config(text=f"Last Gesture: {gesture}", bg="#0b132b")
            prox_lbl.config(text=f"Proximity: {prox}", bg="#0b132b")
            lux_lbl.config(
                text=f"Ambient Light: {lux} lux | RGB: ({rgb.get('r', 0)}, {rgb.get('g', 0)}, {rgb.get('b', 0)})",
                bg="#0b132b",
            )
            vib_lbl.config(
                text=f"Vibration: {'DETECTED' if vib_detected else 'Normal'} ({vib_level:.2f} m/s²)",
                fg="#fbbf24" if vib_detected else "#4ade80",
                bg="#0b132b",
            )
        else:
            root.configure(bg="#0f172a")
            header_lbl.config(
                text="HYDROPONICS MONITORING MODE",
                fg="#38bdf8",
                bg="#0f172a",
            )
            sub_lbl.config(
                text="Standby — Approach ARIES board to view live stats",
                fg="#94a3b8",
                bg="#0f172a",
            )
            stats_frame.configure(bg="#0f172a")
            gesture_lbl.config(text=f"Last Gesture: {gesture}", bg="#0f172a")
            prox_lbl.config(text=f"Proximity: {prox} (Far)", bg="#0f172a")
            lux_lbl.config(text="Ambient Light: Standby", bg="#0f172a")
            vib_lbl.config(
                text=f"Vibration: {'DETECTED' if vib_detected else 'Normal'} ({vib_level:.2f} m/s²)",
                fg="#fbbf24" if vib_detected else "#94a3b8",
                bg="#0f172a",
            )

        if last_seen > 0:
            age = int(time.time() - last_seen)
            status_lbl.config(
                text=f"Connected to ARIES ({aries_ip}) • Last update {age}s ago",
                bg=root.cget("bg"),
            )

        root.after(250, refresh_ui)

    root.after(250, refresh_ui)
    root.mainloop()


if __name__ == "__main__":
    t = threading.Thread(target=udp_listener, daemon=True)
    t.start()

    if os.environ.get("DISPLAY"):
        run_gui_mode()
    else:
        run_terminal_mode()
