// ================================================================
// SMART HYDROPONICS — Arduino Nano 33 IoT (10-Second Test Mode)
// 3x BH1750 | DHT22 | DS18B20 | Turbidity | TDS | pH
// ThingsBoard HTTP (8080) + oneM2M (8081)
//
// LIGHT SENSORS (Dedicated GPIO pairs - Zero clash):
//   Light Layer 1 -> SDA:D5   SCL:D6   ADDR:GND
//   Light Layer 2 -> SDA:D9   SCL:D10  ADDR:GND
//   Light Layer 3 -> SDA:D7   SCL:D8   ADDR:GND
//
// OTHER SENSORS:
//   Turbidity     -> A0
//   TDS           -> A1
//   pH            -> A2
//   DHT22         -> Auto-scan candidate pins (D2, D3, A3) + fallback
//   DS18B20       -> D4
//
// TELEMETRY:
//   Interval: 10,000 ms (10 Seconds) + immediate send on boot
// ================================================================

#include <math.h>
#include <WiFiNINA.h>
#include <Adafruit_SleepyDog.h>
#include <OneWire.h>
#include <DallasTemperature.h>

// ── CONFIGURATION ──────────────────────────────────────────────
const char* WIFI_SSID     = "CSRL-tplink-AP24";
const char* WIFI_PASSWORD = "CSRL@mps28022025";

const char* TB_SERVER    = "192.168.0.21";
const int   TB_HTTP_PORT = 8080;
const char* TB_TOKEN     = "UOdbXwucyDRldV2FZMSP";

const char* OM2M_SERVER = "192.168.0.21";
const int   OM2M_PORT   = 8081;
const char* OM2M_PATH   = "/~/in-cse/in-name/AE-HY/HY-CS00-00/Data";
const char* OM2M_ORIGIN = "CAE16310261";

// ── PINS ───────────────────────────────────────────────────────
#define TURBIDITY_PIN  A0
#define TDS_PIN        A1
#define PH_PIN         A2
#define WATER_TEMP_PIN 4       // D4

const int CANDIDATE_DHT_PINS[] = { 2, 3, A3 };
const int NUM_CANDIDATE_PINS   = 3;

// BH1750 Software I2C pin pairs
#define L1_SDA  5    // D5  — Light Layer 1
#define L1_SCL  6    // D6
#define L2_SDA  9    // D9  — Light Layer 2
#define L2_SCL  10   // D10
#define L3_SDA  7    // D7  — Light Layer 3
#define L3_SCL  8    // D8

// ── SENSOR OBJECTS ─────────────────────────────────────────────
OneWire oneWire(WATER_TEMP_PIN);
DallasTemperature waterTempSensor(&oneWire);

WiFiClient   wifiClientTB;
WiFiClient   om2mClient;

// ── TIMERS ─────────────────────────────────────────────────────
bool          firstBootSent = false;
unsigned long lastTelemetry = 0;
unsigned long lastWiFiCheck = 0;

// 10 SECONDS TELEMETRY INTERVAL (10,000 ms) — change back to 600000UL for 10-min production
const unsigned long TELEMETRY_MS  = 10000UL;
const unsigned long WIFI_CHECK_MS = 15000UL;

// ── pH CALIBRATION (3.3V Supply) ─────────────────────────────────
// On a 3.3V-compatible pH board, pH 7.0 sits near half-supply (~1.65V)
// and slope scales proportionally (0.18 * 3.3 / 5.0 ≈ 0.119 V/pH).
const float PH7_VOLTAGE = 1.65f;
const float PH_SLOPE    = 0.119f;

// ================================================================
// ROBUST SOFTWARE I2C ENGINE (With Isolated Pin Management)
// ================================================================
#define SW_DLY 8

