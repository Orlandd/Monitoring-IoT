import express from "express";
import mysql from "mysql2/promise";
import cors from "cors";

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// koneksi MySQL
const pool = mysql.createPool({
  host: "localhost",
  user: "root",
  password: "", // sesuaikan
  database: "sensor_iot_mqtt",
});

// endpoint untuk ambil data terbaru
app.get("/api/sensor/latest", async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM sensor ORDER BY time DESC LIMIT 1"
    );
    res.json(rows[0] || {});
  } catch (err) {
    console.error("Error query:", err);
    res.status(500).json({ error: "Gagal ambil data" });
  }
});

// endpoint untuk ambil semua data
app.get("/api/sensor/all", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT * FROM sensor ORDER BY time ASC");
    res.json(rows);
  } catch (err) {
    console.error("Error query:", err);
    res.status(500).json({ error: "Gagal ambil data" });
  }
});

// endpoint untuk update state otomatis
app.put("/api/kontrol/otomatis/:id", async (req, res) => {
  const { id } = req.params;
  const { otomatis } = req.query; // dari ?otomatis=1

  if (otomatis === undefined) {
    return res.status(400).json({ error: "Parameter otomatis wajib" });
  }

  const [result] = await pool.query(
    "UPDATE kontrol SET otomatis=?, kipas=0, lampu=0, penyiram=0, updated_at=NOW() WHERE id=?",
    [otomatis, id]
  );

  res.json({ success: result.affectedRows > 0 });
});

app.get("/api/kontrol/latest", async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM kontrol ORDER BY id DESC LIMIT 1"
    );
    if (!rows.length) {
      return res.status(404).json({ error: "Data kontrol tidak ditemukan" });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error("❌ Error ambil kontrol:", err);
    res.status(500).json({ error: "Gagal ambil data kontrol" });
  }
});

// update kontrol
app.put("/api/kontrol/update/:id", async (req, res) => {
  try {
    const { id } = req.params; // id baris di DB
    const { control, status } = req.body; // ex: { control: "kipas", status: 1 }

    if (!control || status === undefined) {
      return res
        .status(400)
        .json({ error: "Parameter control dan status wajib" });
    }

    // validasi nama kolom biar aman
    const allowedControls = ["kipas", "lampu", "penyiram"];
    if (!allowedControls.includes(control)) {
      return res.status(400).json({ error: "Control tidak valid" });
    }

    const sql = `UPDATE kontrol SET ${control}=?, updated_at=NOW() WHERE id=?`;
    const [result] = await pool.query(sql, [status, id]);

    if (result.affectedRows > 0) {
      res.json({ success: true, message: `${control} berhasil diupdate` });
    } else {
      res.status(404).json({ error: "Data tidak ditemukan" });
    }
  } catch (err) {
    console.error("DB Error:", err);
    res.status(500).json({ error: "Gagal update kontrol" });
  }
});

app.post("/api/user/add", async (req, res) => {
  try {
    const {
      temperature,
      humidity,
      light,
      soil,
      delay,
      weather,
      time,
      awal,
      akhir,
    } = req.body;

    // Validasi input (opsional)
    if (
      temperature === undefined ||
      humidity === undefined ||
      light === undefined ||
      soil === undefined ||
      delay === undefined ||
      weather === undefined ||
      time === undefined
    ) {
      return res.status(400).json({ error: "Semua field harus diisi" });
    }

    const [result] = await pool.query(
      "INSERT INTO sensor_user (temperature, humidity, light, soil, delay, weather, time, awal, akhir) VALUES (?, ?, ?, ?, ?, ?, FROM_UNIXTIME(?), ?, ?)",
      [temperature, humidity, light, soil, delay, weather, time, awal, akhir]
    );

    res.json({
      message: "✅ Data kontrol berhasil ditambahkan",
    });
  } catch (err) {
    console.error("❌ Error tambah kontrol:", err);
    res.status(500).json({ error: "Gagal tambah data kontrol" });
  }
});

app.listen(5000, "0.0.0.0", () =>
  console.log("✅ API running di http://localhost:5000")
);
