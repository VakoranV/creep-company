const {
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const config = require("../config");
const { db, scheduleSave } = require("../db");
const { panelEmbed, success, danger, section, LINE } = require("../utils/embeds");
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

function roomPanelEmbed() {
  return panelEmbed({
    title: "🔊 Özel Ses Odası",
    subtitle: "Kişisel ses alanın — sadece sen ve davetlilerin",
    description: [
      "Arkadaşlarınla konuşmak, oyun oynamak veya toplantı yapmak için **kendi ses odanı** oluştur.",
      "",
      section("Nasıl çalışır?", [
        "**Oda Oluştur** — sana özel ses kanalı açılır",
        "Oda varsayılan olarak gizlidir (herkes göremez)",
        "`/oda-ekle` ile arkadaşını davet et",
        "İşin bitince **Odamı Sil** ile kapat"
      ]),
      "",
      section("Kurallar", [
        "Kişi başına **1 aktif oda**",
        "Odayı kötüye kullanma (spam, taciz)",
        "Yetkililer gerektiğinde müdahale edebilir"
      ]),
      "",
      `**Log:** <#${config.channels.voiceLog}>`
    ].join("\n"),
    fields: [
      { name: "👤 Sahip", value: "Sen yönetirsin", inline: true },
      { name: "➕ Davet", value: "`/oda-ekle`", inline: true },
      { name: "🗑️ Sil", value: "Alttaki kırmızı buton", inline: true }
    ],
    footerLine: `\n${LINE}\n*Oda adın kullanıcı adına göre otomatik oluşturulur.*`
  });
}

async function sendPrivateRoomPanel(channel) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("room:create")
      .setLabel("Oda Oluştur")
      .setStyle(ButtonStyle.Primary)
      .setEmoji("🔊"),
    new ButtonBuilder()
      .setCustomId("room:delete")
      .setLabel("Odamı Sil")
      .setStyle(ButtonStyle.Danger)
      .setEmoji("🗑️")
  );
  return channel.send({ embeds: [roomPanelEmbed()], components: [row] });
}

async function createPrivateRoom(interaction) {
  const existing = Object.values(db.privateRooms).find(
    (r) => r.ownerId === interaction.user.id && r.active
  );
  if (existing) {
    return interaction.reply({
      embeds: [
        panelEmbed({
          title: "⚠️ Zaten odan var",
          description: `Aktif odan: <#${existing.channelId}>\nYeni oda açmadan önce mevcut odanı sil.`,
          color: config.brand.warn
        })
      ],
      ephemeral: true
    });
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

  await voiceLog(interaction.client, "Özel oda açıldı", `${interaction.user} → <#${channel.id}>`);

  return interaction.reply({
    embeds: [
      success(
        "Özel odan hazır",
        [
          `Kanal: <#${channel.id}>`,
          "",
          "› Sese gir ve arkadaşlarını `/oda-ekle` ile davet et",
          "› Bitince panelden **Odamı Sil** kullan"
        ].join("\n")
      )
    ],
    ephemeral: true
  });
}

async function deleteOwnRoom(interaction) {
  const room = Object.values(db.privateRooms).find(
    (r) => r.ownerId === interaction.user.id && r.active
  );
  if (!room) {
    return interaction.reply({
      embeds: [danger("Oda yok", "Silinecek aktif özel odan bulunmuyor.")],
      ephemeral: true
    });
  }

  const ch = await interaction.guild.channels.fetch(room.channelId).catch(() => null);
  if (ch) await ch.delete("Özel oda silindi").catch(() => null);
  room.active = false;
  scheduleSave();

  await voiceLog(interaction.client, "Özel oda silindi", `${interaction.user} odasını kapattı.`);

  return interaction.reply({
    embeds: [danger("Oda kapatıldı", "Özel ses odan başarıyla silindi.")],
    ephemeral: true
  });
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
    return interaction.reply({
      embeds: [danger("Oda bulunamadı", "Önce panelden oda oluştur veya aktif odan olduğundan emin ol.")],
      ephemeral: true
    });
  }

  const ch = await interaction.guild.channels.fetch(room.channelId).catch(() => null);
  if (!ch) {
    return interaction.reply({ embeds: [danger("Hata", "Ses kanalı artık mevcut değil.")], ephemeral: true });
  }

  await ch.permissionOverwrites.edit(user.id, { ViewChannel: true, Connect: true, Speak: true });

  return interaction.reply({
    embeds: [success("Davet edildi", `${user} artık <#${ch.id}> odasına girebilir.`)],
    ephemeral: true
  });
}

async function handleRoomInteraction(interaction) {
  if (interaction.customId === "room:create") return createPrivateRoom(interaction);
  if (interaction.customId === "room:delete") return deleteOwnRoom(interaction);
}

module.exports = { sendPrivateRoomPanel, handleRoomInteraction, addToRoom };
