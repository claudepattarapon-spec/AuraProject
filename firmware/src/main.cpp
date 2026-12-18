#include <Arduino.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <Preferences.h>
#include <IRremoteESP8266.h>
#include <IRrecv.h>
#include <IRsend.h>
#include <IRutils.h>
#include <NimBLEDevice.h>

// 1. Wi-Fi (2.4 GHz เท่านั้น) ปล่อยว่างได้ ตั้งผ่าน BLE: WIFI:ssid,password
const char* DEFAULT_SSID = "";
const char* DEFAULT_PASS = "";

// 2. ตั้งค่า Supabase (ระบบใหม่: บอร์ดยืนยันตัวด้วย DEVICE_ID + DEVICE_SECRET ผ่านฟังก์ชัน board_*)
const String SUPABASE_URL = "https://twzcenaphivnxqxivmvl.supabase.co";
const String SUPABASE_KEY = "วาง_Publishable_Key_ของคุณที่นี่";  // sb_publishable_...
const String DEVICE_ID = "วาง_DEVICE_ID_ที่ได้จาก_SQL";           // uuid ของแถวใน devices
const String DEVICE_SECRET = "วาง_DEVICE_SECRET_ที่ได้จาก_SQL";   // ห้ามส่งใน git/แชท

// 3. BLE UUID (Nordic UART style)
#define SVC_UUID "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
#define CMD_UUID "6e400002-b5a3-f393-e0a9-e50e24dcca9e"  // write
#define STA_UUID "6e400003-b5a3-f393-e0a9-e50e24dcca9e"  // notify/read

// 4. ขาอุปกรณ์บน ESP32-C6
const uint16_t kRecvPin = 4;        // IR Receiver -> GPIO 4
const uint16_t kSendPin = 5;        // IR Transmitter -> GPIO 5
const uint8_t kLedWaitPin = 8;      // LED 1: ติดตอนรอรับค่า IR
const uint8_t kLedSupabasePin = 10; // LED 2: ติดหลังเชื่อม Supabase สำเร็จ

const uint8_t IR_REPEAT_COUNT = 4;
const uint16_t IR_REPEAT_DELAY_MS = 120;
const unsigned long SUPABASE_POLL_MS = 1500;
const unsigned long HEARTBEAT_INTERVAL_MS = 3000;

IRrecv irrecv(kRecvPin, 1024, 35, true);
IRsend irsend(kSendPin);
decode_results results;
Preferences prefs;

struct IRCode {
  bool valid = false;
  decode_type_t protocol = UNKNOWN;
  uint64_t value = 0;
  uint16_t bits = 0;
  uint16_t raw[600];
  uint16_t rawLen = 0;
};

IRCode codeOn;
IRCode codeOff;

int armMode = 0; // 0 = ปกติ, 1 = รอรับรหัสเปิด ("on"), 2 = รอรับรหัสปิด ("off")
unsigned long lastCaptureMs = 0;
unsigned long lastSyncMs = 0;
unsigned long lastHeartbeatMs = 0;

bool wifiConnectedPrev = false;
int supabaseStatusPrev = -1;

// ---- BLE / Wi-Fi state ----
String wifiSsid, wifiPass;
NimBLECharacteristic* staChar = nullptr;
volatile int bleCmd = 0;  // 1=ON 2=OFF 3=LEARN_ON 4=LEARN_OFF 5=WIFI 6=CLEAR_WIFI 7=LEARN_NONE
bool bleOwnsLearn = false; // โหมดเรียนรู้ถูกสั่งผ่าน BLE → Supabase ห้ามรีเซ็ต
void bleNotify(const String& s);
String pendSsid, pendPass;

void updateWaitLed() {
  digitalWrite(kLedWaitPin, (armMode != 0) ? HIGH : LOW);
}

void setSupabaseLed(bool connected) {
  digitalWrite(kLedSupabasePin, connected ? HIGH : LOW);
}

String serializeIR(const IRCode& c) {
  if (!c.valid) return "";
  String s = String((int)c.protocol) + ";" + uint64ToString(c.value, 16) + ";" + String(c.bits) + ";";
  for (uint16_t i = 0; i < c.rawLen; i++) {
    s += String(c.raw[i]);
    if (i < c.rawLen - 1) s += ",";
  }
  return s;
}

