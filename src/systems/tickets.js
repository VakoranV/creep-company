const {
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder
} = require("discord.js");
const fs = require("node:fs");
const path = require("node:path");
const config = require("../config");
const { db, scheduleSave } = require("../db");
const { panelEmbed, success, danger } = require("../utils/embeds");
const { adminLog } = require("../utils/logger");
const { canUseBot, hasFullPower } = require("../utils/permissions");

async function ensureCategory(guild, name) {
  let cat = guild.channels.cache.find(
    (c) => c.type === ChannelType.GuildCategory && c.name === name
  );
  if (!cat) {
    cat = await guild.channels.create({
      name,
      type: ChannelType.GuildCategory,
      reason: "CREEP ticket"
    });
  }
  return cat;
}

function nextNumber() {
  db.ticketCounter = (db.ticketCounter || 0) + 1;
  scheduleSave();
  return String(db.ticketCounter).padStart(4, "0");
}

function ticketButtons() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("ticket:claim").setLabel("Üstlen").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("ticket:add").setLabel("Üye Ekle").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("ticket:unlimited").setLabel("Sınırsız").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId("ticket:transcript").setLabel("Geçmiş").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("ticket:close").setLabel("Kapat").setStyle(ButtonStyle.Danger)
  );
}

async function sendTicketPanel(channel) {
  const embed = panelEmbed(
    "Destek Merkezi",
    [
      "Sorun, şikayet veya talebin için ticket aç.",
      "",
      "**Kurallar:** gereksiz ticket yok · tek açık ticket · saygılı ol",
      "",
      "Yetki başvurusu için alttaki yeşil butonu kullan."
    ].join("\n")
  );

  const select = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("ticket:open")
      .setPlaceholder("Ticket türü seç…")
      .addOptions(
        { label: "Genel Destek", value: "support", description: "Yardım / sorun" },
        { label: "Şikayet", value: "report", description: "Kullanıcı / içerik" },
        { label: "Diğer", value: "other", description: "Diğer talepler" }
      )
  );

  const staffRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket:open:staff")
      .setLabel("Yetkili Başvurusu")
      .setStyle(ButtonStyle.Success)
  );

  return channel.send({ embeds: [embed], components: [select, staffRow] });
}

async function createTicket(interaction, type) {
  const open = Object.values(db.tickets).find(
    (t) => t.ownerId === interaction.user.id && !t.closed && t.type !== "staff"
  );
  if (open && type !== "staff") {
    return interaction.reply({ content: `Açık ticketin var: <#${open.channelId}>`, ephemeral: true });
  }

  const isStaff = type === "staff";
  const category = await ensureCategory(
    interaction.guild,
    isStaff ? config.tickets.staffApplyCategoryName : config.tickets.categoryName
  );
  const num = nextNumber();
  const prefix = isStaff ? "basvuru" : "ticket";
  const name = `${prefix}-${num}-${interaction.user.username}`
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 90);

  const overwrites = [
    { id: interaction.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: interaction.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.ReadMessageHistory
      ]
    },
    {
      id: config.roles.staff,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.ReadMessageHistory
      ]
    },
    ...config.roles.exempt.map((id) => ({
      id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ReadMessageHistory
      ]
    })),
    {
      id: interaction.client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.AttachFiles
      ]
    }
  ];

  const channel = await interaction.guild.channels.create({
    name,
    type: ChannelType.GuildText,
    parent: category.id,
    permissionOverwrites: overwrites
  });

  db.tickets[channel.id] = {
    channelId: channel.id,
    ownerId: interaction.user.id,
    type,
    claimedBy: null,
    unlimited: false,
    closed: false,
    createdAt: Date.now()
  };
  scheduleSave();

  await channel.send({
    content: `<@${interaction.user.id}> | <@&${config.roles.staff}>`,
    embeds: [
      success(
        isStaff ? `Yetki Başvurusu #${num}` : `Ticket #${num}`,
        `Sahip: <@${interaction.user.id}>\nTür: **${type}**\n\nÜstlen · Üye ekle · Sınırsız · Geçmiş · Kapat`
      )
    ],
    components: [ticketButtons()]
  });

  await adminLog(interaction.client, "Ticket açıldı", `<#${channel.id}> — <@${interaction.user.id}> (${type})`);
  return interaction.reply({ content: `Hazır: <#${channel.id}>`, ephemeral: true });
}

