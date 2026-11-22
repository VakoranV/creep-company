const fs = require("node:fs");
const path = require("node:path");

const dataDir = path.join(process.cwd(), "data");
const dbPath = path.join(dataDir, "database.json");

function defaultDb() {
  return {
    warnings: {},
    swears: {},
    levels: {},
    tickets: {},
    ticketCounter: 0,
    privateRooms: {},
    registration: { roles: [], messageId: null, channelId: null },
    panels: {},
    announcements: [],
    swearSamples: [],
    swearLearned: [],
    learnStartedAt: Date.now(),
    health: { lastHeartbeat: null, restarts: 0, lastError: null },
    tournament: { rulesMessageId: null, rulesChannelId: null, rulesMessageIds: [] }
  };
}

function ensure() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(dbPath)) {
    fs.writeFileSync(dbPath, JSON.stringify(defaultDb(), null, 2), "utf8");
  }
}

function load() {
  ensure();
  try {
    return { ...defaultDb(), ...JSON.parse(fs.readFileSync(dbPath, "utf8")) };
  } catch {
    const fresh = defaultDb();
    fs.writeFileSync(dbPath, JSON.stringify(fresh, null, 2), "utf8");
    return fresh;
  }
}

const db = load();
let dirty = false;
let timer = null;

function flush() {
  ensure();
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), "utf8");
  dirty = false;
}

function scheduleSave() {
  dirty = true;
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    if (dirty) flush();
  }, 500);
}

function save() {
  flush();
}

process.on("exit", () => {
  if (dirty) flush();
});

module.exports = { db, save, scheduleSave, load, dataDir, dbPath };
