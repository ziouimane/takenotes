const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
// Import required libraries
const express = require("express"); // Web framework to create API routes
const cors = require("cors"); // Allows your React app to call this API
require("dotenv").config(); // Loads variables from .env file
const mysql = require("mysql2/promise"); // MySQL client (promise version)

// Create Express app
const app = express();

// Middlewares
app.use(cors()); // Allow cross-origin requests
app.use(express.json()); // Parse JSON body

// Server port (App Runner uses process.env.PORT later, local uses 5000)
const PORT = process.env.PORT || 5000;

// Function to connect to MySQL using .env config
async function getDb() {
  return mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
}
function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) return res.status(401).json({ message: "Missing token" });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = payload; // { id, email }
    next();
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
}
app.post("/auth/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name?.trim() || !email?.trim() || !password)
      return res.status(400).json({ message: "name, email, password required" });

    const db = await getDb();
    const [exists] = await db.execute("SELECT id FROM users WHERE email = ?", [
      email.trim().toLowerCase(),
    ]);
    if (exists.length) {
      await db.end();
      return res.status(409).json({ message: "Email already used" });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const [result] = await db.execute(
      "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
      [name.trim(), email.trim().toLowerCase(), password_hash]
    );
    await db.end();

    res.status(201).json({ userId: result.insertId });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

app.post("/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email?.trim() || !password)
      return res.status(400).json({ message: "email and password required" });

    const db = await getDb();
    const [rows] = await db.execute(
      "SELECT id, email, password_hash FROM users WHERE email = ?",
      [email.trim().toLowerCase()]
    );
    await db.end();

    if (!rows.length) return res.status(401).json({ message: "Invalid credentials" });

    const user = rows[0];
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ message: "Invalid credentials" });

    const token = jwt.sign(
      { id: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({ token });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});
// Test route
app.get("/", (req, res) => {
  res.send("Takenotes API running ✅");
});

// Health check route
app.get("/health", (req, res) => {
  res.json({ ok: true });
});

// INIT: creates table if it doesn't exist (call once)
app.post("/init", async (req, res) => {
  try {
    const db = await getDb();

    // Create notes table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS notes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(200) NOT NULL,
        content TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await db.end(); // Close DB connection
    res.json({ message: "notes table created ✅" });
  } catch (err) {
    res.status(500).json({ message: "DB error", error: err.message });
  }
});

// GET all notes
app.get("/notes", requireAuth, async (req, res) => {
  try {
    const db = await getDb();

    const [rows] = await db.execute(
      "SELECT * FROM notes WHERE user_id = ? ORDER BY id DESC",
      [req.user.id]
    );

    await db.end();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: "DB error", error: err.message });
  }
});

// POST new note
app.post("/notes", requireAuth, async (req, res) => {
  try {
    const { title, content } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ message: "title is required" });
    }

    const db = await getDb();

    const [result] = await db.execute(
      "INSERT INTO notes (title, content, user_id) VALUES (?, ?, ?)",
      [title.trim(), content || "", req.user.id]
    );

    await db.end();

    res.status(201).json({
      id: result.insertId,
      title: title.trim(),
      content: content || "",
    });
  } catch (err) {
    res.status(500).json({ message: "DB error", error: err.message });
  }
});

// DELETE note by id
app.delete("/notes/:id", requireAuth, async (req, res) => {
  try {
    const db = await getDb();

    const [result] = await db.execute(
      "DELETE FROM notes WHERE id = ? AND user_id = ?",
      [req.params.id, req.user.id]
    );

    await db.end();

    res.json({ deleted: result.affectedRows > 0 });
  } catch (err) {
    res.status(500).json({ message: "DB error", error: err.message });
  }
});
// UPDATE note (edit)
app.put("/notes/:id", requireAuth, async (req, res) => {
  try {
    const { title, content } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ message: "title is required" });
    }

    const db = await getDb();

    const [result] = await db.execute(
      "UPDATE notes SET title = ?, content = ? WHERE id = ? AND user_id = ?",
      [title.trim(), content || "", req.params.id, req.user.id]
    );

    await db.end();

    res.json({ updated: result.affectedRows > 0 });
  } catch (err) {
    res.status(500).json({ message: "DB error", error: err.message });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});