async function saveTranscript(channel) {
  const lines = [];
  let lastId;
  for (let i = 0; i < 20; i++) {
    const batch = await channel.messages.fetch({ limit: 100, ...(lastId ? { before: lastId } : {}) });
    if (!batch.size) break;
    for (const m of batch.values()) {
      lines.push(`[${m.createdAt.toISOString()}] ${m.author.tag}: ${m.content}`);
    }
    lastId = batch.last().id;
    if (batch.size < 100) break;
  }
  lines.reverse();
  const dir = path.join(process.cwd(), "data", "transcripts");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${channel.id}-${Date.now()}.txt`);
  fs.writeFileSync(file, lines.join("\n") || "(boş)", "utf8");
  return file;
}

async function addUserToTicket(interaction, user) {
  const ticket = db.tickets[interaction.channelId];
  if (!ticket || ticket.closed) {
    return interaction.reply({ content: "Bu kanal aktif ticket değil.", ephemeral: true });
  }
  if (!canUseBot(interaction.member) && interaction.user.id !== ticket.ownerId) {
    return interaction.reply({ content: "Yetkin yok.", ephemeral: true });
  }
  await interaction.channel.permissionOverwrites.edit(user.id, {
    ViewChannel: true,
    SendMessages: true,
    ReadMessageHistory: true,
    AttachFiles: true
  });
  await adminLog(interaction.client, "Ticket üye", `<#${interaction.channelId}> + ${user}`);
  return interaction.reply({ embeds: [success("Eklendi", `${user} ticket'a eklendi.`)] });
}

async function handleTicketInteraction(interaction) {
  const id = interaction.customId;
  if (id === "ticket:open:staff") return createTicket(interaction, "staff");
  if (interaction.isStringSelectMenu() && id === "ticket:open") {
    return createTicket(interaction, interaction.values[0] || "support");
  }
  if (!id.startsWith("ticket:")) return false;

  const ticket = db.tickets[interaction.channelId];
  if (!ticket || ticket.closed) {
    return interaction.reply({ content: "Aktif ticket değil.", ephemeral: true });
  }

  if (id === "ticket:claim") {
    if (!canUseBot(interaction.member)) {
      return interaction.reply({ content: "Sadece yetkili.", ephemeral: true });
    }
    ticket.claimedBy = interaction.user.id;
    scheduleSave();
    await adminLog(interaction.client, "Ticket claim", `<#${interaction.channelId}> — ${interaction.user}`);
    return interaction.reply({ content: `Üstlenen: ${interaction.user}` });
  }

  if (id === "ticket:unlimited") {
    if (!canUseBot(interaction.member)) {
      return interaction.reply({ content: "Yetkin yok.", ephemeral: true });
    }
    ticket.unlimited = true;
    scheduleSave();
    await interaction.channel.setRateLimitPerUser(0).catch(() => null);
    await interaction.channel
      .setName(interaction.channel.name.replace(/^(ticket|basvuru)-/, "sinirsiz-").slice(0, 100))
      .catch(() => null);
    return interaction.reply({ embeds: [success("Sınırsız", "Ticket sınırsıza alındı.")] });
  }

  if (id === "ticket:add") {
    return interaction.reply({
      content: "Üye eklemek için `/ticket-ekle` kullan.",
      ephemeral: true
    });
  }

  if (id === "ticket:transcript") {
    await interaction.deferReply({ ephemeral: true });
    const file = await saveTranscript(interaction.channel);
    return interaction.editReply({ content: `Kaydedildi: \`${path.basename(file)}\`` });
  }

  if (id === "ticket:close") {
    if (
      !canUseBot(interaction.member) &&
      interaction.user.id !== ticket.ownerId &&
      !hasFullPower(interaction.member)
    ) {
      return interaction.reply({ content: "Yetkin yok.", ephemeral: true });
    }
    await interaction.reply({ embeds: [danger("Kapanıyor", "5 saniye içinde silinecek.")] });
    try {
      await saveTranscript(interaction.channel);
    } catch {
      /* ignore */
    }
    ticket.closed = true;
    scheduleSave();
    setTimeout(async () => {
      await interaction.channel.delete("Ticket kapatıldı").catch(() => null);
      delete db.tickets[interaction.channelId];
      scheduleSave();
    }, 5000);
    return true;
  }

  return false;
}

module.exports = {
  sendTicketPanel,
  handleTicketInteraction,
  addUserToTicket,
  createTicket,
  saveTranscript
};
