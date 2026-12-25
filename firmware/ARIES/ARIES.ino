#if !defined(VEGA_ARIES_IOT)
  #warning "Make sure Tools -> Board -> VEGA RISC-V -> ARIES IoT is selected in Arduino IDE"
#endif

#include <Wire.h>
#include <Arduino_APDS9960.h>
#include <SPI.h>
#include <WiFiNINA.h>
#include "BMI088.h"

// Instantiate the onboard I2C channel (Channel 8) for the ARIES IoT v2 board
TwoWire Wire(8);

// Dedicated SPI channel (Channel 2) for onboard BMI088 IMU (avoids conflict with WiFiNINA SPI)
SPIClass imuSPI(2);
Bmi088Accel accel(imuSPI, 0xFF);

// ======================== NETWORK & DEVICE CONFIG ========================
const char* WIFI_SSID     = "CSRL-tplink-AP24";
const char* WIFI_PASSWORD = "CSRL@mps28022025";

// WiZ Smart Plug Configuration (auto-discovers IP by hardware MAC)
IPAddress WIZ_PLUG_IP(192, 168, 0, 46);
IPAddress WIZ_BCAST_IP(192, 168, 0, 255);
const char* WIZ_PLUG_MAC = "9877d5755430";
const unsigned int WIZ_PORT = 38899; // Standard WiZ UDP port verified from backend

// Digital Twin Server (unicast UDP 5005 — reliable Wi-Fi ACK/retry) + RPi broadcast
IPAddress DT_SERVER_IP(192, 168, 0, 21);
IPAddress RASP_PI_IP(192, 168, 0, 255);
const unsigned int RASP_UDP_PORT = 5005;

// Local UDP port to listen for incoming packets/replies from WiZ plug
const unsigned int LOCAL_UDP_PORT = 38899;

// In Arduino_APDS9960: 0 = closest, 255 = far/nothing detected.
// Zone 1 - Presence (<= 235): Shows Data Page on Raspberry Pi (does NOT actuate).
// Zone 2 - Gesture  (<= 165): Sensitive close hand gesture over sensor -> Actuates Pump ON/OFF.
const int PROX_THRESHOLD = 235;
const int WAVE_THRESHOLD = 165;
const unsigned long GESTURE_COOLDOWN_MS = 1000; // 1.0s cooldown prevents rapid bouncing
const unsigned long ACTIVE_HOLD_TIME_MS = 3000; // Return to monitoring 3s after person leaves

// BMI088 Vibration Detection (m/s^2 peak-to-peak delta, synced with Digital Twin 0.50 threshold)
const float VIB_THRESHOLD_MSS = 0.50f;
// =========================================================================

// UDP Socket
WiFiUDP udp;

// System State
enum Mode {
  MODE_MONITORING,
  MODE_ACTIVE_DISPLAY
};

Mode currentMode = MODE_MONITORING;
bool plugState = false;              // Current synchronized power state
unsigned long lastGestureTime = 0;
unsigned long lastPersonSeen = 0;
unsigned long activeModeEnteredAt = 0;
unsigned long lastSyncTime = 0;       // WiZ status sync timer
unsigned long lastWizReplyTime = 0;   // Last valid WiZ UDP reply timestamp
unsigned long lastWizDiscoverTime = 0;// Last WiZ broadcast discovery timestamp
unsigned long lastTelemetryStream = 0;
unsigned long lastWifiCheck = 0;
unsigned long lastProxReadTime = 0;
bool handWasClose = false;
int lastProximity = 255;
int r = 0, g = 0, b = 0, ambientLux = 0;
String lastGesture = "NONE";
bool imuReady = false;
unsigned long lastImuRetry = 0;
bool vibrationDetected = false;
float vibrationLevel = 0.0f;
float peakVibrationLevel = 0.0f;

// Function declarations
void sendWizSetPilot(bool state);
void requestWizGetPilot();
void discoverWizIp();
void parseWizUdpResponse();
void readVibration();
void sendToRaspberryPi(bool isActive);

