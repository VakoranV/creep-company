const { MessageFlags } = require("discord.js");
const config = require("../config");
const { logEmbed } = require("./embeds");

function shape(options = {}) {
  const opts = { ...options };
  if (opts.ephemeral) {
    opts.flags = MessageFlags.Ephemeral;
    delete opts.ephemeral;
  }
  if (!opts.allowedMentions) opts.allowedMentions = { parse: ["users"] };
  return opts;
}

function normalizeArgs(titleOrPayload, description, fields) {
  if (typeof titleOrPayload === "object" && titleOrPayload !== null) {
    return {
      title: titleOrPayload.title || "Log",
      description: titleOrPayload.description || null,
      fields: titleOrPayload.fields || [],
      color: titleOrPayload.color
    };
  }
  return { title: titleOrPayload, description, fields: fields || [], color: undefined };
}

async function sendLog(client, channelId, titleOrPayload, description, fields) {
  if (!channelId) return;
  try {
    const channel = await client.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased?.()) return;
    const n = normalizeArgs(titleOrPayload, description, fields);
    const embed = logEmbed(n.title, n.description, n.fields);
    if (n.color) embed.setColor(n.color);
    await channel.send({ embeds: [embed] });
  } catch (err) {
    console.error("[log]", err.message);
  }
}

async function botLog(client, a, b, c) {
  return sendLog(client, config.channels.botLog, a, b, c);
}
async function adminLog(client, a, b, c) {
  return sendLog(client, config.channels.adminLog, a, b, c);
}
async function voiceLog(client, a, b, c) {
  return sendLog(client, config.channels.voiceLog, a, b, c);
}
async function systemLog(client, a, b, c) {
  return sendLog(client, config.channels.systemLog, a, b, c);
}

async function safeReply(interaction, options) {
  const opts = shape(options);
  try {
    if (interaction.replied || interaction.deferred) return interaction.followUp(opts);
    return interaction.reply(opts);
  } catch (err) {
    console.error("[safeReply]", err.message);
  }
}

module.exports = { sendLog, botLog, adminLog, voiceLog, systemLog, safeReply, shape };
