const config = require("../config");
const { db, scheduleSave } = require("../db");
const { systemLog, botLog } = require("../utils/logger");
const { getVoiceConnection, VoiceConnectionStatus } = require("@discordjs/voice");
const { joinHomeVoice } = require("./voice");

let startedAt = Date.now();
let lastHealAt = 0;

async function heartbeat(client) {
  db.health.lastHeartbeat = Date.now();
  scheduleSave();
  const issues = [];
  const conn = getVoiceConnection(config.guildId);
  if (!conn || conn.state.status === VoiceConnectionStatus.Destroyed) issues.push("Ses yok");
  else if (conn.state.status === VoiceConnectionStatus.Disconnected) issues.push("Ses kopuk");
  if (!client.guilds.cache.get(config.guildId)) issues.push("Guild yok");

  if (issues.length) {
    await systemLog(client, "Sağlık uyarısı", issues.map((i) => `• ${i}`).join("\n"));
    if (Date.now() - lastHealAt > 60_000) {
      lastHealAt = Date.now();
      try {
        if (issues.some((i) => i.includes("Ses"))) {
          await joinHomeVoice(client);
          db.health.restarts = (db.health.restarts || 0) + 1;
          scheduleSave();
          await systemLog(client, "Otomatik onarım", "Ses yeniden bağlandı");
        }
      } catch (err) {
        db.health.lastError = err.message;
        scheduleSave();
        await systemLog(client, "Onarım başarısız", err.message);
      }
    }
  }
}

function startHealthMonitor(client) {
  systemLog(client, "Bot başlatıldı", `**${config.brand.name}** online · PID \`${process.pid}\``);
  setInterval(() => heartbeat(client).catch(() => null), 5 * 60_000).unref?.();
  setInterval(() => {
    botLog(
      client,
      "Durum",
      `Uptime ${Math.floor((Date.now() - startedAt) / 60000)} dk · onarım ${db.health.restarts || 0}`
    ).catch(() => null);
  }, 24 * 60 * 60_000).unref?.();

  process.on("unhandledRejection", (err) => {
    const msg = err?.message || String(err);
    db.health.lastError = msg;
    scheduleSave();
    systemLog(client, "Promise hatası", msg.slice(0, 1800)).catch(() => null);
  });
  process.on("uncaughtException", (err) => {
    const msg = err?.message || String(err);
    db.health.lastError = msg;
    scheduleSave();
    systemLog(client, "Kritik hata", msg.slice(0, 1800)).catch(() => null);
  });
}

function getStatus() {
  return { uptimeMs: Date.now() - startedAt, ...db.health };
}

module.exports = { startHealthMonitor, heartbeat, getStatus };
