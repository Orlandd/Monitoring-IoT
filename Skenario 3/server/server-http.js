import coap from "coap";
import express from "express";
import ntpClient from "ntp-client";
import sistemKontrol from "./sistemKontrol.js";
import sendControlUser from "./sendControlUser.js";
import mysql from "mysql2/promise";
import cors from "cors";

// ======================================================
// Konfigurasi Server & Integrasi
// ======================================================

// --- HTTP Server untuk Vue.js ---
const app = express();
app.use(express.json());
app.use(cors());

// --- Konfigurasi NTP ---
const NTP_SERVER = "pool.ntp.org";
const NTP_SYNC_INTERVAL = 5 * 60 * 1000; // 5 menit
let ntpOffset = 0;
let lastNtpSync = 0;
let ntpSyncCount = 0;

// --- Data terakhir & mode kontrol ---
let lastSensorData = {
  temperature: null,
  humidity: null,
  light: null,
  soilMoisture: null,
  timestamp: null,
};
let auto = ""; // "on" / "off"
let lastSendControlTime = null;

let DataSensor = {};

// Konfigurasi koneksi MySQL
const dbConn = await mysql.createPool({
  host: "localhost", // ganti sesuai setting MySQL
  user: "root", // user MySQL
  password: "", // password MySQL
  database: "sensor_iot_http", // nama database
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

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
    const lat = -7.547599;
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

// ======================================================
// Fungsi Utilitas
// ======================================================

function getNtpTime() {
  return Date.now() + ntpOffset;
}

// ======================================================
// Sinkronisasi Waktu NTP
// ======================================================

async function syncWithNtp() {
  try {
    console.log(
      `[${new Date().toISOString()}] 🕐 Sinkronisasi dengan NTP server...`
    );

    const ntpTime = await new Promise((resolve, reject) => {
      ntpClient.getNetworkTime(NTP_SERVER, 123, (err, date) => {
        if (err) reject(err);
        else resolve(date.getTime());
      });
    });

    const localTime = Date.now();
    ntpOffset = ntpTime - localTime;
    lastNtpSync = localTime;
    ntpSyncCount++;

    console.log(`[${new Date().toISOString()}] ✅ NTP sync berhasil:`);
    console.log(`  Local time: ${new Date(localTime).toISOString()}`);
    console.log(`  NTP time:   ${new Date(ntpTime).toISOString()}`);
    console.log(`  Offset:     ${ntpOffset}ms`);

    return true;
  } catch (error) {
    console.error(
      `[${new Date().toISOString()}] ❌ NTP sync gagal:`,
      error.message
    );
    return false;
  }
}

function setupPeriodicNtpSync() {
  // Sync pertama
  syncWithNtp();

  // Sync berkala
  setInterval(syncWithNtp, NTP_SYNC_INTERVAL);
}

// =====================================================
//
// ====================================================
function updatesensorData(data) {
  DataSensor = data;
}

// ======================================================
// Insert ke MySQL
// ======================================================
async function insertSensorData(data) {
  try {
    const sql = `
      INSERT INTO sensor 
      (temperature, humidity, light, soil, time, delay, awal, akhir, weather) 
      VALUES (?, ?, ?, ?, FROM_UNIXTIME(?), ?, ?, ?, ?)
    `;

    const values = [
      data.temperature,
      data.humidity,
      data.light,
      data.soilMoisture,
      data.ntpTimestamp,
      data.networkDelay,
      data.awal,
      data.akhir,
      data.weather,
    ];

    await dbConn.query(sql, values);
    console.log("💾 Data sensor berhasil disimpan ke MySQL");
  } catch (err) {
    console.error("❌ Gagal insert ke MySQL:", err.message);
  }
}

coap.parameters.exchangeLifetime = 30;
// ======================================================
// CoAP Server
// ======================================================

const server = coap.createServer();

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

// ======================================================
// Handler Request CoAP
// ======================================================

server.on("request", async (req, res) => {
  try {
    const { url, method, payload } = req;

    if (url === "/sync-time" && method === "GET") {
      try {
        const T2 = getNtpTime();
        const localT2 = Date.now();

        setTimeout(() => {
          try {
            const T3 = getNtpTime();
            const localT3 = Date.now();

            res.setOption("Content-Format", "application/json");
            res.code = "2.05";
            res.end(
              JSON.stringify({
                T2,
                T3,
                localT2,
                localT3,
                ntpOffset,
                lastNtpSync,
                ntpSyncAge: Date.now() - lastNtpSync,
                ntpServer: NTP_SERVER,
                timeSource: "ntp",
              })
            );
          } catch (e) {
            console.error("❌ Error di /sync-time:", e.message);
            res.code = "5.00";
            res.end("Internal Error");
          }
        }, 10);
        return;
      } catch (e) {
        console.error("❌ Error sync-time:", e.message);
        res.code = "5.00";
        res.end("Internal Error");
      }
    }

    if (url === "/sensor/dht" && method === "PUT") {
      try {
        const receiveTime = getNtpTime();
        const localReceiveTime = Date.now();
        const data = JSON.parse(payload.toString());

        const delay = receiveTime - data.time;
        const localDelay = localReceiveTime - data.time;

        // console.log(
        //   `[${new Date(
        //     receiveTime
        //   ).toISOString()}] 📩 Data sensor diterima | NTP delay: ${delay} ms | Local delay: ${localDelay} ms`
        // );

        console.log(
          `[${new Date(
            receiveTime
          ).toISOString()}] 📩 Data sensor diterima | delay: ${delay} ms`
        );

        if (
          typeof data.temperature === "number" &&
          typeof data.humidity === "number" &&
          typeof data.light === "number" &&
          typeof data.soilMoisture === "number"
        ) {
          res.code = "2.04";
          res.end("✅ Data sensor berhasil diterima");
          const weather = await getWeather();

          lastSensorData = {
            ...data,
            timestamp: new Date(receiveTime),
            ntpTimestamp: receiveTime,
            localTimestamp: localReceiveTime,
            networkDelay: delay,
            localDelay,
            awal: data.time,
            akhir: receiveTime,
            weather: JSON.stringify(weather),
          };

          updatesensorData({
            lampu: data.light,
            suhu: data.temperature,
            kelembapan: data.humidity,
            tanah: data.soilMoisture,
            time: data.time,
            receiveTime: getNtpTime(),
            localTime: localReceiveTime,
            weather: JSON.stringify(weather),
          });

          // Insert MySQL
          await insertSensorData(lastSensorData);

          const control = sistemKontrol(
            data.temperature,
            data.humidity,
            data.light,
            data.soilMoisture
          );

          // Kontrol otomatis
          try {
            if (auto == 1) {
              const now = receiveTime;
              const lastControlTime = lastSendControlTime || 0;

              if (now - lastControlTime >= 60_000) {
                const controlPayload = {
                  data: `kipas-${control.kipas} lampu-${control.lampu} penyiram-${control.penyiram}`,
                  time: now,
                  ntpOffset,
                };

                sendControlUser(JSON.stringify(controlPayload));
                lastSendControlTime = now;

                console.log(
                  `[${new Date(now).toISOString()}] 📤 Kontrol dikirim: ${
                    controlPayload.data
                  }`
                );
              } else {
                const waitTime = 60_000 - (now - lastControlTime);
                console.log(
                  `[${new Date(now).toISOString()}] ⏳ Tunggu ${Math.round(
                    waitTime / 1000
                  )}s untuk kontrol berikutnya...`
                );
              }
            }
          } catch (e) {
            console.error("❌ Error kontrol otomatis:", e.message);
          }
        } else {
          res.code = "4.00";
          res.end("❌ Format data sensor salah");
        }
      } catch (e) {
        console.error("❌ Payload tidak valid:", e.message);
        res.code = "4.00"; // Bad Request
        res.end("❌ Payload bukan JSON");
      }
      return;
    }

    res.code = "4.04";
    res.end("❌ Endpoint tidak ditemukan");
  } catch (error) {
    console.error("🔥 Server Error:", error.message);
    res.code = "5.00";
    res.end("❌ Internal Server Error");
  }
});

// ======================================================
// Logging & Error Handling
// ======================================================

server.on("before", (req, res) => {
  console.log(
    `[${new Date(getNtpTime()).toISOString()}] 📥 ${req.method} ${req.url}`
  );
});

server.on("error", (err) => {
  console.error("❌ Server CoAP Error:", err);
});

// ======================================================
// Jalankan Server CoAP
// ======================================================

server.listen(() => {
  const address = server._sock.address();
  console.log(
    `✅ CoAP server aktif di coap://${address.address}:${address.port}`
  );
  console.log("📡 Endpoint tersedia:");
  console.log(
    "  - GET  /sync-time       → Sinkronisasi waktu ESP32 (dengan NTP)"
  );
  console.log("  - PUT  /sensor/dht      → Kirim data sensor");
  console.log("  - GET  /sensor/dht      → Ambil data sensor terakhir");
  console.log("  - POST /ntp-sync        → Force sinkronisasi NTP");
  console.log("  - GET  /ntp-status      → Status sinkronisasi NTP");
  console.log("  - GET  /stats           → Statistik server");
  console.log(`🕐 NTP Server: ${NTP_SERVER}`);
  console.log(`🔄 Sync Interval: ${NTP_SYNC_INTERVAL / 1000 / 60} menit`);

  setupPeriodicNtpSync();
});

// ======================================================
// Monitoring & Shutdown
// ======================================================

setInterval(() => {
  const syncAge = lastNtpSync ? Date.now() - lastNtpSync : null;
  if (syncAge && syncAge > NTP_SYNC_INTERVAL * 2) {
    console.warn(
      `[${new Date().toISOString()}] ⚠️ NTP sync tertunda: ${Math.round(
        syncAge / 1000
      )}s`
    );
  }
}, 60_000);

process.on("SIGINT", () => {
  console.log("\n📊 Final Statistics:");
  console.log(`NTP Syncs: ${ntpSyncCount}`);
  console.log(`Current NTP Offset: ${ntpOffset}ms`);
  console.log(`Last Sensor Data: ${lastSensorData.timestamp || "None"}`);
  console.log("\n👋 CoAP Server shutting down...");
  server.close(() => process.exit(0));
});

// ======================================================
// HTTP Endpoint (Vue.js)
// ======================================================

app.get("/time", (req, res) => {
  res.json({ serverTime: getNtpTime() });
});

app.get("/api/sensor/latest", (req, res) => {
  let age = getNtpTime() - DataSensor.receiveTime;

  DataSensor.age = age;

  res.json(DataSensor);
});

app.post("/api/user/control", async (req, res) => {
  try {
    const { dataControl, time } = req.body;

    const delay = getNtpTime() - time;
    console.log(
      `[${new Date(
        getNtpTime()
      ).toISOString()}] 🔧 Kontrol manual diterima: ${dataControl} | delay: ${delay} ms`
    );

    sendControlUser(JSON.stringify({ data: dataControl, time: getNtpTime() }));

    res.json({
      message: "✅ control berhasil",
    });
  } catch (err) {
    console.error("❌ Error kontrol:", err);
    res.status(500).json({ error: "Gagal kontrol" });
  }
});

const HTTP_PORT = 4000;
app.listen(HTTP_PORT, "0.0.0.0", () => {
  console.log(`🌐 HTTP server aktif di http://localhost:${HTTP_PORT}`);
});

// ======================================================
// Export
// ======================================================

export { getNtpTime, ntpOffset };
