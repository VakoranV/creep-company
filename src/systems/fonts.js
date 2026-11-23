const fs = require("node:fs");
const path = require("node:path");
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const { plainName } = require("../utils/fontMap");
const { adminLog, shape } = require("../utils/logger");

const FONT_OWNER = "409369756878241792";
const pending = new Map();

function isFontOwner(userId) {
  return String(userId) === FONT_OWNER;
}

function deny(interaction) {
  return interaction.reply(shape({ content: "Bu komutu kullanamazsın.", ephemeral: true }));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function backupDir() {
  return path.join(process.cwd(), "data");
}

function stamp() {
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

function listChannels(guild) {
  return [...guild.channels.cache.values()]
    .filter((channel) => channel && !channel.isThread?.() && typeof channel.setName === "function")
    .sort((a, b) => String(a.name).localeCompare(String(b.name), "tr"));
}

async function renameChannel(channel, name) {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      await channel.setName(name, "Yazi tipi duzeltme");
      await sleep(400);
      return;
    } catch (err) {
      const retry = Number(err?.rawError?.retry_after || err?.retry_after || 0);
      const limited = err?.status === 429 || err?.code === 429 || retry > 0;
      if (!limited || attempt === 5) throw err;
      await sleep(Math.ceil((retry || 2) * 1000) + 300);
    }
  }
}

function previewText(changes) {
  const sample = changes
    .slice(0, 6)
    .map((row) => `${row.from} → ${row.to}`)
    .join("\n");
  return `${changes.length} kanal değişecek.\n\n${sample}`;
}

function confirmRow(token) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`font:go:${token}`).setLabel("Onayla").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(`font:no:${token}`).setLabel("İptal").setStyle(ButtonStyle.Secondary)
  );
}

async function showPreview(interaction, mode) {
  await interaction.deferReply({ flags: 64 });
  await interaction.guild.channels.fetch().catch(() => null);
  const channels = listChannels(interaction.guild);
  let changes = [];
  if (mode === "apply") {
    changes = channels
      .map((channel) => ({ id: channel.id, from: channel.name, to: plainName(channel.name) }))
      .filter((row) => row.to && row.to !== row.from);
  } else {
    const file = latestBackup();
    if (!file) {
      await interaction.editReply({ content: "Yedek yok." });
      return;
    }
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    const byId = new Map((saved.channels || []).map((row) => [row.id, row.name]));
    changes = channels
      .filter((channel) => byId.has(channel.id) && byId.get(channel.id) !== channel.name)
      .map((channel) => ({ id: channel.id, from: channel.name, to: byId.get(channel.id) }));
  }

  if (!changes.length) {
    await interaction.editReply({ content: "Değişecek kanal yok." });
    return;
  }

  const token = `${Date.now()}`;
  pending.set(interaction.user.id, { token, mode, changes, at: Date.now() });
  await interaction.editReply({
    content: previewText(changes).slice(0, 1900),
    components: [confirmRow(token)]
  });
}

function latestBackup() {
  const dir = backupDir();
  if (!fs.existsSync(dir)) return null;
  const files = fs
    .readdirSync(dir)
    .filter((name) => name.startsWith("font-backup-") && name.endsWith(".json"))
    .sort();
  if (!files.length) return null;
  return path.join(dir, files[files.length - 1]);
}

function writeBackup(guildId, changes) {
  const dir = backupDir();
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `font-backup-${stamp()}.json`);
  fs.writeFileSync(
    file,
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        guildId,
        channels: changes.map((row) => ({ id: row.id, name: row.from }))
      },
      null,
      2
    ),
    "utf8"
  );
  return file;
}

async function applyPending(interaction, token) {
  if (!isFontOwner(interaction.user.id)) return deny(interaction);
  const job = pending.get(interaction.user.id);
  if (!job || job.token !== token || Date.now() - job.at > 10 * 60 * 1000) {
    return interaction.reply(shape({ content: "Bu önizleme geçersiz.", ephemeral: true }));
  }
  pending.delete(interaction.user.id);
  await interaction.update({ content: "Uygulanıyor.", components: [] });

  if (job.mode === "apply") writeBackup(interaction.guildId, job.changes);

  let changed = 0;
  let failed = 0;
  const total = job.changes.length;
  for (let i = 0; i < job.changes.length; i++) {
    const row = job.changes[i];
    const channel = await interaction.guild.channels.fetch(row.id).catch(() => null);
    if (!channel || channel.name === row.to) continue;
    try {
      await renameChannel(channel, row.to);
      changed += 1;
    } catch (err) {
      failed += 1;
      console.error("[font]", channel.id, err.message);
    }
    if ((i + 1) % 5 === 0) {
      await interaction.editReply({ content: `${i + 1}/${total} kanal` }).catch(() => null);
    }
  }

  const summary = `${changed} kanal değişti. ${failed} hata.`;
  await interaction.editReply({ content: summary }).catch(() => null);
  await adminLog(interaction.client, job.mode === "apply" ? "Kanal adları düzeltildi" : "Kanal adları geri alındı", summary);
}

async function handleFontCommand(interaction) {
  if (!isFontOwner(interaction.user.id)) return deny(interaction);
  const mode = interaction.commandName === "fontgerial" ? "restore" : "apply";
  return showPreview(interaction, mode);
}

async function handleFontButton(interaction) {
  if (!isFontOwner(interaction.user.id)) return deny(interaction);
  const [prefix, action, token] = String(interaction.customId || "").split(":");
  if (prefix !== "font") return false;
  if (action === "no") {
    pending.delete(interaction.user.id);
    await interaction.update({ content: "İptal edildi.", components: [] });
    return true;
  }
  if (action === "go") {
    await applyPending(interaction, token);
    return true;
  }
  return false;
}

module.exports = { handleFontCommand, handleFontButton, FONT_OWNER };