void setup() {
  delay(2000); // Required for VEGA RISC-V SoC clocks and peripherals to stabilize
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, HIGH); // Turn ON onboard LED to indicate board is running

  Serial.println("\n\n=======================================================");
  Serial.println("  ARIES IoT v2 + WiZ Smart Plug (Digital Twin Synced)  ");
  Serial.println("=======================================================");

  // 1. Initialize Onboard APDS-9960 Sensor
  if (APDS.begin()) {
    APDS.setLEDBoost(3); // 300% IR LED boost (max) for sensitive close-hand gesture & proximity
    Serial.println("[OK] Onboard APDS-9960 initialized (300% IR boost).");
  } else {
    Serial.println("[ERR] APDS-9960 init failed! Check I2C Channel 8.");
  }

  // 1b. Initialize Onboard BMI088 Accelerometer (retry up to 3x for slow external USB power-up)
  delay(500);
  for (int attempt = 0; attempt < 3; attempt++) {
    if (accel.begin() >= 0) {
      imuReady = true;
      Serial.println("[OK] Onboard BMI088 Accelerometer initialized.");
      break;
    }
    delay(300);
  }
  if (!imuReady) {
    Serial.println("[WARN] BMI088 init failed at boot — will auto-retry in loop.");
  }

  // 2. Connect to Wi-Fi
  Serial.print("Connecting to Wi-Fi SSID: ");
  Serial.println(WIFI_SSID);

  while (WiFi.status() != WL_CONNECTED) {
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    Serial.print(".");
    delay(2000);
  }

  Serial.println("\n[OK] Connected to Wi-Fi!");
  Serial.print("ARIES IP: ");
  Serial.println(WiFi.localIP());

  // 3. Start UDP Socket on port 38899
  udp.begin(LOCAL_UDP_PORT);

  // Auto-discover WiZ plug IP by MAC and fetch initial status
  discoverWizIp();
  requestWizGetPilot();

  Serial.println("System Ready!");
  Serial.println("  - Person near board       : Active Display on Raspberry Pi");
  Serial.println("  - Hand wave/hover close   : Toggle Pump ON/OFF");
  Serial.println("  - Person moves away       : Monitoring Mode\n");
}

void loop() {
  unsigned long currentMillis = millis();

  // 0. Keep Wi-Fi alive if connection drops
  if (currentMillis - lastWifiCheck >= 15000) {
    lastWifiCheck = currentMillis;
    if (WiFi.status() != WL_CONNECTED) {
      Serial.println("[WARN] Wi-Fi disconnected, reconnecting...");
      WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
      udp.begin(LOCAL_UDP_PORT);
    }
  }

  // 1. Check for incoming UDP packets from WiZ plug (state sync)
  parseWizUdpResponse();

  // 2. Periodically sync status with WiZ plug every 3 seconds
  // This detects if the Digital Twin UI turned the plug ON or OFF
  if (currentMillis - lastSyncTime >= 3000) {
    lastSyncTime = currentMillis;
    requestWizGetPilot();
  }

  // 3. Read Proximity Sensor cleanly with 5s I2C/sensor stall watchdog
  if (APDS.proximityAvailable()) {
    lastProximity = APDS.readProximity();
    lastProxReadTime = currentMillis;
  } else if (currentMillis - lastProxReadTime > 5000) {
    lastProxReadTime = currentMillis;
    Serial.println("[WARN] APDS-9960 stalled, re-initializing...");
    if (APDS.begin()) {
      APDS.setLEDBoost(3);
    }
  }

  bool personIsNear = (lastProximity >= 0 && lastProximity <= PROX_THRESHOLD);
  bool handIsClose  = (lastProximity >= 0 && lastProximity <= WAVE_THRESHOLD);

  // Near/Far Display Mode Switching (Presence Zone <= 220)
  if (personIsNear) {
    lastPersonSeen = currentMillis;
    if (currentMode != MODE_ACTIVE_DISPLAY) {
      currentMode = MODE_ACTIVE_DISPLAY;
      activeModeEnteredAt = currentMillis;
      Serial.println(">>> Person near: Switched to ACTIVE DISPLAY MODE.");
      sendToRaspberryPi(true);
    }
  } else {
    if (currentMode == MODE_ACTIVE_DISPLAY && (currentMillis - lastPersonSeen > ACTIVE_HOLD_TIME_MS)) {
      currentMode = MODE_MONITORING;
      Serial.println("\n>>> Person moved away: Returning to MONITORING MODE.");
      sendToRaspberryPi(false);
    }
  }

  // 4. Gesture Actuation (Close Hand Wave <= 100, only after Active Display is open >= 500ms)
  if (handIsClose && currentMode == MODE_ACTIVE_DISPLAY && (currentMillis - activeModeEnteredAt > 500)) {
    if (!handWasClose && (currentMillis - lastGestureTime > GESTURE_COOLDOWN_MS)) {
      lastGestureTime = currentMillis;
      bool newPlugState = !plugState;
      lastGesture = newPlugState ? "WAVE_ON" : "WAVE_OFF";
      sendWizSetPilot(newPlugState);
      Serial.print("\n>>> [HAND WAVE DETECTED] Pump -> ");
      Serial.println(newPlugState ? "ON" : "OFF");
      sendToRaspberryPi(true);
    }
    handWasClose = true;
  } else {
    handWasClose = false;
  }

  // 5. High-sensitivity vibration check via BMI088
  readVibration();

  // 6. Mode-based Output (Sent over Wi-Fi UDP to Raspberry Pi + Serial)
  if (currentMode == MODE_ACTIVE_DISPLAY) {
    if (currentMillis - lastTelemetryStream >= 500) {
      lastTelemetryStream = currentMillis;
      sendToRaspberryPi(true);
    }
  } else {
    if (currentMillis - lastTelemetryStream >= 2000) {
      lastTelemetryStream = currentMillis;
      sendToRaspberryPi(false);
    }
  }

  delay(30); // Pace I2C (Wire 8) and WiFiNINA SPI so neither bus locks up over time
}

