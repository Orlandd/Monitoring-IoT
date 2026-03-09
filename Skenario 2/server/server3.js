import mqtt from "mqtt";
import sistemKontrol from "./sistemKontrol.js";
import sendcontrol from "./sendcontrol.js";
import { startPublisher } from "./publisher.js";
import sendControlUser from "./sendControlUser.js";
import { startSubscriber } from "./subscriber.js";
import ntpClient from "ntp-client";
import express from "express";
import mysql from "mysql2/promise";
import cors from "cors";
const app = express();
app.use(cors());

// Konfigurasi broker dan topik
const brokerUrl = "mqtt://broker.hivemq.com";
const subscriberTopic = "popopo/control/data"; // Dari pengguna
const publisherTopic = "popopo/sensor/data"; // Dari ESP32
const dataesp32Topic = "popopo/sensor/data/esp"; // Dari ESP32
const serverTopic = "popopo/control/server/data"; // Untuk diteruskan ke perangkat

const weatherCodes = {
  0: "Cerah",
  1: "Sebagian cerah",
  2: "Berawan sebagian",
  3: "Mendung",
  45: "Kabut",
  48: "Kabut rime",
  51: "Gerimis ringan",
  53: "Gerimis sedang",
  55: "Gerimis lebat",
  61: "Hujan ringan",
  63: "Hujan sedang",
  65: "Hujan lebat",
  80: "Hujan badai ringan",
  81: "Hujan badai sedang",
  82: "Hujan badai lebat",
  95: "Badai petir ringan",
  96: "Badai petir + hujan es",
  99: "Badai petir kuat + es",
};

