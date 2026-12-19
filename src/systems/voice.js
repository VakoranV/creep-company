const {
  entersState,
  getVoiceConnection,
  joinVoiceChannel,
  VoiceConnectionStatus,
  EndBehaviorType
} = require("@discordjs/voice");
const fs = require("node:fs");
const path = require("node:path");
const { pipeline } = require("node:stream");
const prism = require("prism-media");
const config = require("../config");
const { voiceLog, systemLog } = require("../utils/logger");

const recordingsDir = path.join(process.cwd(), "recordings");
const activeRecordings = new Map();
let reconnectTimer = null;
let connecting = false;

function ensureRecDir() {
  if (!fs.existsSync(recordingsDir)) fs.mkdirSync(recordingsDir, { recursive: true });
}

async function joinHomeVoice(client) {
  if (connecting) return getVoiceConnection(config.guildId);
  connecting = true;
  try {
    const channel = await client.channels.fetch(config.voiceChannelId).catch(() => null);
    if (!channel?.isVoiceBased?.()) {
      await systemLog(client, "Ses hatası", `Kanal yok: ${config.voiceChannelId}`);
      return null;
    }

    let connection = getVoiceConnection(channel.guild.id);
    if (
      connection &&
      connection.joinConfig.channelId === channel.id &&
      connection.state.status === VoiceConnectionStatus.Ready
    ) {
      return connection;
    }

    if (connection) {
      try {
        connection.destroy();
      } catch {
        /* ignore */
      }
    }

    connection = joinVoiceChannel({
      channelId: channel.id,
      guildId: channel.guild.id,
      adapterCreator: channel.guild.voiceAdapterCreator,
      selfDeaf: false,
      selfMute: true
    });

    connection.on("stateChange", (_o, n) => {
      if (
        n.status === VoiceConnectionStatus.Disconnected ||
        n.status === VoiceConnectionStatus.Destroyed
      ) {
        scheduleReconnect(client);
      }
    });

    connection.on("error", (err) => {
      console.error("voice:", err.message);
      scheduleReconnect(client);
    });

    await entersState(connection, VoiceConnectionStatus.Ready, 20_000);
    await voiceLog(client, "Ses bağlandı", `<#${channel.id}>`);
    return connection;
  } catch (err) {
    console.error("joinHomeVoice:", err.message);
    scheduleReconnect(client);
    throw err;
  } finally {
    connecting = false;
  }
}

function scheduleReconnect(client) {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    try {
      await joinHomeVoice(client);
    } catch {}
  }, 5000);
}

function ensureVoiceWatchdog(client) {
  setInterval(() => {
    const conn = getVoiceConnection(config.guildId);
    if (!conn || conn.state.status !== VoiceConnectionStatus.Ready) {
      joinHomeVoice(client).catch(() => null);
    }
  }, 30_000).unref?.();
}

async function announceRecordingNotice(client, content, userId) {
  const channel = await client.channels.fetch(config.voiceChannelId).catch(() => null);
  if (!channel || typeof channel.send !== "function") return false;
  const sent = await channel
    .send({
      content,
      allowedMentions: userId ? { users: [String(userId)], parse: [] } : { parse: [] }
    })
    .catch(() => null);
  return Boolean(sent);
}

async function startRecording(client, userId, tag = "") {
  ensureRecDir();
  const connection = getVoiceConnection(config.guildId);
  if (!connection) throw new Error("Bot ses kanalında değil");
  if (activeRecordings.has(userId)) throw new Error("Zaten kaydediliyor");

  const guild = client.guilds.cache.get(config.guildId) || (await client.guilds.fetch(config.guildId).catch(() => null));
  const member = guild ? await guild.members.fetch(userId).catch(() => null) : null;
  if (!member) throw new Error("Üye sunucuda yok");
  if (member.user?.bot) throw new Error("Bot kaydedilemez");
  if (String(member.voice?.channelId || "") !== String(connection.joinConfig.channelId)) {
    throw new Error("Üye botun bulunduğu ses kanalında değil");
  }

  const fileName = `rec-${userId}-${Date.now()}.pcm`;
  const filePath = path.join(recordingsDir, fileName);
  const out = fs.createWriteStream(filePath);
  const opusStream = connection.receiver.subscribe(userId, {
    end: { behavior: EndBehaviorType.Manual }
  });
  const decoder = new prism.opus.Decoder({ frameSize: 960, channels: 2, rate: 48000 });
  pipeline(opusStream, decoder, out, (err) => {
    if (err && activeRecordings.has(userId)) {
      console.error("kayıt:", err.message);
    }
  });

  activeRecordings.set(userId, { filePath, fileName, opusStream, out, startedAt: Date.now() });
  voiceLog(client, "Kayıt başladı", `<@${userId}> ${tag}`);
  return fileName;
}

function stopRecording(client, userId) {
  const rec = activeRecordings.get(userId);
  if (!rec) throw new Error("Aktif kayıt yok");
  try {
    rec.opusStream.destroy();
    rec.out.end();
  } catch {
    /* ignore */
  }
  activeRecordings.delete(userId);
  const durationSec = Math.round((Date.now() - rec.startedAt) / 1000);
  voiceLog(client, "Kayıt bitti", `<@${userId}> ${durationSec}s · \`${rec.fileName}\``);
  return { ...rec, durationSec };
}

function listRecordings() {
  return [...activeRecordings.keys()];
}

module.exports = {
  joinHomeVoice,
  ensureVoiceWatchdog,
  scheduleReconnect,
  startRecording,
  stopRecording,
  listRecordings,
  announceRecordingNotice,
  recordingsDir
};
