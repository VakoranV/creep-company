const { db, scheduleSave } = require("../db");
const config = require("../config");

const BASE_WORDS = [
  "amk", "aq", "amq", "amina", "aminakoyim", "sik", "sikik", "sikerim", "sikeyim", "siktir",
  "orospu", "orospucocugu", "oc", "oç", "pic", "piç", "pezevenk", "got", "göt", "yarrak", "yarak",
  "yarram", "dassak", "kahpe", "surtuk", "ibne", "pusht", "pust", "mk", "mq", "anani", "skm", "sg",
  "amcik", "gavat", "fuck", "fck", "shit", "bitch", "asshole", "cunt", "dick", "pussy", "whore", "slut"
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
  const soft = t.replace(/([a-z])[\s._\-*~'"|\\/]+(?=[a-z])/gi, "$1").replace(/[^a-z0-9]/g, "");
  return { compact, soft };
}

function patterns() {
  const learned = Array.isArray(db.swearLearned) ? db.swearLearned : [];
  return [...new Set([...BASE_WORDS.map((w) => normalize(w).compact), ...learned])].filter(
    (w) => w.length >= 2
  );
}

function containsSwear(text) {
  const { compact, soft } = normalize(text);
  for (const p of patterns()) {
    if (compact.includes(p) || soft.includes(p)) {
      return { hit: true, matched: p, via: "norm" };
    }
  }
  if (/(?:^|[^a-z])a[\W_]{0,6}(?:m[\W_]{0,4})?k(?:$|[^a-z])/i.test(text)) {
    return { hit: true, matched: "amk-pattern", via: "heuristic" };
  }
  if (/(?:^|[^a-z])o[\W_]{0,5}[cç](?:$|[^a-z])/i.test(text)) {
    return { hit: true, matched: "oc-pattern", via: "heuristic" };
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
  const samples = db.swearSamples || (db.swearSamples = []);
  if (samples.length > 4000) return;
  samples.push({
    at: Date.now(),
    userId: message.author.id,
    content: message.content.slice(0, 180),
    matched: result.matched
  });
  if (result.matched && !db.swearLearned.includes(result.matched) && result.matched.length <= 24) {
    db.swearLearned.push(result.matched);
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

module.exports = {
  containsSwear,
  maybeSample,
  learningActive,
  getSwearCount,
  addSwear,
  resetSwears,
  remaining
};