// ===================== WIZ SMART PLUG UDP LOGIC =====================
// Turn plug ON or OFF
void sendWizSetPilot(bool state) {
  plugState = state; // Update local state immediately

  String payload = "{\"method\":\"setPilot\",\"params\":{\"state\":" + String(state ? "true" : "false") + "}}";
  udp.beginPacket(WIZ_PLUG_IP, WIZ_PORT);
  udp.print(payload);
  udp.endPacket();

  Serial.print("[UDP Actuation Sent to ");
  Serial.print(WIZ_PLUG_IP);
  Serial.print(":");
  Serial.print(WIZ_PORT);
  Serial.print("] -> ");
  Serial.println(payload);
}

// Broadcast discovery to auto-locate WiZ plug IP by MAC if it moves
void discoverWizIp() {
  lastWizDiscoverTime = millis();
  String payload = "{\"method\":\"getPilot\"}";
  udp.beginPacket(WIZ_BCAST_IP, WIZ_PORT);
  udp.print(payload);
  udp.endPacket();
}

// Poll plug for current status (syncs Digital Twin actuations)
void requestWizGetPilot() {
  unsigned long now = millis();
  if ((lastWizReplyTime == 0 || (now - lastWizReplyTime > 8000)) && (now - lastWizDiscoverTime > 8000)) {
    discoverWizIp();
  }
  String payload = "{\"method\":\"getPilot\"}";
  udp.beginPacket(WIZ_PLUG_IP, WIZ_PORT);
  udp.print(payload);
  udp.endPacket();
}

// Read response from WiZ plug
void parseWizUdpResponse() {
  int packetSize = udp.parsePacket();
  if (packetSize > 0) {
    char packetBuffer[256];
    int len = udp.read(packetBuffer, sizeof(packetBuffer) - 1);
    if (len > 0) {
      packetBuffer[len] = '\0';
      String res = String(packetBuffer);

      // Auto-update WIZ_PLUG_IP if reply comes from our pinned WiZ MAC
      String resLower = res;
      resLower.toLowerCase();
      if (resLower.indexOf(WIZ_PLUG_MAC) != -1) {
        lastWizReplyTime = millis();
        IPAddress senderIp = udp.remoteIP();
        if (senderIp != WIZ_PLUG_IP && senderIp != IPAddress(0, 0, 0, 0)) {
          WIZ_PLUG_IP = senderIp;
          Serial.print("[AUTO-DISCOVERY] WiZ Switch IP updated -> ");
          Serial.println(WIZ_PLUG_IP);
        }
      }

      // Check if response contains state from WiZ plug
      // Format: {"method":"getPilot",...,"result":{"state":true,...}}
      if (res.indexOf("\"state\":true") != -1) {
        if (!plugState) {
          plugState = true;
          Serial.println("[SYNC] Plug state updated to ON (via Digital Twin or External)");
        }
      } else if (res.indexOf("\"state\":false") != -1) {
        if (plugState) {
          plugState = false;
          Serial.println("[SYNC] Plug state updated to OFF (via Digital Twin or External)");
        }
      }
    }
  }
}