bool deserializeIR(const String& s, IRCode& target) {
  if (s.length() < 5) return false;
  int p1 = s.indexOf(';');
  int p2 = s.indexOf(';', p1 + 1);
  int p3 = s.indexOf(';', p2 + 1);
  if (p1 < 0 || p2 < 0 || p3 < 0) return false;

  target.protocol = static_cast<decode_type_t>(s.substring(0, p1).toInt());
  target.value = strtoull(s.substring(p1 + 1, p2).c_str(), nullptr, 16);
  target.bits = (uint16_t)s.substring(p2 + 1, p3).toInt();

  String rawPart = s.substring(p3 + 1);
  uint16_t count = 0;
  int start = 0;
  while (start < (int)rawPart.length() && count < 600) {
    int comma = rawPart.indexOf(',', start);
    String numStr = (comma < 0) ? rawPart.substring(start) : rawPart.substring(start, comma);
    numStr.trim();
    if (numStr.length() > 0) {
      target.raw[count++] = (uint16_t)numStr.toInt();
    }
    if (comma < 0) break;
    start = comma + 1;
  }
  target.rawLen = count;
  target.valid = (count > 0 || (target.protocol != UNKNOWN && target.bits > 0));
  return target.valid;
}

void loadCode(const char* ns, IRCode& target, const String& label) {
  prefs.begin(ns, true);
  target.valid = prefs.getBool("valid", false);
  if (target.valid) {
    target.protocol = static_cast<decode_type_t>(prefs.getInt("proto", UNKNOWN));
    target.value = prefs.getULong64("val", 0);
    target.bits = prefs.getUShort("bits", 0);
    target.rawLen = prefs.getUShort("rawLen", 0);
    if (target.rawLen > 0 && target.rawLen <= 600) {
      prefs.getBytes("raw", target.raw, target.rawLen * sizeof(uint16_t));
    }
    Serial.println("[IR] โหลดรหัส [" + label + "] สำเร็จ");
  } else {
    Serial.println("[IR] ยังไม่มีรหัส [" + label + "]");
  }
  prefs.end();
}

void saveCode(const char* ns, const IRCode& target) {
  prefs.begin(ns, false);
  prefs.putBool("valid", true);
  prefs.putInt("proto", static_cast<int>(target.protocol));
  prefs.putULong64("val", target.value);
  prefs.putUShort("bits", target.bits);
  prefs.putUShort("rawLen", target.rawLen);
  prefs.putBytes("raw", target.raw, target.rawLen * sizeof(uint16_t));
  prefs.end();
}

// ---- เรียกฟังก์ชัน RPC ของ Supabase (board_poll / board_codes / board_update) ----
String rpcBody(const String& patch = "") {
  String b = "{\"p_device\":\"" + DEVICE_ID + "\",\"p_secret\":\"" + DEVICE_SECRET + "\"";
  if (patch.length()) b += ",\"p_patch\":" + patch;
  b += "}";
  return b;
}

bool rpcBegin(HTTPClient& http, WiFiClientSecure& client, const char* fn) {
  if (!http.begin(client, SUPABASE_URL + "/rest/v1/rpc/" + fn)) return false;
  http.addHeader("apikey", SUPABASE_KEY);
  http.addHeader("Authorization", "Bearer " + SUPABASE_KEY);
  http.addHeader("Content-Type", "application/json");
  return true;
}

// ส่งสถานะขึ้น Supabase (board_update) jsonBody คือ JSON ของฟิลด์ที่ต้องการอัปเดต
void patchSupabase(const String& jsonBody) {
  if (WiFi.status() != WL_CONNECTED) return;

  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient patchHttp;

  if (rpcBegin(patchHttp, client, "board_update")) {
    patchHttp.POST(rpcBody(jsonBody));
    patchHttp.end();
  }
}

