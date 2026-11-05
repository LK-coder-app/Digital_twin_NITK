#!/bin/bash
# ==============================================================================
# Smart Hydroponics Digital Twin - Systemd Service Controller
# ==============================================================================

SERVICES=("hydro-backend.service" "hydro-frontend.service" "hydro-simulator.service")

function show_usage() {
  echo "Usage: $0 {start|stop|restart|status|enable|disable|logs}"
  echo "  start    - Start all 3 services (backend, frontend, simulator)"
  echo "  stop     - Stop all 3 services"
  echo "  restart  - Restart all 3 services"
  echo "  status   - View current status of all services"
  echo "  enable   - Enable auto-start on system boot"
  echo "  disable  - Disable auto-start on system boot"
  echo "  logs     - Follow live output logs for all services"
}

case "$1" in
  start)
    echo "Starting Smart Hydroponics services..."
    systemctl --user daemon-reload
    for s in "${SERVICES[@]}"; do
      systemctl --user start "$s"
    done
    systemctl --user status "${SERVICES[@]}" --no-pager
    ;;
  stop)
    echo "Stopping Smart Hydroponics services..."
    for s in "${SERVICES[@]}"; do
      systemctl --user stop "$s"
    done
    ;;
  restart)
    echo "Restarting Smart Hydroponics services..."
    systemctl --user daemon-reload
    for s in "${SERVICES[@]}"; do
      systemctl --user restart "$s"
    done
    systemctl --user status "${SERVICES[@]}" --no-pager
    ;;
  status)
    systemctl --user status "${SERVICES[@]}" --no-pager
    ;;
  enable)
    echo "Enabling services to run permanently across reboots..."
    systemctl --user daemon-reload
    for s in "${SERVICES[@]}"; do
      systemctl --user enable "$s"
    done
    loginctl enable-linger "$USER" 2>/dev/null || true
    echo "Permanent auto-start enabled."
    ;;
  disable)
    for s in "${SERVICES[@]}"; do
      systemctl --user disable "$s"
    done
    echo "Auto-start disabled."
    ;;
  logs)
    journalctl --user -u hydro-backend -u hydro-frontend -u hydro-simulator -f
    ;;
  *)
    show_usage
    exit 1
    ;;
esac