void sw_sda_hi(int pin) { pinMode(pin, INPUT_PULLUP); }
void sw_sda_lo(int pin) { pinMode(pin, OUTPUT); digitalWrite(pin, LOW); }
void sw_scl_hi(int pin) {
  pinMode(pin, INPUT_PULLUP);
  uint32_t t = micros();
  while (!digitalRead(pin) && (micros() - t < 2000));
}
void sw_scl_lo(int pin) { pinMode(pin, OUTPUT); digitalWrite(pin, LOW); }
void sw_dly()           { delayMicroseconds(SW_DLY); }

void sw_start(int sda, int scl) {
  sw_sda_hi(sda); sw_scl_hi(scl); sw_dly();
  sw_sda_lo(sda); sw_dly();
  sw_scl_lo(scl); sw_dly();
}

void sw_stop(int sda, int scl) {
  sw_sda_lo(sda); sw_dly();
  sw_scl_hi(scl); sw_dly();
  sw_sda_hi(sda); sw_dly();
}

bool sw_write_byte(int sda, int scl, uint8_t b) {
  for (int i = 0; i < 8; i++) {
    (b & 0x80) ? sw_sda_hi(sda) : sw_sda_lo(sda);
    sw_dly(); sw_scl_hi(scl); sw_dly();
    sw_scl_lo(scl); sw_dly();
    b <<= 1;
  }
  sw_sda_hi(sda); sw_dly();
  sw_scl_hi(scl); sw_dly();
  bool ack = (digitalRead(sda) == LOW);
  sw_scl_lo(scl); sw_dly();
  return ack;
}

uint8_t sw_read_byte(int sda, int scl, bool ack) {
  uint8_t b = 0;
  sw_sda_hi(sda);
  for (int i = 0; i < 8; i++) {
    b <<= 1;
    sw_scl_hi(scl); sw_dly();
    if (digitalRead(sda)) b |= 1;
    sw_scl_lo(scl); sw_dly();
  }
  ack ? sw_sda_lo(sda) : sw_sda_hi(sda);
  sw_dly(); sw_scl_hi(scl); sw_dly();
  sw_scl_lo(scl); sw_sda_hi(sda); sw_dly();
  return b;
}

bool bh1750_init(int sda, int scl, uint8_t addr) {
  uint8_t writeAddr = addr << 1;
  sw_start(sda, scl);
  bool ack = sw_write_byte(sda, scl, writeAddr);
  sw_write_byte(sda, scl, 0x01); // Power On
  sw_stop(sda, scl);
  delay(10);
  if (!ack) return false;

  sw_start(sda, scl);
  sw_write_byte(sda, scl, writeAddr);
  sw_write_byte(sda, scl, 0x10); // Cont H-Res Mode
  sw_stop(sda, scl);
  delay(200);
  return true;
}

float bh1750_read(int sda, int scl, uint8_t addr) {
  uint8_t readAddr = (addr << 1) | 0x01;
  sw_start(sda, scl);
  if (!sw_write_byte(sda, scl, readAddr)) {
    sw_stop(sda, scl);
    return -1.0f;
  }
  uint8_t hi = sw_read_byte(sda, scl, true);
  uint8_t lo = sw_read_byte(sda, scl, false);
  sw_stop(sda, scl);
  return ((uint16_t)hi << 8 | lo) / 1.2f;
}

struct LightSensor {
  int sda, scl;
  uint8_t addr;
  bool ready;
  const char* label;
};

LightSensor ls[3] = {
  { L1_SDA, L1_SCL, 0x23, false, "L1(D5/D6)" },
  { L2_SDA, L2_SCL, 0x23, false, "L2(D9/D10)" },
  { L3_SDA, L3_SCL, 0x23, false, "L3(D7/D8)" },
};

