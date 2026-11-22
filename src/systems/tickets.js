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
const { panelEmbed, success, danger, section, LINE } = require("../utils/embeds");
const { adminLog } = require("../utils/logger");
const { canUseBot, hasFullPower } = require("../utils/permissions");

const TYPE_LABELS = {
  support: "🆘 Genel Destek",
  report: "🚨 Şikayet",
  other: "📋 Diğer",
  staff: "👑 Yetkili Başvurusu"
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
      new ButtonBuilder()
        .setCustomId("ticket:claim")
        .setLabel("Üstlen")
        .setStyle(ButtonStyle.Primary)
        .setEmoji("📌"),
      new ButtonBuilder()
        .setCustomId("ticket:add")
        .setLabel("Üye Ekle")
        .setStyle(ButtonStyle.Secondary)
        .setEmoji("➕"),
      new ButtonBuilder()
        .setCustomId("ticket:unlimited")
        .setLabel("Sınırsız")
        .setStyle(ButtonStyle.Success)
        .setEmoji("♾️")
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("ticket:transcript")
        .setLabel("Geçmiş Kaydet")
        .setStyle(ButtonStyle.Secondary)
        .setEmoji("📜"),
      new ButtonBuilder()
        .setCustomId("ticket:close")
        .setLabel("Kapat")
        .setStyle(ButtonStyle.Danger)
        .setEmoji("🔒")
    )
  ];
}

function ticketPanelEmbed() {
  return panelEmbed({
    title: "🎫 Destek Merkezi",
    subtitle: "Profesyonel yardım & başvuru sistemi",
    description: [
      "Ekibimiz en kısa sürede seninle ilgilenecek. Aşağıdan **ticket türünü** seç veya **yetkili başvurusu** için yeşil butonu kullan.",
      "",
      section("Ticket türleri", [
        "**Genel Destek** — teknik sorun, yardım",
        "**Şikayet** — kullanıcı veya kural ihlali",
        "**Diğer** — yukarıdakilere uymayan talepler"
      ]),
      "",
      section("Kurallar", [
        "Gereksiz ticket açma",
        "Aynı anda tek destek ticketi",
        "Saygılı ve net yaz",
        "Spam / troll ticket → ceza"
      ]),
      "",
      `**Ort. yanıt:** yetkili müsaitliğine göre · **Log:** <#${config.channels.adminLog}>`
    ].join("\n"),
    fields: [
      { name: "📌 Yetkili işlemleri", value: "Claim · Üye ekle · Sınırsız · Transcript · Kapat", inline: false }
    ],
    footerLine: `\n${LINE}\n*Yetkili olmak istiyorsan alttaki **Yetkili Başvurusu** butonuna bas.*`
  });
}

async function sendTicketPanel(channel) {
  const select = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("ticket:open")
      .setPlaceholder("🎫 Ticket türünü seç…")
      .addOptions(
        {
          label: "Genel Destek",
          value: "support",
          description: "Sorun, hata veya yardım talebi",
          emoji: "🆘"
        },
        {
          label: "Şikayet",
          value: "report",
          description: "Kullanıcı / içerik şikayeti",
          emoji: "🚨"
        },
        {
          label: "Diğer",
          value: "other",
          description: "Diğer konular",
          emoji: "📋"
        }
      )
  );

  const staffRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket:open:staff")
      .setLabel("Yetkili Başvurusu")
      .setStyle(ButtonStyle.Success)
      .setEmoji("👑")
  );

  return channel.send({
    embeds: [ticketPanelEmbed()],
    components: [select, staffRow]
  });
}

