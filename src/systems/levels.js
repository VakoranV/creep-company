const { db, scheduleSave } = require("../db");
const { info } = require("../utils/embeds");

function xpForLevel(level) {
  return 100 + (level - 1) * 50;
}

function getUser(userId) {
  if (!db.levels[userId]) db.levels[userId] = { xp: 0, level: 1, lastXpAt: 0 };
  return db.levels[userId];
}

function addXp(userId, amount = 15) {
  const u = getUser(userId);
  const now = Date.now();
  if (now - u.lastXpAt < 60_000) return null;
  u.lastXpAt = now;
  u.xp += amount;
  let leveled = false;
  while (u.xp >= xpForLevel(u.level)) {
    u.xp -= xpForLevel(u.level);
    u.level += 1;
    leveled = true;
  }
  scheduleSave();
  return { ...u, leveled };
}

function rankOf(userId) {
  const entries = Object.entries(db.levels).sort((a, b) => {
    if (b[1].level !== a[1].level) return b[1].level - a[1].level;
    return b[1].xp - a[1].xp;
  });
  const idx = entries.findIndex(([id]) => id === userId);
  return { rank: idx === -1 ? null : idx + 1, total: entries.length, top: entries.slice(0, 10) };
}

async function handleLevelMessage(message) {
  if (!message.guild || message.author.bot) return;
  if ((message.content || "").length < 3) return;
  const result = addXp(message.author.id, 12 + Math.min(8, Math.floor(message.content.length / 40)));
  if (!result?.leveled) return;
  const m = await message.channel
    .send({
      embeds: [info("Seviye", `${message.author} artık **${result.level}. seviye**.`)]
    })
    .catch(() => null);
  if (m) setTimeout(() => m.delete().catch(() => null), 6000);
}

module.exports = { getUser, addXp, rankOf, xpForLevel, handleLevelMessage };