// ======================== HIGH-SENSITIVITY VIBRATION ========================
void readVibration() {
  if (!imuReady) {
    if (millis() - lastImuRetry >= 3000) {
      lastImuRetry = millis();
      if (accel.begin() >= 0) {
        imuReady = true;
        Serial.println("[OK] BMI088 recovered in loop!");
      }
    }
    if (!imuReady) {
      vibrationLevel = 0.0f;
      vibrationDetected = false;
      return;
    }
  }

  // Burst-sample 10 readings (10ms apart, matching 100Hz BMI088 ODR) so gravity cancels out
  // and vibrations show up cleanly as peak-to-peak delta (m/s^2).
  float minX = 1e6f, maxX = -1e6f;
  float minY = 1e6f, maxY = -1e6f;
  float minZ = 1e6f, maxZ = -1e6f;

  for (int i = 0; i < 10; i++) {
    accel.readSensor();
    float ax = accel.getAccelX_mss();
    float ay = accel.getAccelY_mss();
    float az = accel.getAccelZ_mss();

    if (ax < minX) minX = ax; if (ax > maxX) maxX = ax;
    if (ay < minY) minY = ay; if (ay > maxY) maxY = ay;
    if (az < minZ) minZ = az; if (az > maxZ) maxZ = az;

    delay(10);
  }

  float dx = maxX - minX;
  float dy = maxY - minY;
  float dz = maxZ - minZ;
  vibrationLevel = sqrtf(dx * dx + dy * dy + dz * dz);
  if (vibrationLevel > peakVibrationLevel) {
    peakVibrationLevel = vibrationLevel;
  }
  vibrationDetected = (peakVibrationLevel >= VIB_THRESHOLD_MSS);
}

// ======================== RASPBERRY PI WIFI TELEMETRY ========================
void sendToRaspberryPi(bool isActive) {
  char json[320];
  float reportedVib = peakVibrationLevel;
  bool reportedDetected = (reportedVib >= VIB_THRESHOLD_MSS);
  int vibWhole = (int)reportedVib;
  int vibFrac = (int)((reportedVib - vibWhole) * 100.0f + 0.5f);
  if (vibFrac < 0) vibFrac = 0;

  snprintf(
    json,
    sizeof(json),
    "{\"mode\":\"%s\",\"person_near\":%s,\"proximity\":%d,\"ambient_lux\":%d,\"rgb\":{\"r\":%d,\"g\":%d,\"b\":%d},\"last_gesture\":\"%s\",\"wiz_plug_state\":\"%s\",\"vibration_detected\":%s,\"vibration_level\":%d.%02d}",
    isActive ? "ACTIVE" : "MONITORING",
    isActive ? "true" : "false",
    lastProximity,
    ambientLux,
    r, g, b,
    lastGesture.c_str(),
    plugState ? "ON" : "OFF",
    reportedDetected ? "true" : "false",
    vibWhole, vibFrac
  );

  // Send unicast UDP directly to Digital Twin server (reliable Wi-Fi ACK/retry)
  udp.beginPacket(DT_SERVER_IP, RASP_UDP_PORT);
  udp.print(json);
  udp.endPacket();

  // Also broadcast for Raspberry Pi display
  udp.beginPacket(RASP_PI_IP, RASP_UDP_PORT);
  udp.print(json);
  udp.endPacket();

  peakVibrationLevel = 0.0f;

  // Also print to Serial for local debugging
  Serial.println(json);
}