function ticketOpenEmbed(num, type, userId) {
  const label = TYPE_LABELS[type] || type;
  return panelEmbed({
    title: `${label} · #${num}`,
    subtitle: "Ticket kanalı aktif",
    description: [
      `Merhaba <@${userId}>, talebin alındı.`,
      "",
      section("Bilgiler", [
        `**Sahip:** <@${userId}>`,
        `**Tür:** ${label}`,
        `**Durum:** 🟡 Beklemede`,
        `**Oluşturulma:** <t:${Math.floor(Date.now() / 1000)}:F>`
      ]),
      "",
      section("Yetkili notu", [
        "Claimleyerek ticketi üstlen",
        "Üye eklemek için `/ticket-ekle`",
        "Kapatmadan önce gerekirse **Geçmiş Kaydet**"
      ])
    ].join("\n"),
    color: config.brand.success,
    fields: [
      { name: "📌 Üstlen", value: "Ticketi sahiplen", inline: true },
      { name: "➕ Üye", value: "`/ticket-ekle`", inline: true },
      { name: "🔒 Kapat", value: "5 sn sonra silinir", inline: true }
    ]
  });
}

async function createTicket(interaction, type) {
  const open = Object.values(db.tickets).find(
    (t) => t.ownerId === interaction.user.id && !t.closed && t.type !== "staff"
  );
  if (open && type !== "staff") {
    return interaction.reply({
      embeds: [
        panelEmbed({
          title: "⚠️ Zaten açık ticketin var",
          description: `Devam etmek için: <#${open.channelId}>\nYeni ticket açmadan önce mevcut talebi kapat.`,
          color: config.brand.warn
        })
      ],
      ephemeral: true
    });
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
    embeds: [ticketOpenEmbed(num, type, interaction.user.id)],
    components: ticketButtons()
  });

  await adminLog(
    interaction.client,
    "Ticket açıldı",
    `<#${channel.id}> — <@${interaction.user.id}> · ${TYPE_LABELS[type] || type}`
  );

  return interaction.reply({
    embeds: [
      success(
        "Ticket oluşturuldu",
        `Kanalın hazır: <#${channel.id}>\nLütfen sorununu **detaylı** yaz; ekran görüntüsü ekleyebilirsin.`
      )
    ],
    ephemeral: true
  });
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
    return interaction.reply({
      embeds: [danger("Geçersiz", "Bu kanal aktif bir ticket değil.")],
      ephemeral: true
    });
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
  return interaction.reply({
    embeds: [success("Üye eklendi", `${user} artık bu ticketi görebilir.`)]
  });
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
    return interaction.reply({
      embeds: [danger("Kapalı", "Bu ticket artık aktif değil.")],
      ephemeral: true
    });
  }

  if (id === "ticket:claim") {
    if (!canUseBot(interaction.member)) {
      return interaction.reply({ content: "Sadece yetkili claimleyebilir.", ephemeral: true });
    }
    ticket.claimedBy = interaction.user.id;
    scheduleSave();
    await adminLog(interaction.client, "Ticket claim", `<#${interaction.channelId}> — ${interaction.user}`);
    return interaction.reply({
      embeds: [
        success("Ticket üstlenildi", `${interaction.user} bu talebi yönetiyor.\nDurum: 🟢 İşlemde`)
      ]
    });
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
    return interaction.reply({
      embeds: [success("Sınırsız mod", "Slowmode kaldırıldı · kanal sınırsız ticket modunda.")]
    });
  }

  if (id === "ticket:add") {
    return interaction.reply({
      embeds: [
        panelEmbed({
          title: "➕ Üye ekle",
          description: "Birini tickete davet etmek için:\n`/ticket-ekle uye:@kullanici`",
          color: config.brand.info
        })
      ],
      ephemeral: true
    });
  }

  if (id === "ticket:transcript") {
    await interaction.deferReply({ ephemeral: true });
    const file = await saveTranscript(interaction.channel);
    return interaction.editReply({
      embeds: [
        success("Geçmiş kaydedildi", `Dosya: \`${path.basename(file)}\`\nAdmin loga işlendi.`)
      ]
    });
  }

  if (id === "ticket:close") {
    if (
      !canUseBot(interaction.member) &&
      interaction.user.id !== ticket.ownerId &&
      !hasFullPower(interaction.member)
    ) {
      return interaction.reply({ content: "Yetkin yok.", ephemeral: true });
    }
    await interaction.reply({
      embeds: [
        danger(
          "Ticket kapanıyor",
          "Geçmiş kaydediliyor…\nKanal **5 saniye** içinde silinecek."
        )
      ]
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
