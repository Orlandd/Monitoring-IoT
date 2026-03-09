#include <WiFi.h>
#include <PubSubClient.h>
#include <DHT.h>
#include <time.h>   

// WiFi credentials
const char *ssid = "MI 11X";
const char *password = "qwerty098";

// MQTT Broker settings
const char *mqtt_server = "broker.hivemq.com";
const int mqtt_port = 1883;
const char *mqtt_user = "";       // kosongkan jika tanpa autentikasi
const char *mqtt_password = "";   // kosongkan jika tanpa autentikasi

// DHT Sensor settings
#define DHT_PIN 21
#define DHT_TYPE DHT22
#define LDR_PIN 33
#define SOIL_PIN 32

// Reconnection settings
#define WIFI_RECONNECT_ATTEMPTS 20
#define WIFI_RECONNECT_DELAY 500
#define MQTT_RECONNECT_DELAY 5000
#define SENSOR_READ_INTERVAL 15000 // 30 detik

WiFiClient espClient;
PubSubClient client(espClient);
DHT dht(DHT_PIN, DHT_TYPE);

uint64_t getNowMillis() {
  struct timeval tv;
  gettimeofday(&tv, nullptr);  // Waktu UTC (bukan millis() sejak boot)
  return (uint64_t)tv.tv_sec * 1000 + (tv.tv_usec / 1000);
}

volatile bool wifiTerhubung = false;
unsigned long lastMsgTime = 0;

void setup_wifi() {
  Serial.println();
  Serial.print("Menghubungkan ke WiFi: ");
  Serial.println(ssid);

  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < WIFI_RECONNECT_ATTEMPTS) {
    delay(WIFI_RECONNECT_DELAY);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    wifiTerhubung = true;
    Serial.println("\nWiFi terhubung!");
    Serial.print("Alamat IP: ");
    Serial.println(WiFi.localIP());
  } else {
    wifiTerhubung = false;
    Serial.println("\nGagal menghubungkan WiFi!");
  }
}

void reconnect_wifi() {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi terputus, mencoba reconnect...");
    wifiTerhubung = false;
    WiFi.disconnect();
    delay(100);
    WiFi.begin(ssid, password);

    int attempts = 0;
    while (WiFi.status() != WL_CONNECTED && attempts < WIFI_RECONNECT_ATTEMPTS) {
      delay(WIFI_RECONNECT_DELAY);
      Serial.print(".");
      attempts++;
    }

    if (WiFi.status() == WL_CONNECTED) {
      wifiTerhubung = true;
      Serial.println("\nWiFi reconnect berhasil!");
    } else {
      Serial.println("\nWiFi reconnect gagal.");
    }
  } else {
    wifiTerhubung = true;
  }
}

void reconnect_mqtt() {
  while (!client.connected()) {
    Serial.print("Attempting MQTT connection...");
    
    String clientId = "ESP32Client-";
    clientId += String(random(0xffff), HEX);

    if (client.connect(clientId.c_str(), mqtt_user, mqtt_password)) {
      Serial.println("connected");
    } else {
      Serial.print("failed, rc=");
      Serial.print(client.state());
      Serial.printf(" try again in %d seconds\n", MQTT_RECONNECT_DELAY/1000);
      delay(MQTT_RECONNECT_DELAY);
    }
  }
}

void send_sensor_data() {
  float suhu = dht.readTemperature();
  float hum = dht.readHumidity();
  int ldr = analogRead(LDR_PIN);       // 0-4095 (semakin terang, semakin rendah)
  int soil = analogRead(SOIL_PIN);     // 0-4095 (semakin basah, semakin rendah)
  uint64_t waktuSekarang = getNowMillis();
  long waktuLong = (long)waktuSekarang;

  // Validasi pembacaan sensor
  if (isnan(suhu) || isnan(hum) || suhu > 60.0 || hum > 100.0) {
    Serial.println("Pembacaan sensor DHT tidak valid!");
    return;
  }

  // Format data sebagai JSON
  char payload[200];  // pastikan buffer cukup besar
  snprintf(payload, sizeof(payload),
          "{\"suhu\":%.1f,\"kelembapan\":%.1f,\"tanah\":%d,\"lampu\":%d,\"time\":%llu}",
          suhu, hum, soil, ldr, (unsigned long long)waktuSekarang);


  Serial.print("Mengirim data: ");
  Serial.println(payload);

  // Publikasikan data
  if (client.publish("popopo/sensor/data/esp", payload)) {
    Serial.println("Data berhasil dikirim ke MQTT");
  } else {
    Serial.println("Gagal mengirim data ke MQTT");
  }

  Serial.printf("Memori tersedia: %d bytes\n", ESP.getFreeHeap());
}

void setup() {
  Serial.begin(115200);
  while (!Serial); // Tunggu serial monitor untuk boards tertentu
  
  // Inisialisasi random seed
  randomSeed(micros());
  
  // Inisialisasi sensor DHT
  dht.begin();
  delay(100); // Beri waktu untuk sensor
  
  // Setup WiFi
  setup_wifi();

  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  Serial.println("🕒 Menunggu sinkronisasi waktu NTP...");
  while (time(nullptr) < 100000) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n✅ Waktu tersinkron!");

  
  // Setup MQTT
  client.setServer(mqtt_server, mqtt_port);
  client.setKeepAlive(60); // Set keepalive 60 detik
  
  Serial.println("Setup selesai");
}

void loop() {
  // Kelola koneksi WiFi
  if (!wifiTerhubung) {
    reconnect_wifi();
  }

  // Kelola koneksi MQTT hanya jika WiFi terhubung
  if (wifiTerhubung) {
    if (!client.connected()) {
      reconnect_mqtt();
    }
    client.loop();
  }

  // Baca dan kirim data sensor secara periodik
  unsigned long now = millis();
  if (now - lastMsgTime > SENSOR_READ_INTERVAL) {
    lastMsgTime = now;
    
    if (wifiTerhubung && client.connected()) {
      send_sensor_data();
    } else {
      Serial.println("Skipping sensor read - no connection");
    }
  }

  // Delay kecil untuk mengurangi beban CPU
  delay(100);
}