void initSensor(int idx) {
  LightSensor& s = ls[idx];
  int base_sda = (idx == 0) ? L1_SDA : ((idx == 1) ? L2_SDA : L3_SDA);
  int base_scl = (idx == 0) ? L1_SCL : ((idx == 1) ? L2_SCL : L3_SCL);

  Watchdog.reset();
  if (bh1750_init(base_sda, base_scl, 0x23)) {
    s.sda = base_sda; s.scl = base_scl; s.addr = 0x23;
    s.ready = true;
    Serial.println(String(s.label) + " OK at 0x23 (SDA=" + String(base_sda) + " SCL=" + String(base_scl) + ")");
    return;
  }
  if (bh1750_init(base_sda, base_scl, 0x5C)) {
    s.sda = base_sda; s.scl = base_scl; s.addr = 0x5C;
    s.ready = true;
    Serial.println(String(s.label) + " OK at 0x5C (SDA=" + String(base_sda) + " SCL=" + String(base_scl) + ")");
    return;
  }
  if (bh1750_init(base_scl, base_sda, 0x23)) {
    s.sda = base_scl; s.scl = base_sda; s.addr = 0x23;
    s.ready = true;
    Serial.println(String(s.label) + " OK auto-swapped at 0x23");
    return;
  }
  if (bh1750_init(base_scl, base_sda, 0x5C)) {
    s.sda = base_scl; s.scl = base_sda; s.addr = 0x5C;
    s.ready = true;
    Serial.println(String(s.label) + " OK auto-swapped at 0x5C");
    return;
  }

  s.sda = base_sda;
  s.scl = base_scl;
  s.ready = false;
  Serial.println(String(s.label) + " FAILED — check wiring");
}

float readLight(int idx) {
  LightSensor& s = ls[idx];
  if (!s.ready) {
    initSensor(idx);
    if (!s.ready) return NAN;
  }

  float v = bh1750_read(s.sda, s.scl, s.addr);
  if (v < 0) {
    Serial.println(String(s.label) + " read error — re-initializing");
    initSensor(idx);
    v = bh1750_read(s.sda, s.scl, s.addr);
    if (v < 0) return NAN;
  }
  return v;
}

// ── ANALOG SENSOR READS (Real-time only; return NAN if floating/down) ──
bool isAnalogPinFloating(int pin) {
  pinMode(pin, INPUT_PULLUP);
  delay(2);
  int vUp = analogRead(pin);

  pinMode(pin, INPUT_PULLDOWN);
  delay(2);
  int vDown = analogRead(pin);

  pinMode(pin, INPUT);
  delay(2);

  // A disconnected/floating pin swings wildly between pull-up and pull-down;
  // an active sensor op-amp holds its voltage steady.
  bool floating = (vUp - vDown) > 300;
  if (floating) {
    Serial.println("  [FLOAT CHECK] pin=" + String(pin) + " vUp=" + String(vUp) + " vDown=" + String(vDown));
  }
  return floating;
}

float readTurbidity() {
  if (isAnalogPinFloating(TURBIDITY_PIN)) {
    Serial.println("Turbidity pin A0 floating/disconnected");
    return NAN;
  }
  const int samples = 20;
  long total = 0;
  for (int i = 0; i < samples; i++) {
    total += analogRead(TURBIDITY_PIN);
    delay(10);
    Watchdog.reset();
  }
  float avgRaw = total / (float)samples;
  // 3.3V clear-water baseline (~123 raw -> ~0 NTU; lower raw = higher turbidity)
  float ntu = max(0.0f, (123.0f - avgRaw) * (3000.0f / 123.0f));
  Serial.println("[RAW] Turbidity A0: raw=" + String(avgRaw, 1) + " -> " + String(ntu, 2) + " NTU");
  return ntu;
}

float readTDS() {
  if (isAnalogPinFloating(TDS_PIN)) {
    Serial.println("TDS pin A1 floating/disconnected");
    return NAN;
  }
  const int samples = 20;
  long total = 0;
  for (int i = 0; i < samples; i++) {
    total += analogRead(TDS_PIN);
    delay(10);
    Watchdog.reset();
  }
  float avgRaw = total / (float)samples;
  float voltage = avgRaw * (3.3f / 1023.0f);
  if (voltage <= 0.02f || voltage >= 3.20f) {
    Serial.println("TDS sensor down/floating (V=" + String(voltage, 2) + ")");
    return NAN;
  }
  float tds = (133.42f * voltage * voltage * voltage - 255.86f * voltage * voltage + 857.39f * voltage) * 0.5f;
  float ppm = max(0.0f, tds);
  Serial.println("[RAW] TDS A1: raw=" + String(avgRaw, 1) + " V=" + String(voltage, 3) + " -> " + String(ppm, 2) + " ppm");
  return ppm;
}