bool sendIR(bool turnOn) {
  IRCode& target = turnOn ? codeOn : codeOff;
  String label = turnOn ? "ON" : "OFF";

  if (!target.valid) {
    Serial.println("[แจ้งเตือน] ยังไม่มีรหัส IR [" + label + "]");
    return false;
  }

  irrecv.disableIRIn();
  delay(20);

  for (uint8_t i = 0; i < IR_REPEAT_COUNT; i++) {
    if (target.protocol != UNKNOWN && target.bits > 0 && target.rawLen <= 120) {
      irsend.send(target.protocol, target.value, target.bits);
    } else if (target.rawLen > 0) {
      irsend.sendRaw(target.raw, target.rawLen, 38);
    }

    if (i < IR_REPEAT_COUNT - 1) {
      delay(IR_REPEAT_DELAY_MS);
    }
  }

  Serial.println(">>> ยิงรหัส [" + label + "] ซ้ำ " + String(IR_REPEAT_COUNT) + " รอบแล้ว");
  delay(80);
  irrecv.enableIRIn(true);
  return true;
}

void captureIR() {
  updateWaitLed();
  if (armMode == 0) return;

  if (irrecv.decode(&results)) {
    uint16_t rawLen = getCorrectedRawLength(&results);
    uint16_t* rawArray = resultToRawArray(&results);

    if (rawLen >= 20 && rawArray != nullptr && rawArray[0] >= 500 && (millis() - lastCaptureMs >= 1000)) {
      lastCaptureMs = millis();

      bool isOn = (armMode == 1);
      IRCode& target = isOn ? codeOn : codeOff;
      const char* ns = isOn ? "aura-ir-on" : "aura-ir-off";
      String cmdLabel = isOn ? "LEARNED_ON" : "LEARNED_OFF";
      String dbCol = isOn ? "captured_ir_on" : "captured_ir_off";

      target.protocol = results.decode_type;
      target.value = results.value;
      target.bits = results.bits;

      uint16_t copyLen = rawLen > 600 ? 600 : rawLen;
      for (uint16_t i = 0; i < copyLen; i++) {
        target.raw[i] = rawArray[i];
      }
      target.rawLen = copyLen;
      target.valid = true;

      saveCode(ns, target);
      armMode = 0;
      bleOwnsLearn = false;
      updateWaitLed();
      bleNotify(cmdLabel);  // LEARNED_ON / LEARNED_OFF

      String encodedIR = serializeIR(target);
      Serial.println("[บันทึกแล้ว] เก็บรหัส [" + cmdLabel + "] และส่งขึ้น Supabase เรียบร้อย");
      patchSupabase("{\"learn_mode\":\"none\",\"online\":true,\"updated_at\":\"now()\",\"last_command\":\"" + cmdLabel + "\",\"" + dbCol + "\":\"" + encodedIR + "\"}");
    }

    delete[] rawArray;
    irrecv.resume();
  }
}

bool parseJsonBool(const String& json, const String& key, bool fallback) {
  int idx = json.indexOf("\"" + key + "\"");
  if (idx < 0) return fallback;
  int colon = json.indexOf(":", idx);
  if (colon < 0) return fallback;
  String part = json.substring(colon + 1, colon + 10);
  part.trim();
  if (part.startsWith("true")) return true;
  if (part.startsWith("false")) return false;
  return fallback;
}

String parseJsonString(const String& json, const String& key, const String& fallback) {
  int idx = json.indexOf("\"" + key + "\"");
  if (idx < 0) return fallback;
  int colon = json.indexOf(":", idx);
  if (colon < 0) return fallback;
  int start = colon + 1;
  while (start < (int)json.length() && (json[start] == ' ' || json[start] == '\t')) {
    start++;
  }
  if (start >= (int)json.length() || json[start] != '"') return fallback;
  int end = json.indexOf("\"", start + 1);
  if (end < 0) return fallback;
  return json.substring(start + 1, end);
}

void restoreIRFromCloud() {
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;

  if (!rpcBegin(http, client, "board_codes")) return;

  if (http.POST(rpcBody()) == 200) {
    String payload = http.getString();
    String onStr = parseJsonString(payload, "captured_ir_on", "");
    String offStr = parseJsonString(payload, "captured_ir_off", "");

    if (deserializeIR(onStr, codeOn)) {
      saveCode("aura-ir-on", codeOn);
      Serial.println("[ซิงก์จากเมล] โหลดรหัส IR [ON] ลงบอร์ดสำเร็จ");
    }
    if (deserializeIR(offStr, codeOff)) {
      saveCode("aura-ir-off", codeOff);
      Serial.println("[ซิงก์จากเมล] โหลดรหัส IR [OFF] ลงบอร์ดสำเร็จ");
    }
  }
  http.end();

  patchSupabase("{\"sync_ir_trigger\":false,\"online\":true,\"updated_at\":\"now()\"}");
}