async function getWeather() {
  try {
    const lat = -7.547599; // Jakarta
    const lon = 110.816101;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,weathercode`;

    const response = await fetch(url);
    const data = await response.json();

    const weatherCode = data.current.weathercode;
    const kondisi = weatherCodes[weatherCode] || "Tidak diketahui";

    const result = {
      waktu: data.current.time,
      suhu: data.current.temperature_2m,
      kelembaban: data.current.relative_humidity_2m,
      curah_hujan: data.current.precipitation,
      cuaca: kondisi,
    };

    console.log("Data cuaca diperbarui:", result);

    return result;
  } catch (err) {
    console.error("Gagal ambil data cuaca:", err);
    return null;
  }
}

// Data terakhir dari sensor
let lastSensorData = {
  temperature: null,
  humidity: null,
  light: null,
  soilMoisture: null,
  timestamp: null,
};

// Timestamp kontrol otomatis terakhir
let lastSendControlTime = null;

// Koneksi ke MQTT broker
const mqttClient = mqtt.connect(brokerUrl);

// Status auto/manual dari Firestore
let auto = "";

// Waktu sinkron dari NTP
let ntpTimeOffset = 0;

// Konfigurasi koneksi MySQL
const dbConn = await mysql.createPool({
  host: "localhost", // ganti sesuai setting MySQL
  user: "root", // user MySQL
  password: "", // password MySQL
  database: "sensor_iot_mqtt", // nama database
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// ### NTP SYNC ==========================================================
function syncNTP() {
  ntpClient.getNetworkTime("pool.ntp.org", 123, (err, date) => {
    if (err) {
      console.error("❌ Gagal sinkronisasi NTP:", err);
      return;
    }
    const localNow = new Date();
    ntpTimeOffset = date.getTime() - localNow.getTime();
    console.log(
      `[NTP] ✅ Waktu NTP: ${date.toISOString()} | Offset: ${ntpTimeOffset} ms`
    );
  });
}

// Fungsi untuk mendapatkan waktu sinkron
function getSyncedTime() {
  return new Date(Date.now() + ntpTimeOffset);
}

// Jalankan sinkronisasi awal
syncNTP();
// Update setiap 10 menit
setInterval(syncNTP, 10 * 60 * 1000);
// ### NTP SYNC ==========================================================

// ### GET OTOMATIS SQL ======================================================
setInterval(async () => {
  try {
    // Ambil nilai state terbaru
    const [rows] = await dbConn.query(
      "SELECT otomatis FROM kontrol ORDER BY updated_at DESC LIMIT 1"
    );

    if (rows.length > 0) {
      const currentState = rows[0].otomatis;

      // Bandingkan dengan state terakhir
      if (currentState !== auto) {
        console.log(`🔔 otomatis berubah: ${currentState ? "ON" : "OFF"}`);
        auto = currentState;
      }
    }
  } catch (err) {
    console.error("❌ Error query:", err.message);
  }
}, 1000); // cek tiap 2 detik
// ### GET OTOMATIS SQL ======================================================

// ======================================================
// Insert ke MySQL
// ======================================================
async function insertSensorData(data) {
  try {
    const sql = `
      INSERT INTO sensor 
      (temperature, humidity, light, soil, time, weather, awal, akhir, delay) 
      VALUES (?, ?, ?, ?, FROM_UNIXTIME(?), ?, ?, ? ,?)
    `;

    const values = [
      data.temperature,
      data.humidity,
      data.lampu,
      data.soilMoisture,
      data.ntpTimestamp,
      data.weather,
      data.awal,
      data.akhir,
      data.delay,
    ];

    await dbConn.query(sql, values);
    console.log("💾 Data sensor berhasil disimpan ke MySQL");
  } catch (err) {
    console.error("❌ Gagal insert ke MySQL:", err.message);
  }
}

// ### SEND KE ESP32 ==========================================================
startSubscriber(brokerUrl, subscriberTopic, (message) => {
  const dataUser = JSON.parse(message.toString());
  const { dataControl, time } = dataUser;
  const delay = getSyncedTime().getTime() - time;
  console.log(
    `[${getSyncedTime().toISOString()}] Data kontrol manual diterima: ${dataControl} | delay: ${delay} ms`
  );

  const dataControlUser = {
    data: dataControl,
    time: time,
  };

  sendControlUser(JSON.stringify(dataControlUser), mqttClient, serverTopic)
    .then(() => console.log("Kontrol manual terkirim"))
    .catch((err) => console.error("Gagal kirim kontrol manual:", err));
});
// ### SEND KE ESP32 ==========================================================

// MQTT connect
mqttClient.on("connect", () => {
  console.log(`[MQTT] ✅ Terhubung ke broker: ${brokerUrl}`);
  mqttClient.subscribe(dataesp32Topic, (err) => {
    if (err) {
      console.error(
        `[MQTT] ❌ Gagal subscribe ke topik ${dataesp32Topic}:`,
        err
      );
    } else {
      console.log(`[MQTT] 📥 Berlangganan ke topik: ${dataesp32Topic}`);
    }
  });
});

// MQTT message
mqttClient.on("message", async (topic, message) => {
  if (topic === dataesp32Topic) {
    try {
      const data = JSON.parse(message.toString());
      const { suhu, kelembapan, lampu, tanah, time } = data;
      console.log(
        `[MQTT] 📥 Pesan diterima dari topik ${topic}: ${message.toString()}`
      );

      if (
        typeof suhu === "number" &&
        typeof kelembapan === "number" &&
        typeof tanah === "number"
      ) {
        const weather = await getWeather();
        const delay = getSyncedTime().getTime() - time;

        // Simpan data terakhir
        lastSensorData = {
          temperature: suhu,
          humidity: kelembapan,
          lampu: lampu,
          soilMoisture: tanah,
          timestamp: getSyncedTime(),
          ntpTimestamp: getSyncedTime().getTime(),
          awal: time,
          akhir: delay + time,
          delay: delay,
          weather: JSON.stringify(weather),
        };

        startPublisher(brokerUrl, publisherTopic, {
          lampu: lampu,
          suhu: suhu,
          kelembapan: kelembapan,
          tanah: tanah,
          time: time,
          weather: JSON.stringify(weather),
        });

        insertSensorData(lastSensorData);

        console.log(
          `[MQTT] 📊 Data diterima: ${JSON.stringify(
            lastSensorData
          )} || delay: ${delay} ms`
        );

        // Jalankan logika fuzzy kontrol
        const control = sistemKontrol(suhu, kelembapan, lampu, tanah);
        console.log(`[SISTEM KONTROL] 🔧 Output: ${JSON.stringify(control)}`);

        if (auto === true || auto === "ON" || auto === 1) {
          const now = getSyncedTime();
          if (
            !lastSendControlTime ||
            now - lastSendControlTime >= 15 * 60 * 1000
          ) {
            sendcontrol(
              control.kipas,
              control.lampu,
              control.penyiram,
              brokerUrl,
              serverTopic
            )
              .then((response) => {
                lastSendControlTime = now;
                console.log(
                  `[KONTROL] ✅ Perintah otomatis dikirim: ${response}`
                );
              })
              .catch((error) => {
                console.error(`[KONTROL] ❌ Gagal mengirim perintah: ${error}`);
              });
          } else {
            const nextAllowed = new Date(
              lastSendControlTime.getTime() + 15 * 60 * 1000
            );
            console.log(
              `[INFO] ⏳ Kontrol otomatis ditunda hingga: ${nextAllowed.toISOString()}`
            );
          }
        }
      } else {
        console.warn("[MQTT] ⚠️ Format data tidak valid:", data);
      }
    } catch (err) {
      console.error("[MQTT] ❌ Gagal parsing pesan:", err);
    }
  }
});

mqttClient.on("error", (err) => {
  console.error("[MQTT] ❌ Koneksi error:", err);
});

app.get("/time", (req, res) => {
  res.json({ serverTime: getSyncedTime().getTime() });
});

app.listen(4000, "0.0.0.0", () =>
  console.log("⏱️ Time API running on port 4000")
);
