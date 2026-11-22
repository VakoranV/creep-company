const {
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags
} = require("discord.js");
const fs = require("node:fs");
const path = require("node:path");
const config = require("../config");
const { db, scheduleSave } = require("../db");
const { panelEmbed, success, danger, section, decorate } = require("../utils/embeds");
const { adminLog, shape } = require("../utils/logger");
const { canUseBot, hasFullPower } = require("../utils/permissions");
const { cooldown, isSnowflake } = require("../utils/safety");

const TYPE_LABELS = {
  support: "Genel destek",
  report: "Şikayet",
  other: "Diğer",
  staff: "Yetkili başvurusu"
};

async function ensureCategory(guild, name) {
  let cat = guild.channels.cache.find(
    (c) => c.type === ChannelType.GuildCategory && c.name === name
  );
  if (!cat) {
    cat = await guild.channels.create({
      name,
      type: ChannelType.GuildCategory,
      reason: "CREEP ticket kategorisi"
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
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("ticket:claim").setLabel("Üstlen").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("ticket:add").setLabel("Üye ekle").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("ticket:unlimited").setLabel("Yavaş modu kapat").setStyle(ButtonStyle.Success)
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("ticket:transcript").setLabel("Kayıt al").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("ticket:close").setLabel("Kapat").setStyle(ButtonStyle.Danger)
    )
  ];
}

function ticketPanelEmbed() {
  return panelEmbed({
    title: "Destek",
    description: [
      "Menüden tür seç. Yetkili başvurusu alttaki buton.",
      "",
      section("Türler", [
        "Genel destek: sorun ve yardım",
        "Şikayet: kural ihlali",
        "Diğer: kalan konular"
      ]),
      "",
      "Aynı anda tek destek talebi açılır. Boş veya spam talep kapatılır."
    ].join("\n")
  });
}

async function sendTicketPanel(channel) {
  const select = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("ticket:open")
      .setPlaceholder("Tür seç")
      .addOptions(
        { label: "Genel destek", value: "support", description: "Sorun veya yardım" },
        { label: "Şikayet", value: "report", description: "Kural ihlali" },
        { label: "Diğer", value: "other", description: "Kalan konular" }
      )
  );

  const staffRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket:open:staff")
      .setLabel("Yetkili başvurusu")
      .setStyle(ButtonStyle.Success)
  );

  return channel.send({
    ...decorate(ticketPanelEmbed(), "ticket"),
    components: [select, staffRow]
  });
}

function ticketOpenEmbed(num, type, userId) {
  const label = TYPE_LABELS[type] || type;
  return panelEmbed({
    title: `${label} · #${num}`,
    description: [
      `<@${userId}>, talebin açıldı.`,
      "",
      `Tür: ${label}`,
      `Zaman: <t:${Math.floor(Date.now() / 1000)}:f>`,
      "",
      "Yetkili üstlenir. Üye eklemek için buton veya `/ticket-ekle`. Kapatınca kanal silinir."
    ].join("\n"),
    color: config.brand.accent
  });
}

async function createTicket(interaction, type) {
  const open = Object.values(db.tickets).find(
    (t) => t.ownerId === interaction.user.id && !t.closed && t.type !== "staff"
  );
  if (open && type !== "staff") {
    return interaction.reply(
      shape({
        embeds: [
          panelEmbed({
            title: "Açık talebin var",
            description: `Önce bunu kapat: <#${open.channelId}>`,
            color: config.brand.warn
          })
        ],
        ephemeral: true
      })
    );
  }
  const wait = cooldown(`ticket:${interaction.user.id}:${type === "staff" ? "staff" : "destek"}`, 15000);
  if (wait) {
    return interaction.reply(shape({ content: `${wait} sn bekle.`, ephemeral: true }));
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
    topic: `CREEP Ticket #${num} · ${type} · owner:${interaction.user.id}`,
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
    content: `<@${interaction.user.id}> · <@&${config.roles.staff}>`,
    ...decorate(ticketOpenEmbed(num, type, interaction.user.id), "ticket"),
    components: ticketButtons(),
    allowedMentions: { users: [interaction.user.id], roles: [config.roles.staff] }
  });

  await adminLog(
    interaction.client,
    "Ticket açıldı",
    `<#${channel.id}> — <@${interaction.user.id}> · ${TYPE_LABELS[type] || type}`
  );

  return interaction.reply(
    shape({
      embeds: [success("Talep açıldı", `Kanal: <#${channel.id}>`)],
      ephemeral: true
    })
  );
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
    return interaction.reply(
      shape({
        embeds: [danger("Geçersiz", "Bu kanal açık bir talep değil.")],
        ephemeral: true
      })
    );
  }
  if (!canUseBot(interaction.member) && interaction.user.id !== ticket.ownerId) {
    return interaction.reply(shape({ content: "Yetkin yok.", ephemeral: true }));
  }
  if (user.bot) return interaction.reply(shape({ content: "Bot eklenmez.", ephemeral: true }));
  await interaction.channel.permissionOverwrites.edit(user.id, {
    ViewChannel: true,
    SendMessages: true,
    ReadMessageHistory: true,
    AttachFiles: true
  });
  await adminLog(interaction.client, "Ticket üye", `<#${interaction.channelId}> + ${user}`);
  return interaction.reply({
    embeds: [success("Üye eklendi", `${user} bu talebi görebilir.`)],
    allowedMentions: { users: [user.id] }
  });
}