void syncSupabase() {
  if (WiFi.status() != WL_CONNECTED) {
    setSupabaseLed(false);
    return;
  }

  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;

  if (!rpcBegin(http, client, "board_poll")) {
    setSupabaseLed(false);
    return;
  }

  int httpCode = http.POST(rpcBody());
  if (httpCode == 200) {
    setSupabaseLed(true);

    if (supabaseStatusPrev != 1) {
      supabaseStatusPrev = 1;
      Serial.println("[Supabase] เชื่อมต่อสำเร็จ (LED 2 สว่าง)");
    }

    if (millis() - lastHeartbeatMs >= HEARTBEAT_INTERVAL_MS) {
      lastHeartbeatMs = millis();
      patchSupabase("{\"online\":true,\"updated_at\":\"now()\"}");
    }

    String payload = http.getString();
    bool fanOn = parseJsonBool(payload, "fan_on", false);
    bool fanTrigger = parseJsonBool(payload, "fan_trigger", false);
    bool syncIrTrigger = parseJsonBool(payload, "sync_ir_trigger", false);
    String learnMode = parseJsonString(payload, "learn_mode", "none");

    // 1. ดึงรหัส IR ที่ผูกกับเมลจาก Cloud ลงบอร์ดเมื่อผู้ใช้ล็อคอิน
    if (syncIrTrigger) {
      http.end();
      restoreIRFromCloud();
      return;
    }

    // 2. เช็กคำสั่งรอรับสัญญาณ IR จากเว็บ
    if (learnMode == "on") {
      if (armMode != 1) {
        armMode = 1;
        irrecv.resume();
        updateWaitLed();
        Serial.println("[เว็บสั่ง] รอรับสัญญาณ เปิด (LED 1 สว่าง)");
      }
    } else if (learnMode == "off") {
      if (armMode != 2) {
        armMode = 2;
        irrecv.resume();
        updateWaitLed();
        Serial.println("[เว็บสั่ง] รอรับสัญญาณ ปิด (LED 1 สว่าง)");
      }
    } else if (armMode != 0 && !bleOwnsLearn) {
      armMode = 0;
      updateWaitLed();
      Serial.println("[เว็บสั่ง] ยกเลิกโหมดรอรับสัญญาณ (LED 1 ดับ)");
    }

    // 3. เช็กคำสั่งยิง IR เปิด / ปิด จากเว็บ
    if (fanTrigger) {
      sendIR(fanOn);
      String lastCmd = fanOn ? "ON" : "OFF";
      patchSupabase("{\"fan_trigger\":false,\"online\":true,\"updated_at\":\"now()\",\"last_command\":\"" + lastCmd + "\"}");
    }
  } else {
    setSupabaseLed(false);
    if (supabaseStatusPrev != 0) {
      supabaseStatusPrev = 0;
      Serial.println("[Supabase] เชื่อมต่อไม่สำเร็จ HTTP: " + String(httpCode) + " (LED 2 ดับ)");
    }
  }

  http.end();
}

// ================= BLE =================
void bleNotify(const String& s) {
  if (!staChar) return;
  staChar->setValue(s.c_str());
  staChar->notify();
}

void saveWifi(const String& s, const String& p) {
  prefs.begin("aura-wifi", false);
  prefs.putString("ssid", s);
  prefs.putString("pass", p);
  prefs.end();
}

// callback ทำงานคนละ task จึงแค่ตั้งธงแล้วไปทำใน loop()
class CmdCb : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* c, NimBLEConnInfo& info) override {
    String v = String(c->getValue().c_str());
    v.trim();
    if (v == "ON") bleCmd = 1;
    else if (v == "OFF") bleCmd = 2;
    else if (v == "LEARN_ON") bleCmd = 3;
    else if (v == "LEARN_OFF") bleCmd = 4;
    else if (v == "CLEAR_WIFI") bleCmd = 6;
    else if (v == "LEARN_NONE") bleCmd = 7;
    else if (v.startsWith("WIFI:")) {  // WIFI:ssid,password
      int comma = v.indexOf(',');
      if (comma < 0) return;
      pendSsid = v.substring(5, comma);
      pendPass = v.substring(comma + 1);
      bleCmd = 5;
    }
  }
};

