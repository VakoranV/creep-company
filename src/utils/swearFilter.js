const { db, scheduleSave } = require("../db");
const config = require("../config");

/** Uzun / net küfürler — alt string eşleşebilir */
const LONG_WORDS = [
  "amk", "amq", "amina", "aminakoyim", "sikik", "sikerim", "sikeyim", "siktir", "siktiret",
  "orospu", "orospucocugu", "pezevenk", "yarrak", "yarak", "yarram", "dassak", "kahpe",
  "surtuk", "ibne", "pusht", "pust", "anani", "amcik", "gavat", "fuck", "fck", "shit",
  "bitch", "asshole", "cunt", "dick", "pussy", "whore", "slut", "motherfucker"
];

/**
 * Kısa kalıplar — SADECE kelime olarak (substring YASAK).
 * "sik" → "çıkış/cikis", "şikayet/sikayet" yanlış pozitif olmasın.
 */
const SHORT_EXACT = [
  "sik", "oc", "oç", "pic", "piç", "got", "göt", "mk", "mq", "aq", "sg", "skm", "amk", "amq"
];

/** Masum kelimeler — asla küfür sayma */
const SAFE_WORDS = [
  "cikis", "giris", "cikisi", "girisi", "cikmak", "girmek",
  "sikayet", "sikayeti", "sikayetci", "sikayetler",
  "mesaj", "mesaji", "klasik", "muzik", "risk", "disk", "fisik",
  "ocak", "ocagi", "doktor", "protokol", "sosyal", "personel"
];

const LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i" };

function strip(str) {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/gi, "i")
    .replace(/ş/gi, "s")
    .replace(/ğ/gi, "g")
    .replace(/ü/gi, "u")
    .replace(/ö/gi, "o")
    .replace(/ç/gi, "c");
}

