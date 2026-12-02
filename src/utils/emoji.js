const fs = require("node:fs");
const path = require("node:path");

const CATALOG = {
  verified: { name: "creep_verified", file: "verified.gif", animated: true, fallback: "✅" },
  success: { name: "creep_ok", file: "success.gif", animated: true, fallback: "✅" },
  loading: { name: "creep_loading", file: "loading.gif", animated: true, fallback: "⏳" },
  ticket: { name: "creep_ticket", file: "ticket.png", animated: false, fallback: "🎫" },
  rank: { name: "creep_rank", file: "rank.png", animated: false, fallback: "🏆" },
  shield: { name: "creep_shield", file: "shield.png", animated: false, fallback: "🛡️" },
  badge: { name: "creep_badge", file: "badge.png", animated: false, fallback: "🎖️" },
  info: { name: "creep_info", file: "info.png", animated: false, fallback: "ℹ️" },
  claim: { name: "creep_claim", file: "claim.png", animated: false, fallback: "🚩" },
  lock: { name: "creep_lock", file: "lock.png", animated: false, fallback: "🔒" },
  add: { name: "creep_add", file: "add.png", animated: false, fallback: "➕" },
  remove: { name: "creep_remove", file: "remove.png", animated: false, fallback: "➖" },
  transcript: { name: "creep_log", file: "transcript.png", animated: false, fallback: "📄" },
  star: { name: "creep_star", file: "star.png", animated: false, fallback: "⭐" },
  error: { name: "creep_error", file: "error.png", animated: false, fallback: "❌" },
  warn: { name: "creep_warn", file: "warn.png", animated: false, fallback: "⚠️" },
  camera: { name: "creep_camera", file: "camera.png", animated: false, fallback: "🎥" },
  screen: { name: "creep_screen", file: "screen.png", animated: false, fallback: "🖥️" },
  voice: { name: "creep_voice", file: "voice.png", animated: false, fallback: "🎤" },
  trash: { name: "creep_trash", file: "trash.png", animated: false, fallback: "🗑️" },
  web: { name: "creep_web", file: "web.png", animated: false, fallback: "🌐" },
  x: { name: "creep_x", file: "x.png", animated: false, fallback: "✕" },
  youtube: { name: "creep_youtube", file: "youtube.png", animated: false, fallback: "▶" },
  instagram: { name: "creep_instagram", file: "instagram.png", animated: false, fallback: "📷" }
};

function readJson(file) {
  try {
    if (!fs.existsSync(file)) return {};
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

function loadIds() {
  const bundled = readJson(path.join(__dirname, "..", "config", "emoji-ids.json"));
  const runtime = readJson(path.join(process.cwd(), "data", "emojis.json"));
  return { ...bundled, ...runtime };
}

let cache = null;

function ids() {
  if (!cache) cache = loadIds();
  return cache;
}

function reloadEmojis() {
  cache = null;
  return ids();
}

function spec(key) {
  const item = CATALOG[key] || { name: String(key), file: "", animated: false, fallback: "•" };
  const saved = ids()[item.name] || {};
  const id = saved.id || saved || null;
  return {
    ...item,
    id: typeof id === "string" ? id : null,
    source: saved.source || null
  };
}

function buttonEmoji(key) {
  const item = spec(key);
  if (!item.id) return item.fallback;
  return { id: item.id, name: item.name, animated: Boolean(item.animated) };
}

function emojiText(key) {
  const item = spec(key);
  if (!item.id) return item.fallback;
  return item.animated ? `<a:${item.name}:${item.id}>` : `<:${item.name}:${item.id}>`;
}

function iconPath(key) {
  const item = CATALOG[key];
  if (!item) return null;
  return path.join(process.cwd(), "assets", "icons", item.file);
}

module.exports = {
  CATALOG,
  buttonEmoji,
  emojiText,
  iconPath,
  spec,
  reloadEmojis
};