async function handleTicketInteraction(interaction) {
  const id = interaction.customId;
  if (interaction.isModalSubmit?.() && id === "ticket:add-modal") {
    const raw = interaction.fields.getTextInputValue("user_id").trim();
    if (!isSnowflake(raw)) {
      return interaction.reply(shape({ content: "ID geçersiz.", ephemeral: true }));
    }
    const user = await interaction.client.users.fetch(raw).catch(() => null);
    if (!user) return interaction.reply(shape({ content: "Kullanıcı bulunamadı.", ephemeral: true }));
    return addUserToTicket(interaction, user);
  }
  if (id === "ticket:open:staff") return createTicket(interaction, "staff");
  if (interaction.isStringSelectMenu() && id === "ticket:open") {
    const picked = interaction.values[0];
    const type = ["support", "report", "other"].includes(picked) ? picked : "support";
    return createTicket(interaction, type);
  }
  if (!id.startsWith("ticket:")) return false;

  const ticket = db.tickets[interaction.channelId];
  if (!ticket || ticket.closed) {
    return interaction.reply(
      shape({
        embeds: [danger("Kapalı", "Bu talep artık açık değil.")],
        ephemeral: true
      })
    );
  }

  if (id === "ticket:claim") {
    if (!canUseBot(interaction.member)) {
      return interaction.reply(shape({ content: "Bunu yetkili üstlenir.", ephemeral: true }));
    }
    ticket.claimedBy = interaction.user.id;
    scheduleSave();
    await adminLog(interaction.client, "Ticket claim", `<#${interaction.channelId}> — ${interaction.user}`);
    return interaction.reply({
      embeds: [success("Üstlenildi", `${interaction.user} bu talebe bakıyor.`)]
    });
  }

  if (id === "ticket:unlimited") {
    if (!canUseBot(interaction.member)) {
      return interaction.reply(shape({ content: "Yetkin yok.", ephemeral: true }));
    }
    ticket.unlimited = true;
    scheduleSave();
    await interaction.channel.setRateLimitPerUser(0).catch(() => null);
    return interaction.reply({
      embeds: [success("Yavaş mod kapandı", "Bu kanalda bekleme süresi kalktı.")]
    });
  }

  if (id === "ticket:add") {
    const modal = new ModalBuilder().setCustomId("ticket:add-modal").setTitle("Üye ekle");
    const input = new TextInputBuilder()
      .setCustomId("user_id")
      .setLabel("Kullanıcı ID")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMinLength(17)
      .setMaxLength(20);
    modal.addComponents(new ActionRowBuilder().addComponents(input));
    return interaction.showModal(modal);
  }

  if (id === "ticket:transcript") {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const file = await saveTranscript(interaction.channel);
    return interaction.editReply({
      embeds: [success("Kayıt alındı", `Dosya: \`${path.basename(file)}\``)]
    });
  }

  if (id === "ticket:close") {
    if (
      !canUseBot(interaction.member) &&
      interaction.user.id !== ticket.ownerId &&
      !hasFullPower(interaction.member)
    ) {
      return interaction.reply(shape({ content: "Yetkin yok.", ephemeral: true }));
    }
    await interaction.reply({
      embeds: [danger("Talep kapanıyor", "Kayıt alınıyor. Kanal 5 saniye sonra silinir.")]
    });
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
  saveTranscript,
  TYPE_LABELS
};