void handleBle() {
  int c = bleCmd;
  if (!c) return;
  bleCmd = 0;

  switch (c) {
    case 1:
      bleNotify(sendIR(true) ? "OK:ON" : "ERR:NO_CODE");
      break;
    case 2:
      bleNotify(sendIR(false) ? "OK:OFF" : "ERR:NO_CODE");
      break;
    case 3:
      bleOwnsLearn = true;
      armMode = 1;
      irrecv.resume();
      updateWaitLed();
      bleNotify("LEARN:ON");
      break;
    case 4:
      bleOwnsLearn = true;
      armMode = 2;
      irrecv.resume();
      updateWaitLed();
      bleNotify("LEARN:OFF");
      break;
    case 7:
      bleOwnsLearn = false;
      armMode = 0;
      updateWaitLed();
      bleNotify("LEARN:NONE");
      break;
    case 5:
      wifiSsid = pendSsid;
      wifiPass = pendPass;
      saveWifi(wifiSsid, wifiPass);
      WiFi.disconnect();
      WiFi.begin(wifiSsid.c_str(), wifiPass.c_str());
      Serial.println("[BLE] ตั้ง Wi-Fi ใหม่: " + wifiSsid);
      bleNotify("WIFI:CONNECTING");
      break;
    case 6:
      wifiSsid = "";
      wifiPass = "";
      saveWifi("", "");
      WiFi.disconnect();
      bleNotify("WIFI:CLEARED");
      break;
  }
}

void setupBle() {
  NimBLEDevice::init("Aura");
  NimBLEServer* server = NimBLEDevice::createServer();
  server->advertiseOnDisconnect(true);

  NimBLEService* svc = server->createService(SVC_UUID);
  NimBLECharacteristic* cmd = svc->createCharacteristic(
      CMD_UUID, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR);
  cmd->setCallbacks(new CmdCb());
  staChar = svc->createCharacteristic(
      STA_UUID, NIMBLE_PROPERTY::NOTIFY | NIMBLE_PROPERTY::READ);
  svc->start();

  NimBLEAdvertising* adv = NimBLEDevice::getAdvertising();
  adv->addServiceUUID(SVC_UUID);
  adv->start();
  Serial.println("[BLE] กำลังโฆษณาชื่อ Aura");
}

void setup() {
  Serial.begin(115200);
  delay(1200);

  pinMode(kLedWaitPin, OUTPUT);
  digitalWrite(kLedWaitPin, LOW);

  pinMode(kLedSupabasePin, OUTPUT);
  digitalWrite(kLedSupabasePin, LOW);

  irrecv.enableIRIn(true);
  irsend.begin();

  loadCode("aura-ir-on", codeOn, "เปิด");
  loadCode("aura-ir-off", codeOff, "ปิด");

  prefs.begin("aura-wifi", true);
  wifiSsid = prefs.getString("ssid", DEFAULT_SSID);
  wifiPass = prefs.getString("pass", DEFAULT_PASS);
  prefs.end();

  WiFi.mode(WIFI_STA);
  if (wifiSsid.length()) {
    WiFi.begin(wifiSsid.c_str(), wifiPass.c_str());
    Serial.println("[Wi-Fi] กำลังเชื่อมต่อ " + wifiSsid);
  } else {
    Serial.println("[Wi-Fi] ยังไม่ได้ตั้งค่า (ส่ง WIFI:ssid,pass ทาง BLE)");
  }

  setupBle();
}

void loop() {
  handleBle();
  captureIR();

  if (WiFi.status() == WL_CONNECTED) {
    if (!wifiConnectedPrev) {
      wifiConnectedPrev = true;
      Serial.println("[Wi-Fi] เชื่อมต่อแล้ว IP: " + WiFi.localIP().toString());
      bleNotify("WIFI:OK " + WiFi.localIP().toString());
    }
    if (millis() - lastSyncMs >= SUPABASE_POLL_MS) {
      lastSyncMs = millis();
      syncSupabase();
    }
  } else {
    setSupabaseLed(false);
    if (wifiConnectedPrev) {
      wifiConnectedPrev = false;
      supabaseStatusPrev = -1;
      Serial.println("[Wi-Fi] หลุดการเชื่อมต่อ (LED 2 ดับ)");
    }
  }
}
