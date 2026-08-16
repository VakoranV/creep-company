const {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const config = require("../config");
const { db, scheduleSave } = require("../db");
const { panelEmbed, success } = require("../utils/embeds");
const { adminLog, botLog } = require("../utils/logger");
const { canUseBot, hasFullPower } = require("../utils/permissions");

function registrationComponents() {
  const roles = db.registration.roles || [];
  if (!roles.length) {
    return [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("reg:noop")
          .setLabel("Roller henüz ayarlanmadı")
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
        .setPlaceholder(idx === 0 ? "Kayıt rolü seç" : `Kayıt (${idx + 1})`)
        .setMinValues(1)
        .setMaxValues(1)
        .addOptions(
          chunk.map((r) => ({
            label: r.label.slice(0, 100),
            value: r.roleId,
            description: (r.description || "Kayıt").slice(0, 100)
          }))
        )
    )
  );
}

async function sendRegistrationPanel(channel) {
  const embed = panelEmbed(
    "Kayıt Paneli",
    "Sunucuya hoş geldin. Aşağıdan kayıt rolünü seç.\nYetkili olmak için ticket panelindeki **Yetkili Başvurusu** butonunu kullan."
  );
  const msg = await channel.send({ embeds: [embed], components: registrationComponents() });
  db.registration.channelId = channel.id;
  db.registration.messageId = msg.id;
  scheduleSave();
  return msg;
}

async function setRegistrationRoles(interaction, roleEntries) {
  if (!hasFullPower(interaction.member) && !canUseBot(interaction.member)) {
    return interaction.reply({ content: "Yetkin yok.", ephemeral: true });
  }
  db.registration.roles = roleEntries;
  scheduleSave();
  if (db.registration.channelId && db.registration.messageId) {
    try {
      const ch = await interaction.client.channels.fetch(db.registration.channelId);
      const msg = await ch.messages.fetch(db.registration.messageId);
      await msg.edit({ components: registrationComponents() });
    } catch {
      /* ignore */
    }
  }
  await adminLog(interaction.client, "Kayıt rolleri", `${interaction.user} · ${roleEntries.length} rol`);
  return interaction.reply({
    embeds: [success("Kaydedildi", `${roleEntries.length} rol`)],
    ephemeral: true
  });
}

async function handleRegistrationSelect(interaction) {
  if (!interaction.customId.startsWith("reg:pick:")) return false;
  const roleId = interaction.values[0];
  const entry = (db.registration.roles || []).find((r) => r.roleId === roleId);
  if (!entry) {
    await interaction.reply({ content: "Rol yok.", ephemeral: true });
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
  await botLog(interaction.client, "Kayıt", `${member} → <@&${roleId}>`);
  await interaction.reply({
    embeds: [success("Kayıt alındı", `Rol: <@&${roleId}>`)],
    ephemeral: true
  });
  return true;
}

module.exports = {
  sendRegistrationPanel,
  setRegistrationRoles,
  handleRegistrationSelect,
  registrationComponents
};
