import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import "./App.css";

const API = process.env.REACT_APP_API_URL || "http://localhost:5000";

// Axios instance that automatically attaches JWT token if exists
const api = axios.create({ baseURL: API });
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default function App() {
  // Theme
  const [isDark, setIsDark] = useState(true);

  // Auth state
  const [authMode, setAuthMode] = useState("login"); // "login" | "register"
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [token, setToken] = useState(localStorage.getItem("token") || "");

  // Notes state
  const [notes, setNotes] = useState([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [lastCreatedId, setLastCreatedId] = useState(null);

  // --- Notes API ---
  async function loadNotes() {
    const res = await api.get("/notes");
    setNotes(res.data);
  }

  async function addNote() {
    if (!title.trim()) return;

    const res = await api.post("/notes", { title, content });
    setTitle("");
    setContent("");

    await loadNotes();

    setLastCreatedId(res.data.id);
    setTimeout(() => setLastCreatedId(null), 400);
  }

  function startEdit(note) {
    setEditingId(note.id);
    setTitle(note.title);
    setContent(note.content || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveEdit() {
    if (!title.trim()) return;

    await api.put(`/notes/${editingId}`, { title, content });
    setEditingId(null);
    setTitle("");
    setContent("");
    loadNotes();
  }

  function cancelEdit() {
    setEditingId(null);
    setTitle("");
    setContent("");
  }

  async function deleteNote(id) {
    await api.delete(`/notes/${id}`);
    loadNotes();
  }

  // --- Auth API ---
  async function submitAuth(e) {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);

    try {
      if (authMode === "register") {
        await api.post("/auth/register", {
          name: authName,
          email: authEmail,
          password: authPassword,
        });
        // auto switch to login after register
        setAuthMode("login");
        setAuthPassword("");
        setAuthError("Registered ✅ Now login.");
      } else {
        const res = await api.post("/auth/login", {
          email: authEmail,
          password: authPassword,
        });
        localStorage.setItem("token", res.data.token);
        setToken(res.data.token);
        setAuthPassword("");
      }
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Something went wrong";
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  }

  function logout() {
    localStorage.removeItem("token");
    setToken("");
    setNotes([]);
    setTitle("");
    setContent("");
    setQuery("");
    setEditingId(null);
  }

  // Theme on body
  useEffect(() => {
    document.body.classList.toggle("light", !isDark);
  }, [isDark]);

  // When token exists, load notes
  useEffect(() => {
    if (token) loadNotes();
  }, [token]);

  const toggleLabel = useMemo(() => (isDark ? "Dark" : "Light"), [isDark]);
  const toggleIcon = useMemo(() => (isDark ? "🌙" : "☀️"), [isDark]);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        (n.title || "").toLowerCase().includes(q) ||
        (n.content || "").toLowerCase().includes(q)
    );
  }, [notes, query]);

  // ---------------- UI ----------------

  return (
    <div className="page">
      <div className="topbar">
        <div className="brand">
          <h1>Takenotes</h1>
          <p>Auth + Search + Edit • React + Node + MySQL</p>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          {token && (
            <button className="btn" onClick={logout}>
              Logout
            </button>
          )}
          <button className="btn btnToggle" onClick={() => setIsDark((v) => !v)}>
            <span>{toggleIcon}</span>
            <span>{toggleLabel} mode</span>
          </button>
        </div>
      </div>

      {/* If no token => show Auth UI */}
      {!token ? (
        <div className="card">
          <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
            <button
              className={`btn ${authMode === "login" ? "btnPrimary" : ""}`}
              onClick={() => {
                setAuthMode("login");
                setAuthError("");
              }}
              type="button"
            >
              Login
            </button>
            <button
              className={`btn ${authMode === "register" ? "btnPrimary" : ""}`}
              onClick={() => {
                setAuthMode("register");
                setAuthError("");
              }}
              type="button"
            >
              Register
            </button>
          </div>

          <form onSubmit={submitAuth}>
            {authMode === "register" && (
              <div style={{ marginBottom: 10 }}>
                <input
                  className="input"
                  placeholder="Name"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                />
              </div>
            )}

            <div style={{ marginBottom: 10 }}>
              <input
                className="input"
                placeholder="Email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
              />
            </div>

            <div style={{ marginBottom: 12 }}>
              <input
                className="input"
                placeholder="Password"
                type="password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
              />
            </div>

            <button className="btn btnPrimary" disabled={authLoading}>
              {authLoading
                ? "Please wait..."
                : authMode === "register"
                ? "Create account"
                : "Login"}
            </button>

            {authError && (
              <div style={{ marginTop: 12, color: "rgba(255,255,255,0.75)" }}>
                {authError}
              </div>
            )}
          </form>
        </div>
      ) : (
        <>
          {/* SEARCH */}
          <div className="card">
            <input
              className="input"
              placeholder="Search notes..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          {/* ADD / EDIT FORM */}
          <div className="card">
            <div className="row">
              <input
                className="input"
                placeholder="Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />

              {editingId ? (
                <>
                  <button className="btn btnPrimary" onClick={saveEdit}>
                    Save
                  </button>
                  <button className="btn" onClick={cancelEdit}>
                    Cancel
                  </button>
                </>
              ) : (
                <button className="btn btnPrimary" onClick={addNote}>
                  Add
                </button>
              )}
            </div>

            <textarea
              className="textarea"
              placeholder="Write your note..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </div>

          {/* NOTES LIST */}
          {filteredNotes.map((n) => (
            <div
              key={n.id}
              className={`card ${lastCreatedId === n.id ? "popIn" : ""}`}
            >
              <div className="noteTop">
                <h3 className="noteTitle">{n.title}</h3>

                <div style={{ display: "flex", gap: 8 }}>
                  <button className="btn btnPrimary" onClick={() => startEdit(n)}>
                    Edit
                  </button>
                  <button className="btn btnDanger" onClick={() => deleteNote(n.id)}>
                    Delete
                  </button>
                </div>
              </div>

              <div className="noteContent">{n.content}</div>
              {n.created_at && <div className="meta">{n.created_at}</div>}
            </div>
          ))}
        </>
      )}
    </div>
  );
}