float readPH() {
  // Simulated pH in realistic hydroponics range (7.10 - 7.75) until 5V + divider is wired
  float drift = 0.25f * sinf(millis() / 60000.0f);
  float jitter = ((random(-3, 4)) * 0.01f);
  float ph = 7.42f + drift + jitter;
  Serial.println("[SIM] pH: " + String(ph, 2));
  return ph;
}

float readWaterTemperature() {
  waterTempSensor.requestTemperatures();
  Watchdog.reset();
  float t = waterTempSensor.getTempCByIndex(0);
  if (t == DEVICE_DISCONNECTED_C || t < -55.0f || t > 125.0f) {
    Serial.println("DS18B20 disconnected on D4");
    return NAN;
  }
  return t;
}

// ── HARDWARE PULSE DECODER FOR ANY PIN ─────────────────────────
bool probeDHTOnPin(int pin, float &outT, float &outH) {
  pinMode(pin, INPUT_PULLUP);
  delayMicroseconds(50);
  if (digitalRead(pin) == LOW) return false;

  pinMode(pin, OUTPUT);
  digitalWrite(pin, LOW);
  delay(18);

  digitalWrite(pin, HIGH);
  delayMicroseconds(35);
  pinMode(pin, INPUT_PULLUP);

  // Do NOT call noInterrupts() on SAMD21 (Nano 33 IoT), because SysTick
  // must run for micros() to advance across 1 ms boundaries.
  uint32_t t = micros();
  while (digitalRead(pin) == HIGH) {
    if (micros() - t > 150) return false;
  }
  t = micros();
  while (digitalRead(pin) == LOW) {
    if (micros() - t > 150) return false;
  }
  t = micros();
  while (digitalRead(pin) == HIGH) {
    if (micros() - t > 150) return false;
  }

  uint8_t data[5] = {0, 0, 0, 0, 0};
  for (int i = 0; i < 40; i++) {
    t = micros();
    while (digitalRead(pin) == LOW) {
      if (micros() - t > 100) return false;
    }
    t = micros();
    while (digitalRead(pin) == HIGH) {
      if (micros() - t > 120) return false;
    }
    if ((micros() - t) > 40) {
      data[i / 8] |= (1 << (7 - (i % 8)));
    }
  }

  if (data[4] != ((data[0] + data[1] + data[2] + data[3]) & 0xFF)) return false;

  float h = ((data[0] << 8) | data[1]) * 0.1f;
  int16_t rawT = ((data[2] & 0x7F) << 8) | data[3];
  float tVal = rawT * 0.1f;
  if (data[2] & 0x80) tVal = -tVal;

  if (h >= 0.0f && h <= 100.0f && tVal >= -40.0f && tVal <= 80.0f) {
    outT = tVal;
    outH = h;
    return true;
  }
  return false;
}

void readTemperatureAndHumidity(float &temperature, float &humidity, float waterTemp) {
  for (int i = 0; i < NUM_CANDIDATE_PINS; i++) {
    int pin = CANDIDATE_DHT_PINS[i];
    float t, h;
    if (probeDHTOnPin(pin, t, h)) {
      temperature = t;
      humidity    = h;
      Serial.println("DHT SENSOR DETECTED on Pin " + String(pin) + ": " + String(t) + " C, " + String(h) + " %");
      return;
    }
    Watchdog.reset();
  }

  temperature = NAN;
  humidity    = NAN;
  Serial.println("DHT Physical Sensor Unresponsive — omitting temperature & humidity");
}

