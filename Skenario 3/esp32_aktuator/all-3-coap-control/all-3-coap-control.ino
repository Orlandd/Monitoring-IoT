#include <WiFi.h>
#include <WiFiUdp.h>
#include <coap-simple.h>
#include <ArduinoJson.h>
#include "time.h"

// --- Konfigurasi WiFi ---
const char* ssid = "MI 11X";
const char* password = "qwerty098";

// --- Setup pin kontrol ---
const int ledPin = 2;        // Lampu
const int relay1Pin = 26;    // Penyiram
const int relay2Pin = 27;    // Kipas
const int relay3Pin = 25;    // Lampu

bool lampuStatus = false;
bool kipasStatus = false;
bool penyiramStatus = false;

WiFiUDP udp;
Coap coap(udp);

// --- Sinkronisasi waktu ---
uint64_t lastT1 = 0;
long timeOffset = 0;

// --- Fungsi waktu dengan koreksi offset ---
uint64_t getNowMillis() {
  struct timeval tv;
  gettimeofday(&tv, nullptr);
  return (uint64_t)tv.tv_sec * 1000 + (tv.tv_usec / 1000) + timeOffset;
}

String getFormattedTime() {
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo)) return "WAKTU TIDAK TERSEDIA";
  char buf[30];
  strftime(buf, sizeof(buf), "%Y-%m-%d %H:%M:%S", &timeinfo);
  return String(buf);
}

// --- Handler respons CoAP untuk /sync-time ---
void coap_response_handler(CoapPacket &packet, IPAddress remoteIp, int remotePort) {
  Serial.println("📩 Respons CoAP diterima:");
  String payloadStr;
  for (int i = 0; i < packet.payloadlen; i++) {
    payloadStr += (char)packet.payload[i];
  }
  Serial.println(payloadStr);

  StaticJsonDocument<200> doc;
  DeserializationError error = deserializeJson(doc, payloadStr);
  if (error) {
    Serial.println("❌ Gagal parsing JSON.");
    return;
  }

  if (doc.containsKey("T2") && doc.containsKey("T3")) {
    uint64_t T2 = doc["T2"];
    uint64_t T3 = doc["T3"];
    uint64_t T4 = getNowMillis();
    uint64_t T1 = lastT1;

    long offset = ((long)(T2 - T1) + (long)(T3 - T4)) / 2;
    timeOffset = offset;

    Serial.print("🕒 Offset waktu tersimpan (ms): ");
    Serial.println(timeOffset);
  }
}

// --- Sinkronisasi offset waktu ke server ---
void syncTimeWithServer() {
  Serial.println("⏱️ Sinkronisasi waktu offset dengan server...");
  lastT1 = getNowMillis();
  coap.get(WiFi.gatewayIP(), 5683, "sync-time"); // Ganti IP jika perlu
}

// --- Handler untuk kontrol dari server ---
void controlHandler(CoapPacket &packet, IPAddress ip, int port) {
  String payloadStr;
  for (int i = 0; i < packet.payloadlen; i++) {
    payloadStr += (char)packet.payload[i];
  }

  Serial.println("📩 CoAP Diterima:");
  Serial.println(payloadStr);

  // Parsing JSON
  StaticJsonDocument<256> doc;
  DeserializationError error = deserializeJson(doc, payloadStr);
  if (error) {
    Serial.print("❌ Gagal parsing JSON: ");
    Serial.println(error.c_str());
    return;
  }

  String dataStr = doc["data"] | "";
  dataStr.toLowerCase();

  uint64_t timeFromServer = 0;
  if (doc["time"].is<uint64_t>()) {
    timeFromServer = doc["time"].as<uint64_t>();
  } else if (doc["time"].is<long long>()) {
    timeFromServer = doc["time"].as<long long>();
  } else if (doc["time"].is<unsigned long>()) {
    timeFromServer = (uint64_t)doc["time"].as<unsigned long>();
  }

  uint64_t nowMs = getNowMillis();
  long long delayMs = (long long)(nowMs - timeFromServer);

  Serial.printf("⏱️ Delay: %lld ms\n", delayMs);
  Serial.print("🕒 Waktu: ");
  Serial.println(getFormattedTime());

  bool delayValid = (delayMs >= 0 && delayMs < 10 * 60 * 1000); // 10 menit
  bool adaPerintah = false;

  if (dataStr.indexOf("lampu-on") != -1) {
    lampuStatus = true; adaPerintah = true;
  }
  if (dataStr.indexOf("lampu-off") != -1) {
    lampuStatus = false; adaPerintah = true;
  }
  if (dataStr.indexOf("kipas-on") != -1) {
    kipasStatus = true; adaPerintah = true;
  }
  if (dataStr.indexOf("kipas-off") != -1) {
    kipasStatus = false; adaPerintah = true;
  }
  if (dataStr.indexOf("penyiram-on") != -1) {
    penyiramStatus = true; adaPerintah = true;
  }
  if (dataStr.indexOf("penyiram-off") != -1) {
    penyiramStatus = false; adaPerintah = true;
  }

  // Output
  digitalWrite(relay3Pin, lampuStatus ? LOW : HIGH);
  digitalWrite(relay1Pin, penyiramStatus ? LOW : HIGH);
  digitalWrite(relay2Pin, kipasStatus ? LOW : HIGH);

  // Respons ke server
  String response;
  if (adaPerintah) {
    response = "RESPON: LAMPU=" + String(lampuStatus ? "ON" : "OFF") +
               " | KIPAS=" + String(kipasStatus ? "ON" : "OFF") +
               " | PENYIRAM=" + String(penyiramStatus ? "ON" : "OFF") +
               " | DELAY=" + (delayValid ? String((long)delayMs) + " ms" : "TIDAK VALID") +
               " | WAKTU=" + getFormattedTime();
  } else {
    response = "RESPON: TIDAK ADA PERINTAH COCOK";
  }

  Serial.println("📤 Kirim Respons:");
  Serial.println(response);
  coap.sendResponse(ip, port, packet.messageid, response.c_str(), response.length());
}

// --- Setup ---
void setup() {
  Serial.begin(115200);
  pinMode(relay3Pin, OUTPUT);
  pinMode(relay1Pin, OUTPUT);
  pinMode(relay2Pin, OUTPUT);
  digitalWrite(relay3Pin, HIGH);
  digitalWrite(relay1Pin, HIGH);
  digitalWrite(relay2Pin, HIGH);

  WiFi.begin(ssid, password);
  Serial.print("📡 Menghubungkan ke WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n✅ WiFi Terhubung");
  Serial.print("📶 IP: ");
  Serial.println(WiFi.localIP());

  configTime(7 * 3600, 0, "pool.ntp.org", "time.nist.gov");
  Serial.print("⏳ Sinkronisasi waktu");
  while (time(nullptr) < 1000000000) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n⏰ Waktu tersinkron");

  coap.server(controlHandler, "relay");
  coap.response(coap_response_handler);
  coap.start();

  syncTimeWithServer();  // Sinkronisasi awal
}

// --- Loop ---
void loop() {
  coap.loop();

  // Sinkronisasi offset ulang tiap 5 menit
  static unsigned long lastSync = 0;
  if (millis() - lastSync > 5 * 60 * 1000) {
    lastSync = millis();
    syncTimeWithServer();
  }
}
