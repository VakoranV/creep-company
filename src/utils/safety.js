const { PermissionFlagsBits } = require("discord.js");
const config = require("../config");

const DANGEROUS = [
  PermissionFlagsBits.Administrator,
  PermissionFlagsBits.ManageGuild,
  PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.BanMembers,
  PermissionFlagsBits.KickMembers,
  PermissionFlagsBits.ModerateMembers,
  PermissionFlagsBits.MentionEveryone,
  PermissionFlagsBits.ManageWebhooks
];

function roleIsDangerous(role) {
  if (!role || role.managed) return true;
  return DANGEROUS.some((bit) => role.permissions.has(bit));
}

function isSnowflake(id) {
  return /^\d{17,20}$/.test(String(id || "").trim());
}

function clip(text, max) {
  return String(text || "")
    .replace(/[\u0000-\u001F]/g, "")
    .trim()
    .slice(0, max);
}

function channelName(name) {
  const cleaned = clip(name, 90).replace(/[@#`]/g, "").replace(/\s+/g, " ").trim();
  return cleaned || "kanal";
}

const buckets = new Map();

function cooldown(key, ms) {
  const now = Date.now();
  const until = buckets.get(key) || 0;
  if (until > now) return Math.ceil((until - now) / 1000);
  buckets.set(key, now + ms);
  if (buckets.size > 4000) {
    for (const [k, v] of buckets) {
      if (v <= now) buckets.delete(k);
    }
  }
  return 0;
}

function isCriticalChannel(channel) {
  if (!channel) return false;
  const ids = new Set(
    [config.voiceChannelId, config.tournament?.rulesChannelId, ...Object.values(config.channels || {})]
      .filter(Boolean)
      .map(String)
  );
  return ids.has(String(channel.id));
}

module.exports = {
  DANGEROUS,
  roleIsDangerous,
  isSnowflake,
  clip,
  channelName,
  cooldown,
  isCriticalChannel
};
