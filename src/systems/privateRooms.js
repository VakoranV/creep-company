const {
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const config = require("../config");
const { db, scheduleSave } = require("../db");
const { panelEmbed, success, danger } = require("../utils/embeds");
const { voiceLog } = require("../utils/logger");
const { canUseBot } = require("../utils/permissions");

async function ensureCat(guild) {
  let cat = guild.channels.cache.find(
    (c) => c.type === ChannelType.GuildCategory && c.name === config.rooms.categoryName
  );
  if (!cat) {
    cat = await guild.channels.create({
      name: config.rooms.categoryName,
      type: ChannelType.GuildCategory
    });
  }
  return cat;
}

async function sendPrivateRoomPanel(channel) {
  const embed = panelEmbed(
    "Özel Oda Sistemi",
    "Kendi ses odanı aç. Üye eklemek için `/oda-ekle` kullan."
  );
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("room:create").setLabel("Oda Oluştur").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("room:delete").setLabel("Odamı Sil").setStyle(ButtonStyle.Danger)
  );
  return channel.send({ embeds: [embed], components: [row] });
}

async function createPrivateRoom(interaction) {
  const existing = Object.values(db.privateRooms).find(
    (r) => r.ownerId === interaction.user.id && r.active
  );
  if (existing) {
    return interaction.reply({ content: `Odan var: <#${existing.channelId}>`, ephemeral: true });
  }
  const cat = await ensureCat(interaction.guild);
  const name = `ozel-${interaction.user.username}`.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 90);
  const channel = await interaction.guild.channels.create({
    name: name || `ozel-${interaction.user.id}`,
    type: ChannelType.GuildVoice,
    parent: cat.id,
    permissionOverwrites: [
      { id: interaction.guild.id, deny: [PermissionFlagsBits.Connect, PermissionFlagsBits.ViewChannel] },
      {
        id: interaction.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.Connect,
          PermissionFlagsBits.Speak,
          PermissionFlagsBits.Stream,
          PermissionFlagsBits.MoveMembers
        ]
      },
      {
        id: config.roles.staff,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.MoveMembers]
      },
      {
        id: interaction.client.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.Connect,
          PermissionFlagsBits.ManageChannels
        ]
      }
    ]
  });
  db.privateRooms[channel.id] = {
    channelId: channel.id,
    ownerId: interaction.user.id,
    active: true,
    createdAt: Date.now()
  };
  scheduleSave();
  await voiceLog(interaction.client, "Özel oda", `${interaction.user} → <#${channel.id}>`);
  return interaction.reply({ embeds: [success("Hazır", `<#${channel.id}>`)], ephemeral: true });
}

async function deleteOwnRoom(interaction) {
  const room = Object.values(db.privateRooms).find(
    (r) => r.ownerId === interaction.user.id && r.active
  );
  if (!room) return interaction.reply({ content: "Aktif odan yok.", ephemeral: true });
  const ch = await interaction.guild.channels.fetch(room.channelId).catch(() => null);
  if (ch) await ch.delete("Özel oda silindi").catch(() => null);
  room.active = false;
  scheduleSave();
  return interaction.reply({ embeds: [danger("Silindi", "Odan kaldırıldı.")], ephemeral: true });
}

async function addToRoom(interaction, user) {
  let room = Object.values(db.privateRooms).find(
    (r) => r.ownerId === interaction.user.id && r.active
  );
  if (!room && canUseBot(interaction.member)) {
    room = Object.values(db.privateRooms).find(
      (r) => r.channelId === interaction.channel.id && r.active
    );
  }
  if (!room) return interaction.reply({ content: "Oda bulunamadı.", ephemeral: true });
  const ch = await interaction.guild.channels.fetch(room.channelId).catch(() => null);
  if (!ch) return interaction.reply({ content: "Kanal yok.", ephemeral: true });
  await ch.permissionOverwrites.edit(user.id, { ViewChannel: true, Connect: true, Speak: true });
  return interaction.reply({ embeds: [success("Eklendi", `${user}`)], ephemeral: true });
}

async function handleRoomInteraction(interaction) {
  if (interaction.customId === "room:create") return createPrivateRoom(interaction);
  if (interaction.customId === "room:delete") return deleteOwnRoom(interaction);
}

module.exports = { sendPrivateRoomPanel, handleRoomInteraction, addToRoom };
