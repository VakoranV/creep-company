const { AuditLogEvent } = require("discord.js");
const config = require("../config");
const { adminLog, systemLog } = require("../utils/logger");
const { isFullAdmin } = require("../utils/permissions");

const buckets = new Map();

function hit(userId, type, windowMs = 60_000) {
  const k = `${userId}:${type}`;
  const now = Date.now();
  let arr = (buckets.get(k) || []).filter((t) => now - t < windowMs);
  arr.push(now);
  buckets.set(k, arr);
  return arr.length;
}

async function punish(guild, userId, reason) {
  if (isFullAdmin(userId)) return;
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member?.bannable) return;
  if (isFullAdmin(member.id)) return;
  if (config.roles.exempt.some((id) => member.roles.cache.has(id))) return;
  await member.ban({ reason: `Anti-nuke: ${reason}` }).catch(() => null);
  await systemLog(guild.client, "Anti-nuke", `<@${userId}> · ${reason}`);
}

function setupAntiNuke(client) {
  client.on("channelDelete", async (channel) => {
    if (!channel.guild || channel.guild.id !== config.guildId) return;
    try {
      const logs = await channel.guild.fetchAuditLogs({ type: AuditLogEvent.ChannelDelete, limit: 1 });
      const entry = logs.entries.first();
      if (!entry || Date.now() - entry.createdTimestamp > 10_000) return;
      const count = hit(entry.executor.id, "delCh");
      await adminLog(client, "Kanal silindi", `\`${channel.name}\` — ${entry.executor} (${count}/4)`);
      if (count >= 4) await punish(channel.guild, entry.executor.id, "çok kanal silme");
    } catch (err) {
      console.error("antinuke", err.message);
    }
  });

  client.on("guildBanAdd", async (ban) => {
    if (ban.guild.id !== config.guildId) return;
    try {
      const logs = await ban.guild.fetchAuditLogs({ type: AuditLogEvent.MemberBanAdd, limit: 1 });
      const entry = logs.entries.first();
      if (!entry || Date.now() - entry.createdTimestamp > 10_000) return;
      const count = hit(entry.executor.id, "ban");
      await adminLog(client, "Ban log", `${ban.user.tag} — ${entry.executor} (${count}/5)`);
      if (count >= 5) await punish(ban.guild, entry.executor.id, "çok ban");
    } catch (err) {
      console.error("antinuke ban", err.message);
    }
  });
}

module.exports = { setupAntiNuke };