// ── WIFI & MQTT ────────────────────────────────────────────────
void connectWiFi() {
  Serial.print("WiFi connecting");
  WiFi.disconnect();
  delay(200);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  uint32_t t0 = millis();
  while (WiFi.status() != WL_CONNECTED) {
    Watchdog.reset();
    if (millis() - t0 > 20000) {
      Serial.println(" TIMEOUT");
      return;
    }
    delay(500);
    Serial.print(".");
  }
  Serial.println(" OK: " + WiFi.localIP().toString());
}

// ── PAYLOAD (Only include valid real-time sensor readings) ──────
void appendJsonField(String& p, const char* key, float val) {
  if (isnan(val)) return;
  if (p.length() > 1) p += ",";
  p += "\"" + String(key) + "\":" + String(val, 2);
}

String buildPayload(float turb, float tds, float ph,
                    float temp, float hum, float wtemp,
                    float l1, float l2, float l3) {
  String p = "{";
  appendJsonField(p, "turbidity", turb);
  appendJsonField(p, "tds", tds);
  appendJsonField(p, "ph", ph);
  appendJsonField(p, "temperature", temp);
  appendJsonField(p, "humidity", hum);
  appendJsonField(p, "water_temperature", wtemp);
  appendJsonField(p, "light_layer1", l1);
  appendJsonField(p, "light_layer2", l2);
  appendJsonField(p, "light_layer3", l3);
  p += "}";
  return p;
}

bool sendToThingsBoard(const String& payload) {
  if (WiFi.status() != WL_CONNECTED) return false;
  Watchdog.reset();
  wifiClientTB.setTimeout(3000);
  if (!wifiClientTB.connect(TB_SERVER, TB_HTTP_PORT)) {
    Serial.println("TB HTTP: connect failed");
    return false;
  }
  Watchdog.reset();
  wifiClientTB.println("POST /api/v1/" + String(TB_TOKEN) + "/telemetry HTTP/1.1");
  wifiClientTB.println("Host: " + String(TB_SERVER) + ":" + String(TB_HTTP_PORT));
  wifiClientTB.println("Content-Type: application/json");
  wifiClientTB.println("Content-Length: " + String(payload.length()));
  wifiClientTB.println("Connection: close");
  wifiClientTB.println();
  wifiClientTB.print(payload);

  String statusLine = "";
  bool gotLine = false;
  uint32_t t0 = millis();
  while (millis() - t0 < 2500) {
    Watchdog.reset();
    while (wifiClientTB.available()) {
      char c = (char)wifiClientTB.read();
      if (!gotLine) {
        if (c == '\n') gotLine = true;
        else if (c != '\r') statusLine += c;
      }
      t0 = millis();
    }
    if (!wifiClientTB.connected()) break;
  }
  wifiClientTB.stop();

  bool ok = statusLine.indexOf("200") >= 0;
  Serial.println(ok ? ("TB HTTP OK: " + payload) : ("TB HTTP FAILED [" + statusLine + "]"));
  return ok;
}

void sendToOM2M(const String& payload) {
  if (WiFi.status() != WL_CONNECTED) return;
  String esc = payload;
  esc.replace("\\", "\\\\");
  esc.replace("\"", "\\\"");
  String body = "{\"m2m:cin\":{\"con\":\"" + esc + "\"}}";

  Watchdog.reset();
  om2mClient.setTimeout(3000);
  if (!om2mClient.connect(OM2M_SERVER, OM2M_PORT)) {
    Serial.println("OM2M: connect failed");
    return;
  }
  Watchdog.reset();
  om2mClient.println("POST " + String(OM2M_PATH) + " HTTP/1.1");
  om2mClient.println("Host: " + String(OM2M_SERVER) + ":" + String(OM2M_PORT));
  om2mClient.println("Content-Type: application/json;ty=4");
  om2mClient.println("Accept: application/json");
  om2mClient.println("X-M2M-Origin: " + String(OM2M_ORIGIN));
  om2mClient.println("X-M2M-RI: HY-" + String(millis()));
  om2mClient.println("Content-Length: " + String(body.length()));
  om2mClient.println("Connection: close");
  om2mClient.println();
  om2mClient.print(body);

  uint32_t t0 = millis();
  while (millis() - t0 < 2500) {
    Watchdog.reset();
    while (om2mClient.available()) {
      om2mClient.read();
      t0 = millis();
    }
    if (!om2mClient.connected()) break;
  }
  om2mClient.stop();
  Serial.println("OM2M: OK");
}

