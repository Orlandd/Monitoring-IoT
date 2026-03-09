#include <WiFi.h>
#include <WiFiUdp.h>
#include <coap-simple.h>
#include <DHT.h>
#include <time.h>
#include <ArduinoJson.h>

// --- Konfigurasi WiFi ---
const char* ssid = "MI 11X";
const char* password = "qwerty098";

// --- Konfigurasi Server CoAP ---
IPAddress server(10, 26, 21, 242); // Ganti dengan IP server CoAP Anda
const int serverPort = 5683;

// --- Konfigurasi Sensor DHT ---
#define DHTPIN 21
#define DHTTYPE DHT22
#define LDR_PIN 33
#define SOIL_PIN 32

DHT dht(DHTPIN, DHTTYPE);
WiFiUDP Udp;
Coap coap(Udp);

// Fungsi untuk waktu saat ini dalam epoch ms (UTC)
uint64_t getNowMillis() {
  struct timeval tv;
  gettimeofday(&tv, nullptr);
  return (uint64_t)tv.tv_sec * 1000 + (tv.tv_usec / 1000);
}

// --- Timing ---
unsigned long previousMillis = 0;
const long interval = 15000; // 30 detik

// --- Offset Sinkronisasi ---
uint64_t lastT1 = 0;
long timeOffset = 0; // offset dalam ms

// --- Deklarasi Fungsi ---
void connectWiFi();
void sendSensorData();
void syncTimeWithServer();
void coap_response_handler(CoapPacket &packet, IPAddress remoteIp, int remotePort);

// --- Setup ---
void setup() {
  Serial.begin(115200);
  dht.begin();
  connectWiFi();

  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  Serial.println("🕒 Menunggu sinkronisasi waktu NTP...");
  while (time(nullptr) < 100000) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n✅ Waktu tersinkron!");

  coap.start();
  coap.response(coap_response_handler);

  // Sinkronisasi offset waktu dengan server
  lastT1 = getNowMillis();
  syncTimeWithServer();

  Serial.println("Setup selesai.");
}

// --- Loop ---
void loop() {
  coap.loop();

  unsigned long currentMillis = millis();
  if (currentMillis - previousMillis >= interval) {
    previousMillis = currentMillis;
    sendSensorData();
  }
}

// --- WiFi ---
void connectWiFi() {
  Serial.print("Menghubungkan ke ");
  Serial.println(ssid);
  WiFi.begin(ssid, password);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println("\nWiFi terhubung!");
  Serial.print("Alamat IP: ");
  Serial.println(WiFi.localIP());
}

// --- Kirim Data Sensor ---
void sendSensorData() {
  float suhu = dht.readTemperature();
  float hum = dht.readHumidity();
  int ldr = analogRead(LDR_PIN);
  int soil = analogRead(SOIL_PIN);

  if (isnan(suhu) || isnan(hum)) {
    Serial.println("❌ Gagal membaca sensor DHT.");
    return;
  }

  uint64_t waktuSekarang = getNowMillis() + timeOffset;
  char payload[200];
  int chars_written = snprintf(payload, sizeof(payload),
    "{\"temperature\":%.1f,\"humidity\":%.1f,\"light\":%d,\"soilMoisture\":%d,\"time\":%llu}",
    suhu, hum, ldr, soil, waktuSekarang);

  if (chars_written < 0 || chars_written >= sizeof(payload)) {
    Serial.println("❗ Payload error atau terlalu panjang");
    return;
  }

  Serial.print("Payload: ");
  Serial.println(payload);
  Serial.println("Mengirim data ke server CoAP...");

  int result = coap.put(server, serverPort, "sensor/dht", payload);
  if (result == 0) {
    Serial.println("✅ Data berhasil dikirim");
  } else {
    Serial.print("❌ Gagal kirim data. Kode error: ");
    Serial.println(result);
  }

  Serial.print("Sisa Heap: ");
  Serial.println(ESP.getFreeHeap());
}

// --- Sinkronisasi Waktu via CoAP ---
void syncTimeWithServer() {
  Serial.println("⏱️ Memulai sinkronisasi waktu (offset)...");
  coap.get(server, serverPort, "sync-time"); // GET ke /sync-time
}

// --- Handler Respons CoAP ---
void coap_response_handler(CoapPacket &packet, IPAddress remoteIp, int remotePort) {
  Serial.println("📩 Respons CoAP diterima:");
  Serial.print("  Dari: ");
  Serial.print(remoteIp);
  Serial.print(":");
  Serial.println(remotePort);
  Serial.print("  Tipe: ");
  Serial.println(packet.type);
  Serial.print("  Kode: ");
  Serial.println(packet.code);

  if (packet.payloadlen > 0) {
    String payloadStr;
    for (int i = 0; i < packet.payloadlen; i++) {
      payloadStr += (char)packet.payload[i];
    }
    Serial.print("  Payload: ");
    Serial.println(payloadStr);

    // Parsing JSON respons dari /sync-time
    if (payloadStr.startsWith("{")) {
      StaticJsonDocument<200> doc;
      DeserializationError error = deserializeJson(doc, payloadStr);
      if (!error) {
        if (doc.containsKey("T2") && doc.containsKey("T3")) {
          uint64_t T2 = doc["T2"];
          uint64_t T3 = doc["T3"];
          uint64_t T4 = getNowMillis(); // Saat respons diterima
          uint64_t T1 = lastT1;

          long offset = ((long)(T2 - T1) + (long)(T3 - T4)) / 2;
          timeOffset = offset;

          Serial.print("🕒 Offset waktu (ms): ");
          Serial.println(timeOffset);
        }
      } else {
        Serial.println("❌ Gagal parsing JSON dari server.");
      }
    }
  }
}
