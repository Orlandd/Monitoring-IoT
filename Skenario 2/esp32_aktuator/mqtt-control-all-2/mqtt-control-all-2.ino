#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include "time.h"

// --- Konfigurasi WiFi dan MQTT ---
const char* ssid = "MI 11X";
const char* password = "qwerty098";
const char* mqtt_server = "broker.hivemq.com";
const int mqtt_port = 1883;
const char* topic = "popopo/control/server/data";

// --- Setup pin ---
const int ledPin = 2;        // Lampu
const int relay1Pin = 26;    // Penyiram
const int relay2Pin = 27;    // Kipas
const int relay3Pin = 25;    // Lampu

WiFiClient espClient;
PubSubClient client(espClient);

// --- Status global perangkat ---
bool lampuStatus = false;
bool kipasStatus = false;
bool penyiramStatus = false;

// --- Fungsi waktu ---
long long getNowMillis() {
  time_t now;
  time(&now);
  return (long long)now * 1000;
}

String getFormattedTime() {
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo)) {
    return "WAKTU TIDAK TERSEDIA";
  }
  char buf[30];
  strftime(buf, sizeof(buf), "%Y-%m-%d %H:%M:%S", &timeinfo);
  return String(buf);
}

// --- Callback MQTT ---
void callback(char* topic, byte* message, unsigned int length) {
  Serial.print("📩 Pesan diterima di topik: ");
  Serial.println(topic);

  String payloadStr;
  for (unsigned int i = 0; i < length; i++) {
    payloadStr += (char)message[i];
  }

  Serial.print("📦 Payload: ");
  Serial.println(payloadStr);

  // --- Parsing JSON ---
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
  } else {
    Serial.println("⚠️ Gagal membaca 'time' dari JSON. Nilai default = 0");
  }

  uint64_t nowMs = getNowMillis();
  long long delayMs = (long long)(nowMs - timeFromServer);

  Serial.printf("⏱️ Delay: %lld ms\n", delayMs);
  Serial.printf("📆 Epoch ESP32 (UTC): %llu ms\n", nowMs);
  Serial.print("🕒 Waktu ESP32: ");
  Serial.println(getFormattedTime());

  // --- Validasi delay ---
  bool delayValid = (delayMs >= 0 && delayMs < 10 * 60 * 1000); // max 10 menit
  if (!delayValid) {
    Serial.println("⚠️ Timestamp dari server kemungkinan tidak valid.");
  }

  // --- Eksekusi status persist ---
  bool adaPerintah = false;

  if (dataStr.indexOf("lampu-on") != -1) {
    lampuStatus = true;
    adaPerintah = true;
  }
  if (dataStr.indexOf("lampu-off") != -1) {
    lampuStatus = false;
    adaPerintah = true;
  }

  if (dataStr.indexOf("kipas-on") != -1) {
    kipasStatus = true;
    adaPerintah = true;
  }
  if (dataStr.indexOf("kipas-off") != -1) {
    kipasStatus = false;
    adaPerintah = true;
  }

  if (dataStr.indexOf("penyiram-on") != -1) {
    penyiramStatus = true;
    adaPerintah = true;
  }
  if (dataStr.indexOf("penyiram-off") != -1) {
    penyiramStatus = false;
    adaPerintah = true;
  }

  // Set output sesuai status terakhir
  digitalWrite(relay3Pin, lampuStatus ? LOW : HIGH);
  digitalWrite(relay1Pin, penyiramStatus ? LOW : HIGH); // relay aktif LOW
  digitalWrite(relay2Pin, kipasStatus ? LOW : HIGH);

  // Kirim respons MQTT
  char response[300];
  if (adaPerintah) {
    snprintf(response, sizeof(response),
             "RESPON: LAMPU=%s | KIPAS=%s | PENYIRAM=%s - DELAY: %s - WAKTU: %s",
             lampuStatus ? "ON" : "OFF",
             kipasStatus ? "ON" : "OFF",
             penyiramStatus ? "ON" : "OFF",
             delayValid ? String(delayMs + " ms").c_str() : "TIDAK VALID",
             getFormattedTime().c_str());
    client.publish("popopo/control/response", response);
  } else {
    Serial.println("⚠️ Tidak ada perintah yang cocok.");
    client.publish("popopo/control/response", "RESPON: TIDAK ADA PERINTAH COCOK");
  }
}

// --- Reconnect MQTT jika putus ---
void reconnect() {
  while (!client.connected()) {
    Serial.print("🔄 Menghubungkan ke MQTT...");
    String clientId = "ESP32Client-" + String(random(0xffff), HEX);
    if (client.connect(clientId.c_str())) {
      Serial.println("✅ Terhubung");
      client.subscribe(topic);
    } else {
      Serial.print("❌ Gagal, rc=");
      Serial.print(client.state());
      Serial.println(" | Coba lagi dalam 5 detik");
      delay(5000);
    }
  }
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

  // Sinkronisasi waktu NTP (UTC+7)
  configTime(7 * 3600, 0, "pool.ntp.org", "time.nist.gov");
  Serial.print("⏳ Sinkronisasi waktu");
  while (time(nullptr) < 1000000000) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n⏰ Waktu tersinkron");

  client.setServer(mqtt_server, mqtt_port);
  client.setCallback(callback);
}

// --- Loop utama ---
void loop() {
  if (!client.connected()) {
    reconnect();
  }
  client.loop();
}
