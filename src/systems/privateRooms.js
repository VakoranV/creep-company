const {
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags
} = require("discord.js");
const config = require("../config");
const { db, scheduleSave } = require("../db");
const { panelEmbed, success, danger } = require("../utils/embeds");
const { buildPanel, guildIcon } = require("../utils/panels");
const { buttonEmoji, emojiText } = require("../utils/emoji");
const { voiceLog, shape } = require("../utils/logger");
const { canUseBot } = require("../utils/permissions");
const { cooldown } = require("../utils/safety");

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

function roomRows() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("room:create").setLabel("Oda oluştur").setEmoji(buttonEmoji("voice")).setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("room:delete").setLabel("Odamı sil").setEmoji(buttonEmoji("trash")).setStyle(ButtonStyle.Danger)
    )
  ];
}

async function sendPrivateRoomPanel(channel) {
  return channel.send(
    buildPanel({
      kicker: channel.guild?.name || "CREEP E-SPOR",
      title: "Özel oda",
      icon: guildIcon(channel.guild),
      sections: [
        {
          title: "Ses",
          body: [
            `${emojiText("voice")} **Oda oluştur** — Sana ait kanal. Görmeyen giremez.`,
            `${emojiText("trash")} **Odamı sil** — Kanalı kapatır.`,
            "Davet: `/oda-ekle`. Kişi başı bir oda."
          ].join("\n")
        }
      ],
      footer: "Creep E-Spor",
      banner: "welcome",
      rows: roomRows()
    })
  );
}

async function createPrivateRoom(interaction) {
  const existing = Object.values(db.privateRooms).find(
    (r) => r.ownerId === interaction.user.id && r.active
  );
  if (existing) {
    return interaction.reply(
      shape({
        embeds: [
          panelEmbed({
            title: "Odan zaten açık",
            description: `Önce bunu kapat: <#${existing.channelId}>`,
            color: config.brand.warn
          })
        ],
        ephemeral: true
      })
    );
  }
  const wait = cooldown(`room:${interaction.user.id}`, 10000);
  if (wait) return interaction.reply(shape({ content: `${wait} sn bekle.`, ephemeral: true }));

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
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

  await voiceLog(interaction.client, "Özel oda açıldı", `${interaction.user} → <#${channel.id}>`);

  return interaction.editReply({
    embeds: [success("Oda açıldı", `Kanal: <#${channel.id}>\nDavet: \`/oda-ekle\``)]
  });
}

async function deleteOwnRoom(interaction) {
  const room = Object.values(db.privateRooms).find(
    (r) => r.ownerId === interaction.user.id && r.active
  );
  if (!room) {
    return interaction.reply(
      shape({ embeds: [danger("Oda yok", "Açık özel odan bulunmuyor.")], ephemeral: true })
    );
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const ch = await interaction.guild.channels.fetch(room.channelId).catch(() => null);
  if (ch) await ch.delete("Özel oda silindi").catch(() => null);
  room.active = false;
  scheduleSave();

  await voiceLog(interaction.client, "Özel oda silindi", `${interaction.user} odasını kapattı.`);

  return interaction.editReply({ embeds: [danger("Oda kapandı", "Ses kanalın silindi.")] });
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
  if (!room) {
    return interaction.reply(
      shape({ embeds: [danger("Oda yok", "Önce panelden oda aç.")], ephemeral: true })
    );
  }

  const ch = await interaction.guild.channels.fetch(room.channelId).catch(() => null);
  if (!ch) {
    return interaction.reply(shape({ embeds: [danger("Kanal yok", "Ses kanalı durmuyor.")], ephemeral: true }));
  }

  await ch.permissionOverwrites.edit(user.id, { ViewChannel: true, Connect: true, Speak: true });

  return interaction.reply(
    shape({
      embeds: [success("Davet edildi", `${user} artık <#${ch.id}> kanalına girebilir.`)],
      ephemeral: true
    })
  );
}

async function handleRoomInteraction(interaction) {
  if (interaction.customId === "room:create") return createPrivateRoom(interaction);
  if (interaction.customId === "room:delete") return deleteOwnRoom(interaction);
}

module.exports = { sendPrivateRoomPanel, handleRoomInteraction, addToRoom };