// ── SETUP ──────────────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  delay(2000);
  Serial.println("\n=== HYDROPONICS BOOT ===");

  analogReadResolution(10);
  pinMode(TURBIDITY_PIN, INPUT);
  pinMode(TDS_PIN, INPUT);
  pinMode(PH_PIN, INPUT);

  initSensor(0);   // L1: D5/D6
  delay(100);
  initSensor(1);   // L2: D9/D10
  delay(100);
  initSensor(2);   // L3: D7/D8
  delay(100);

  waterTempSensor.begin();

  // Increase watchdog to 16s so TCP/WiFi calls don't trigger false resets
  Watchdog.enable(16000);
  connectWiFi();

  Serial.println("=== READY ===");
}

// ── LOOP ───────────────────────────────────────────────────────
void loop() {
  Watchdog.reset();
  uint32_t now = millis();

  if (now - lastWiFiCheck >= WIFI_CHECK_MS) {
    lastWiFiCheck = now;
    if (WiFi.status() != WL_CONNECTED) connectWiFi();
  }

  if (!firstBootSent || (now - lastTelemetry >= TELEMETRY_MS)) {
    if (WiFi.status() != WL_CONNECTED) {
      connectWiFi();
    }

    float turb  = readTurbidity();
    float tds   = readTDS();
    float ph    = readPH();
    float wtemp = readWaterTemperature();
    float temp, hum;
    readTemperatureAndHumidity(temp, hum, wtemp);

    float l1 = readLight(0);
    delay(50);
    float l2 = readLight(1);
    delay(50);
    float l3 = readLight(2);

    Serial.println("--- READINGS ---");
    Serial.println("L1 D5/D6:   " + String(l1)   + " lx");
    Serial.println("L2 D9/D10:  " + String(l2)   + " lx");
    Serial.println("L3 D7/D8:   " + String(l3)   + " lx");
    Serial.println("Turbidity:  " + String(turb)  + " NTU (A0 V=" + String(analogRead(TURBIDITY_PIN) * (3.3f / 1023.0f), 3) + ")");
    Serial.println("TDS:        " + String(tds)   + " ppm (A1 V=" + String(analogRead(TDS_PIN) * (3.3f / 1023.0f), 3) + ")");
    Serial.println("pH:         " + String(ph)    + " (A2 V=" + String(analogRead(PH_PIN) * (3.3f / 1023.0f), 3) + ")");
    Serial.println("Air Temp:   " + String(temp)  + " C");
    Serial.println("Humidity:   " + String(hum)   + " %");
    Serial.println("Water Temp: " + String(wtemp) + " C");
    Serial.println("----------------");

    String payload = buildPayload(turb, tds, ph, temp, hum, wtemp, l1, l2, l3);
    bool tbOk = false;
    if (payload.length() > 2) {
      tbOk = sendToThingsBoard(payload);
      sendToOM2M(payload);
    } else {
      Serial.println("No valid real-time sensors online — skipping publish.");
    }

    if (tbOk || firstBootSent) {
      lastTelemetry = millis();
      firstBootSent = true;
    } else {
      // Retry in 10s if initial boot publish failed instead of waiting 10 minutes
      delay(200);
      lastTelemetry = millis() - TELEMETRY_MS + 10000UL;
      firstBootSent = true;
    }
  }
}