function normalize(text) {
  let t = strip(String(text || "").toLowerCase());
  t = t
    .split("")
    .map((ch) => LEET[ch] || ch)
    .join("");
  const compact = t.replace(/[^a-z0-9]/g, "");
  const soft = t
    .replace(/([a-z])[\s._\-*~'"|\\/]+(?=[a-z])/gi, "$1")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const tokens = soft.split(" ").filter(Boolean);
  return { compact, soft, tokens, raw: t };
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isSafeMessage(compact, tokens) {
  if (SAFE_WORDS.some((w) => compact === w || tokens.includes(w))) return true;
  // Giriş/çıkış saati gibi mesajlar: "giris 1800" / "cikis"
  if (/^(giris|cikis)\d*$/.test(compact)) return true;
  if (tokens.every((t) => SAFE_WORDS.includes(t) || /^\d+$/.test(t) || /^(giris|cikis)$/.test(t))) {
    if (tokens.some((t) => /^(giris|cikis)$/.test(t))) return true;
  }
  return false;
}

function hasExactToken(tokens, soft, word) {
  if (tokens.includes(word)) return true;
  const re = new RegExp(`(?:^|\\s)${escapeRegex(word)}(?:$|\\s)`, "i");
  return re.test(soft);
}

function patternsLong() {
  const learned = (Array.isArray(db.swearLearned) ? db.swearLearned : []).filter(
    (w) => typeof w === "string" && w.length >= 4 && !SHORT_EXACT.includes(w) && !SAFE_WORDS.includes(w)
  );
  return [...new Set([...LONG_WORDS.map((w) => normalize(w).compact), ...learned])].filter(
    (w) => w.length >= 4
  );
}

function containsSwear(text) {
  const { compact, soft, tokens } = normalize(text);
  if (!compact || compact.length < 2) return { hit: false };

  if (isSafeMessage(compact, tokens)) {
    return { hit: false };
  }

  // Kısa kalıplar: sadece tam kelime
  for (const w of SHORT_EXACT) {
    const n = normalize(w).compact;
    if (hasExactToken(tokens, soft, n)) {
      return { hit: true, matched: n, via: "exact" };
    }
  }

  // Uzun kalıplar: compact içinde ara, ama safe kelime içindeyse atla
  for (const p of patternsLong()) {
    if (!compact.includes(p) && !soft.replace(/\s/g, "").includes(p)) continue;
    // "sikayet" içindeki "siker" vb. değil; long words zaten 4+
    // Safe kelime compact'ın tamamıysa veya safe kelime p'yi kapsıyorsa atla
    if (SAFE_WORDS.some((s) => s.includes(p) && compact.includes(s))) continue;
    return { hit: true, matched: p, via: "norm" };
  }

  // a...mk kaçırma (tek başına / kelime sınırı)
  if (/(?:^|[^a-z0-9])a[\W_]{0,6}(?:m[\W_]{0,4})?k(?:$|[^a-z0-9])/i.test(text)) {
    // "amk" değilse ve "mark" benzeri değilse
    if (!/\b(mark|bank|tank|rank)\b/i.test(text)) {
      return { hit: true, matched: "amk-pattern", via: "heuristic" };
    }
  }

  // oç / oc yalnız başına (çıkış'taki "c" ile karışmasın — tam kelime)
  if (/(?:^|[^a-z0-9])o[\W_]{0,3}[cç](?:$|[^a-z0-9])/i.test(text)) {
    const alone = tokens.some((t) => /^o[\W_]*[cç]$/i.test(t) || t === "oc" || t === "oç");
    if (alone) return { hit: true, matched: "oc-pattern", via: "heuristic" };
  }

  return { hit: false };
}

function learningActive() {
  const started = db.learnStartedAt || Date.now();
  if (!db.learnStartedAt) {
    db.learnStartedAt = started;
    scheduleSave();
  }
  return Date.now() - started < config.swearLearnDays * 86400000;
}

function maybeSample(message, result) {
  if (!learningActive() || !result.hit) return;
  if (result.via === "exact" && (result.matched || "").length <= 3) return; // kısa exact öğrenme
  const samples = db.swearSamples || (db.swearSamples = []);
  if (samples.length > 4000) return;
  samples.push({
    at: Date.now(),
    userId: message.author.id,
    content: message.content.slice(0, 180),
    matched: result.matched
  });
  const m = result.matched;
  if (m && m.length >= 4 && m.length <= 24 && !db.swearLearned.includes(m) && !SAFE_WORDS.includes(m)) {
    db.swearLearned.push(m);
  }
  scheduleSave();
}

function getSwearCount(userId) {
  return db.swears[userId]?.count || 0;
}

function addSwear(userId, detail) {
  if (!db.swears[userId]) db.swears[userId] = { count: 0, history: [] };
  db.swears[userId].count += 1;
  db.swears[userId].history.push({ at: Date.now(), ...detail });
  db.swears[userId].history = db.swears[userId].history.slice(-40);
  scheduleSave();
  return db.swears[userId].count;
}

function resetSwears(userId) {
  db.swears[userId] = { count: 0, history: [] };
  scheduleSave();
}

function remaining(userId) {
  return Math.max(0, config.swearLimit - getSwearCount(userId));
}

/** Eski yanlış öğrenmeleri temizle */
function cleanupLearned() {
  if (!Array.isArray(db.swearLearned)) return;
  const before = db.swearLearned.length;
  db.swearLearned = db.swearLearned.filter(
    (w) =>
      typeof w === "string" &&
      w.length >= 4 &&
      !SAFE_WORDS.includes(w) &&
      !SHORT_EXACT.includes(w) &&
      w !== "sik" &&
      !w.includes("cikis") &&
      !w.includes("giris") &&
      !w.includes("sikayet")
  );
  if (db.swearLearned.length !== before) scheduleSave();
}

cleanupLearned();

module.exports = {
  containsSwear,
  maybeSample,
  learningActive,
  getSwearCount,
  addSwear,
  resetSwears,
  remaining,
  cleanupLearned,
  SAFE_WORDS
};
