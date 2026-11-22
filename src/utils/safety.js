const { PermissionFlagsBits } = require("discord.js");
const config = require("../config");

const DANGEROUS = [
  PermissionFlagsBits.Administrator,
  PermissionFlagsBits.ManageGuild,
  PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.ManageChannels,
  PermissionFlagsBits.BanMembers,
  PermissionFlagsBits.KickMembers,
  PermissionFlagsBits.ModerateMembers,
  PermissionFlagsBits.MentionEveryone,
  PermissionFlagsBits.ManageWebhooks
];

const OVERWRITE_DANGEROUS = [
  ...DANGEROUS,
  PermissionFlagsBits.ManageMessages
];

function roleIsDangerous(role) {
  if (!role || role.managed) return true;
  if (DANGEROUS.some((bit) => role.permissions.has(bit))) return true;
  const channels = role.guild?.channels?.cache;
  if (!channels) return false;
  for (const channel of channels.values()) {
    const overwrite = channel.permissionOverwrites?.cache?.get(role.id);
    if (!overwrite?.allow) continue;
    if (OVERWRITE_DANGEROUS.some((bit) => overwrite.allow.has(bit))) return true;
  }
  return false;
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

const bursts = new Map();

function burstLimit(userId, limit = 3, windowMs = 60_000) {
  const now = Date.now();
  const key = String(userId);
  const recent = (bursts.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    bursts.set(key, recent);
    return Math.ceil((windowMs - (now - recent[0])) / 1000);
  }
  recent.push(now);
  bursts.set(key, recent);
  return 0;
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
  burstLimit,
  isCriticalChannel
};
