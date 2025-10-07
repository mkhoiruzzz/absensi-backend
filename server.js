// ============================
// ✅ SERVER.JS (Production Ready)
// ============================

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mysql = require("mysql2");

const app = express();

// ============================
// 🔧 KONFIGURASI DASAR
// ============================
const PORT = process.env.PORT || 5001;
const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:3000";

// ✅ CORS
app.use(
  cors({
    origin: CLIENT_URL,
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// ============================
// 🔗 KONEKSI DATABASE
// ============================
const db = mysql.createConnection({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "absensi_db",
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: true } : undefined,
});

db.connect((err) => {
  if (err) {
    console.error("❌ Gagal konek ke database:", err.message);
    return;
  }
  console.log("✅ Database connected");
});

// ============================
// 🏠 ROUTE UTAMA
// ============================
app.get("/", (req, res) => {
  res.json({
    message: "✅ Server Absensi API berjalan!",
    endpoints: {
      login: "POST /login",
      signup: "POST /signup",
      absensi: "POST /absensi",
      getAbsensi: "GET /absensi",
      getUsers: "GET /users",
    },
  });
});

// ============================
// 🔐 LOGIN
// ============================
app.post("/login", (req, res) => {
  const { username, password } = req.body;

  if (!username || !password)
    return res.status(400).json({ error: "Username dan password wajib diisi" });

  db.query(
    "SELECT * FROM users WHERE username = ? AND password = ?",
    [username, password],
    (err, results) => {
      if (err) return res.status(500).json({ error: "DB error" });

      if (results.length > 0) {
        const user = results[0];
        res.json({
          user: {
            id: user.id,
            username: user.username,
            name: user.nama,
            nis: user.nis,
            kelas: user.kelas,
            role: user.role,
          },
        });
      } else {
        res.status(401).json({ error: "Username/password salah" });
      }
    }
  );
});

// ============================
// 📝 SIGN UP
// ============================
app.post("/signup", (req, res) => {
  const { username, password, name, nis, kelas } = req.body;

  if (!username || !password || !name)
    return res
      .status(400)
      .json({ error: "Username, password, dan nama wajib diisi" });

  db.query(
    "SELECT * FROM users WHERE username = ?",
    [username],
    (err, results) => {
      if (err) return res.status(500).json({ error: "DB error" });

      if (results.length > 0)
        return res.status(400).json({ error: "Username sudah terdaftar" });

      db.query(
        "INSERT INTO users (username, password, nama, nis, kelas, role) VALUES (?, ?, ?, ?, ?, 'user')",
        [username, password, name, nis || null, kelas || null],
        (err, result) => {
          if (err)
            return res.status(500).json({ error: "Insert error: " + err.message });
          res.json({
            message: "User berhasil terdaftar",
            userId: result.insertId,
          });
        }
      );
    }
  );
});

// ============================
// ✅ ABSENSI MASUK / PULANG
// ============================
app.post("/absensi", (req, res) => {
  const { user_id, status, keterangan, foto, jenis_absensi } = req.body;

  if (!user_id || !status)
    return res.status(400).json({ error: "user_id dan status wajib diisi" });

  const tanggal = new Date().toISOString().split("T")[0];
  const jenis = jenis_absensi || "masuk";

  const checkQuery =
    "SELECT * FROM absensi WHERE user_id = ? AND tanggal = ? AND jenis_absensi = ?";

  db.query(checkQuery, [user_id, tanggal, jenis], (err, results) => {
    if (err) return res.status(500).json({ error: "DB error" });

    if (results.length > 0)
      return res.status(400).json({ error: `Anda sudah absen ${jenis} hari ini` });

    if (jenis === "pulang") {
      db.query(
        "SELECT * FROM absensi WHERE user_id = ? AND tanggal = ? AND jenis_absensi = 'masuk'",
        [user_id, tanggal],
        (err, masukResults) => {
          if (err) return res.status(500).json({ error: "DB error" });
          if (masukResults.length === 0)
            return res
              .status(400)
              .json({ error: "Anda belum absen masuk hari ini" });

          insertAbsensi();
        }
      );
    } else {
      insertAbsensi();
    }

    function insertAbsensi() {
      const insertQuery =
        "INSERT INTO absensi (user_id, status, keterangan, foto, tanggal, jenis_absensi) VALUES (?, ?, ?, ?, ?, ?)";
      db.query(
        insertQuery,
        [user_id, status, keterangan || null, foto || null, tanggal, jenis],
        (err, result) => {
          if (err)
            return res
              .status(500)
              .json({ error: "Insert error: " + err.message });
          res.json({
            message: `Absensi ${jenis} berhasil dicatat`,
            id: result.insertId,
          });
        }
      );
    }
  });
});

// ============================
// 📊 GET SEMUA ABSENSI
// ============================
app.get("/absensi", (req, res) => {
  const query = `
    SELECT 
      a.id,
      a.user_id,
      a.status,
      a.keterangan,
      a.foto,
      a.latitude,
      a.longitude,
      a.tanggal,
      a.jenis_absensi,
      a.created_at,
      u.nama as name,
      u.nis,
      u.kelas
    FROM absensi a
    LEFT JOIN users u ON a.user_id = u.id
    ORDER BY a.tanggal DESC, a.created_at DESC
  `;
  db.query(query, (err, results) => {
    if (err) return res.status(500).json({ error: "DB error" });
    res.json(results);
  });
});

// 👥 GET USERS
app.get("/users", (req, res) => {
  db.query(
    "SELECT id, username, nama as name, nis, kelas, role FROM users",
    (err, results) => {
      if (err) return res.status(500).json({ error: "DB error" });
      res.json(results);
    }
  );
});

// 📊 GET ABSENSI BY USER
app.get("/absensi/:user_id", (req, res) => {
  const { user_id } = req.params;
  db.query(
    "SELECT * FROM absensi WHERE user_id = ? ORDER BY tanggal DESC",
    [user_id],
    (err, results) => {
      if (err) return res.status(500).json({ error: "DB error" });
      res.json(results);
    }
  );
});

// 🗑️ DELETE ABSENSI
app.delete("/absensi/:id", (req, res) => {
  const { id } = req.params;
  db.query("DELETE FROM absensi WHERE id = ?", [id], (err, result) => {
    if (err) return res.status(500).json({ error: "DB error" });
    if (result.affectedRows === 0)
      return res.status(404).json({ error: "Data tidak ditemukan" });
    res.json({ message: "Absensi berhasil dihapus" });
  });
});

// ============================
// ❌ 404 HANDLER
// ============================
app.use((req, res) => {
  res.status(404).json({
    error: "Endpoint tidak ditemukan",
    path: req.path,
    method: req.method,
  });
});

// ============================
// 🚀 JALANKAN SERVER
// ============================
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
