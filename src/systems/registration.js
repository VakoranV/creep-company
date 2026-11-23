const {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const config = require("../config");
const { db, scheduleSave } = require("../db");
const { success } = require("../utils/embeds");
const { buildPanel, guildIcon } = require("../utils/panels");
const { emojiText } = require("../utils/emoji");
const { adminLog, botLog, shape } = require("../utils/logger");
const { canUseBot, hasFullPower } = require("../utils/permissions");
const { roleIsDangerous } = require("../utils/safety");

function registrationComponents() {
  const roles = db.registration.roles || [];
  if (!roles.length) {
    return [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("reg:noop")
          .setLabel("Kayıt rolleri henüz yok")
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(true)
      )
    ];
  }

  const chunks = [];
  for (let i = 0; i < roles.length; i += 25) chunks.push(roles.slice(i, i + 25));

  return chunks.slice(0, 4).map((chunk, idx) =>
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`reg:pick:${idx}`)
        .setPlaceholder(idx === 0 ? "Rolünü seç" : `Roller ${idx + 1}`)
        .setMinValues(1)
        .setMaxValues(1)
        .addOptions(
          chunk.map((r) => ({
            label: String(r.label || "Rol").slice(0, 100),
            value: r.roleId,
            description: (r.description || "Kayıt rolü").slice(0, 100)
          }))
        )
    )
  );
}

function registrationPayload(guild) {
  const roleCount = (db.registration.roles || []).length;
  return buildPanel({
    kicker: guild?.name || "CREEP E-SPOR",
    title: "Kayıt",
    icon: guildIcon(guild),
    sections: [
      {
        title: "Roller",
        body: roleCount
          ? `${emojiText("badge")} **${roleCount} rol** var. Menüden seç.`
          : `${emojiText("warn")} Henüz rol yok.`
      },
      {
        title: "Not",
        body: "Aynı gruptaki eski rol kalkar.\nYanlış rol için destek talebi aç."
      }
    ],
    footer: "Creep E-Spor",
    banner: "welcome",
    rows: registrationComponents()
  });
}

async function sendRegistrationPanel(channel) {
  const msg = await channel.send(registrationPayload(channel.guild));
  db.registration.channelId = channel.id;
  db.registration.messageId = msg.id;
  scheduleSave();
  return msg;
}

async function setRegistrationRoles(interaction, roleEntries) {
  if (!hasFullPower(interaction.member) && !canUseBot(interaction.member)) {
    return interaction.reply(shape({ content: "Yetkin yok.", ephemeral: true }));
  }
  const guild = interaction.guild;
  await guild.channels.fetch().catch(() => null);
  const safeEntries = [];
  for (const entry of roleEntries) {
    const role = guild.roles.cache.get(entry.roleId) || (await guild.roles.fetch(entry.roleId).catch(() => null));
    if (role && roleIsDangerous(role)) continue;
    safeEntries.push(entry);
  }
  db.registration.roles = safeEntries;
  scheduleSave();

  if (db.registration.channelId && db.registration.messageId) {
    try {
      const ch = await interaction.client.channels.fetch(db.registration.channelId);
      const msg = await ch.messages.fetch(db.registration.messageId);
      await msg.edit({
        ...registrationPayload(guild)
      });
    } catch {
      /* ignore */
    }
  }

  await adminLog(interaction.client, "Kayıt rolleri", `${interaction.user} · ${safeEntries.length} rol`);
  return interaction.reply(
    shape({
      embeds: [success("Kayıt güncellendi", `${safeEntries.length} rol menüde.`)],
      ephemeral: true
    })
  );
}

async function handleRegistrationSelect(interaction) {
  if (!interaction.customId.startsWith("reg:pick:")) return false;

  const roleId = interaction.values[0];
  const entry = (db.registration.roles || []).find((r) => r.roleId === roleId);
  if (!entry) {
    await interaction.reply(shape({ content: "Rol bulunamadı.", ephemeral: true }));
    return true;
  }
  await interaction.guild.channels.fetch().catch(() => null);
  const role = interaction.guild.roles.cache.get(roleId);
  if (!role || roleIsDangerous(role)) {
    await interaction.reply(shape({ content: "Bu rol verilemez.", ephemeral: true }));
    return true;
  }

  const member = interaction.member;
  if (entry.group) {
    for (const r of db.registration.roles) {
      if (r.group === entry.group && r.roleId !== roleId && member.roles.cache.has(r.roleId)) {
        await member.roles.remove(r.roleId).catch(() => null);
      }
    }
  }

  await member.roles.add(roleId, "Kayıt paneli");
  if (!member.roles.cache.has(config.roles.auto)) {
    await member.roles.add(config.roles.auto, "Kayıt üye rolü").catch(() => null);
  }

  await botLog(interaction.client, "Kayıt tamamlandı", `${member} → <@&${roleId}>`);

  await interaction.reply(
    shape({
      embeds: [success("Kayıt tamam", `Rol: <@&${roleId}>`)],
      ephemeral: true
    })
  );
  return true;
}

module.exports = {
  sendRegistrationPanel,
  setRegistrationRoles,
  handleRegistrationSelect,
  registrationComponents
};
