const {
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  UserSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ModalBuilder,
  LabelBuilder,
  TextInputBuilder,
  TextInputStyle,
  TextDisplayBuilder,
  AttachmentBuilder,
  MessageFlags
} = require("discord.js");
const fs = require("node:fs");
const path = require("node:path");
const config = require("../config");
const { db, scheduleSave } = require("../db");
const { panelEmbed, success, danger } = require("../utils/embeds");
const { buildPanel, text, sep, withBanner, withThumb, bannerFiles, ContainerBuilder } = require("../utils/panels");
const { adminLog, shape } = require("../utils/logger");
const { canUseBot, canAssignRole } = require("../utils/permissions");
const { cooldown, clip, roleIsDangerous } = require("../utils/safety");

const TYPE_LABELS = {
  support: "Destek talebi",
  report: "Şikayet",
  other: "Diğer",
  staff: "Mod başvurusu",
  verified: "Onaylı rol",
  rank: "Rank doğrulama"
};

function ephemeral(payload) {
  return { ...payload, flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral };
}

function note(interaction, content) {
  return interaction.reply(shape({ content, ephemeral: true }));
}

async function ensureCategory(guild, name) {
  let cat = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name === name);
  if (!cat) {
    cat = await guild.channels.create({
      name,
      type: ChannelType.GuildCategory,
      reason: "Ticket kategorisi"
    });
  }
  return cat;
}

function nextNumber() {
  db.ticketCounter = (db.ticketCounter || 0) + 1;
  scheduleSave();
  return String(db.ticketCounter).padStart(4, "0");
}

function normalizeTicket(ticket) {
  if (!ticket || typeof ticket !== "object") return ticket;
  if (!ticket.checks) ticket.checks = { camera: false, screen: false, rank: false };
  if (!Array.isArray(ticket.answers)) ticket.answers = [];
  if (ticket.subject == null) ticket.subject = "";
  return ticket;
}

function ticketNumber(ticket, channel) {
  if (ticket.number) return String(ticket.number);
  const match = String(channel?.name || "").match(/(\d{4})/);
  return match ? match[1] : "----";
}

function checkButton(key, label, ticket) {
  const on = Boolean(ticket.checks?.[key]);
  return new ButtonBuilder()
    .setCustomId(`ticket:check:${key}`)
    .setLabel(on ? `${label} ✓` : label)
    .setStyle(on ? ButtonStyle.Success : ButtonStyle.Secondary);
}

function openRows() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("ticket:open:destek").setLabel("Destek Talebi").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("ticket:open:onayli").setLabel("Onaylı Rol").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("ticket:open:rank").setLabel("Rank Doğrula").setStyle(ButtonStyle.Secondary)
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("ticket:open:mod").setLabel("Mod Başvuru").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("ticket:open:bilgi").setLabel("Sunucu Bilgisi").setStyle(ButtonStyle.Secondary)
    )
  ];
}

function ticketRows(ticket) {
  const rows = [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("ticket:claim").setLabel("Talebi Devral").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("ticket:close").setLabel("Kapat").setStyle(ButtonStyle.Danger)
    )
  ];
  if (ticket.type === "verified") {
    rows.push(
      new ActionRowBuilder().addComponents(
        checkButton("camera", "Kamera", ticket),
        checkButton("screen", "Ekran", ticket),
        checkButton("rank", "Rank", ticket)
      )
    );
  } else if (ticket.type === "rank") {
    rows.push(
      new ActionRowBuilder().addComponents(checkButton("screen", "Ekran", ticket), checkButton("rank", "Rank", ticket))
    );
  }
  if (ticket.type === "verified" || ticket.type === "rank") {
    rows.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("ticket:approve").setLabel("Onayla").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId("ticket:deny").setLabel("Reddet").setStyle(ButtonStyle.Danger)
      )
    );
  }
  rows.push(
    new ActionRowBuilder().addComponents(
      new UserSelectMenuBuilder()
        .setCustomId("ticket:add-user")
        .setPlaceholder("Kullanıcı ekle")
        .setMinValues(1)
        .setMaxValues(1)
    ),
    new ActionRowBuilder().addComponents(
      new UserSelectMenuBuilder()
        .setCustomId("ticket:remove-user")
        .setPlaceholder("Kullanıcı çıkar")
        .setMinValues(1)
        .setMaxValues(1)
    )
  );
  return rows;
}

const OPEN_BODY = [
  "Destek Talebi — şikayet veya yardım. Üye seçimi isteğe bağlı.",
  "Onaylı Rol — kamera açma, ekran paylaşımı ve rank doğrulama şarttır.",
  "Rank Doğrula — ekran paylaşımı ile rank kontrolü yapılır.",
  "Mod Başvuru — yetkili başvurusu.",
  "Sunucu Bilgisi — özet verir, talep açmaz."
].join("\n");

function ticketPanelPayload() {
  return buildPanel({
    title: "Destek ve Ticket",
    body: OPEN_BODY,
    banner: "ticket",
    rows: openRows()
  });
}

function answerLines(ticket) {
  const lines = [];
  if (ticket.targetId) lines.push(`**İlgili üye**\n<@${ticket.targetId}>`);
  for (const row of ticket.answers || []) {
    if (!row?.name) continue;
    lines.push(`**${row.name}**\n${row.value || "—"}`);
  }
  return lines.join("\n\n");
}

function checkLines(ticket) {
  const mark = (key, label) => `${label}: ${ticket.checks?.[key] ? "tamam" : "bekliyor"}`;
  if (ticket.type === "verified") {
    return [mark("camera", "Kamera"), mark("screen", "Ekran"), mark("rank", "Rank")].join("\n");
  }
  if (ticket.type === "rank") {
    return [mark("screen", "Ekran"), mark("rank", "Rank")].join("\n");
  }
  return "";
}

function ticketPayload(ticket, channel) {
  normalizeTicket(ticket);
  const num = ticketNumber(ticket, channel);
  const claim = ticket.claimedBy ? `<@${ticket.claimedBy}>` : "Bekliyor";
  const decision =
    ticket.decision === "approved" ? "Onaylandı" : ticket.decision === "denied" ? "Reddedildi" : "Bekliyor";
  const parts = [
    `**Tür**\n${TYPE_LABELS[ticket.type] || ticket.type}`,
    `**Açan**\n<@${ticket.ownerId}>`,
    `**Zaman**\n<t:${Math.floor((ticket.createdAt || Date.now()) / 1000)}:f>`,
    `**Devralan**\n${claim}`,
    `**Sonuç**\n${decision}`
  ];
  if (ticket.type === "verified") {
    parts.push("**Şartlar**\nKamera açma, ekran paylaşımı ve rank doğrulama.");
  } else if (ticket.type === "rank") {
    parts.push("**Şart**\nEkran paylaşımı ile rank doğrulama.");
  }
  const checks = checkLines(ticket);
  if (checks) parts.push(`**Kontrol**\n${checks}`);
  const answers = answerLines(ticket);
  if (answers) parts.push(answers);

  const container = new ContainerBuilder().setAccentColor(config.brand.accent);
  withBanner(container, "ticket");
  withThumb(container, `## Destek ve Ticket\nTalep #${num}`);
  container.addSeparatorComponents(sep());
  container.addTextDisplayComponents(text(parts.join("\n\n").slice(0, 4000)));
  for (const row of ticketRows(ticket)) container.addActionRowComponents(row);

  const users = [ticket.ownerId, ticket.claimedBy, ticket.targetId].filter(Boolean);
  return {
    components: [container],
    files: bannerFiles("ticket"),
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { users, roles: [config.roles.staff] }
  };
}

async function sendTicketPanel(channel) {
  return channel.send(ticketPanelPayload());
}

function inputLabel(customId, label, style, max, min = 1) {
  return new LabelBuilder().setLabel(label).setTextInputComponent(
    new TextInputBuilder()
      .setCustomId(customId)
      .setStyle(style)
      .setRequired(true)
      .setMinLength(min)
      .setMaxLength(max)
  );
}

function destekModal() {
  return new ModalBuilder()
    .setCustomId("ticket:modal:destek")
    .setTitle("Destek Talebi")
    .addLabelComponents(
      new LabelBuilder()
        .setLabel("Kimi şikayet ediyorsun?")
        .setDescription("Boş bırakılabilir")
        .setUserSelectMenuComponent(
          new UserSelectMenuBuilder().setCustomId("target").setPlaceholder("Üye").setMinValues(0).setMaxValues(1)
        ),
      inputLabel("body", "Şikayetinizi yazın", TextInputStyle.Paragraph, 1000, 5)
    );
}

function onayliModal() {
  return new ModalBuilder()
    .setCustomId("ticket:modal:onayli")
    .setTitle("Onaylı Rol")
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        "Kamera açma, ekran paylaşımı ve rank doğrulama şarttır. Devam edersen bu şartları kabul etmiş olursun."
      )
    )
    .addLabelComponents(
      inputLabel("riot", "Riot ID", TextInputStyle.Short, 40, 3),
      inputLabel("rank", "Mevcut rank", TextInputStyle.Short, 30, 1),
      inputLabel("hours", "Uygun saat", TextInputStyle.Short, 40, 2),
      inputLabel("accept", "Onay", TextInputStyle.Short, 20, 5)
    );
}

function rankModal() {
  return new ModalBuilder()
    .setCustomId("ticket:modal:rank")
    .setTitle("Rank Doğrulama")
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        "Ekran paylaşımı zorunludur. Rank, paylaşılan ekrandan kontrol edilir."
      )
    )
    .addLabelComponents(
      inputLabel("riot", "Riot ID", TextInputStyle.Short, 40, 3),
      inputLabel("rank", "Rank", TextInputStyle.Short, 30, 1),
      inputLabel("level", "Hesap seviyesi", TextInputStyle.Short, 10, 1),
      inputLabel("proof", "Kanıt linki", TextInputStyle.Short, 200, 4)
    );
}

function modModal() {
  return new ModalBuilder()
    .setCustomId("ticket:modal:mod")
    .setTitle("Mod Başvuru")
    .addLabelComponents(
      inputLabel("age", "Yaş", TextInputStyle.Short, 3, 1),
      inputLabel("hours", "Aktiflik saatleri", TextInputStyle.Short, 40, 2),
      inputLabel("exp", "Deneyim", TextInputStyle.Paragraph, 400, 5),
      inputLabel("why", "Neden sen", TextInputStyle.Paragraph, 400, 5)
    );
}

function closeModal() {
  return new ModalBuilder()
    .setCustomId("ticket:modal:close")
    .setTitle("Talebi kapat")
    .addLabelComponents(inputLabel("reason", "Kapanış sebebi", TextInputStyle.Paragraph, 200, 3));
}

function field(interaction, customId) {
  return clip(interaction.fields.getTextInputValue(customId), 1000);
}

function selectedUser(interaction) {
  try {
    return interaction.fields.getSelectedUsers("target", false)?.first() || null;
  } catch {
    return null;
  }
}

function findOpen(userId) {
  return Object.values(db.tickets).find((ticket) => ticket.ownerId === userId && !ticket.closed);
}

async function createTicket(interaction, typeOrOpts) {
  const opts = typeof typeOrOpts === "string" ? { type: typeOrOpts } : typeOrOpts || {};
  const type = opts.type || "support";
  const open = findOpen(interaction.user.id);
  if (open) {
    return interaction.reply(
      shape({
        embeds: [panelEmbed({ title: "Açık talebin var", description: `<#${open.channelId}>`, color: config.brand.warn })],
        ephemeral: true
      })
    );
  }
  const wait = cooldown(`ticket:${interaction.user.id}`, 15000);
  if (wait) return note(interaction, `${wait} sn bekle.`);

  const category = await ensureCategory(
    interaction.guild,
    type === "staff" ? config.tickets.staffApplyCategoryName : config.tickets.categoryName
  );
  const num = nextNumber();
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
    name: `ticket-${num}`,
    type: ChannelType.GuildText,
    parent: category.id,
    topic: `Talep #${num} · ${TYPE_LABELS[type] || type} · ${interaction.user.id}`.slice(0, 1024),
    permissionOverwrites: overwrites
  });

  const ticket = normalizeTicket({
    channelId: channel.id,
    ownerId: interaction.user.id,
    type,
    number: num,
    claimedBy: null,
    handledBy: null,
    unlimited: false,
    closed: false,
    createdAt: Date.now(),
    subject: clip(opts.subject || "", 120),
    targetId: opts.targetId || null,
    answers: opts.answers || [],
    checks: { camera: false, screen: false, rank: false },
    decision: null,
    assignedRoleId: null
  });
  db.tickets[channel.id] = ticket;
  scheduleSave();

  const message = await channel.send(ticketPayload(ticket, channel));
  ticket.panelMessageId = message.id;
  scheduleSave();

  await adminLog(
    interaction.client,
    "Talep açıldı",
    `<#${channel.id}> · <@${interaction.user.id}> · ${TYPE_LABELS[type] || type}`
  );

  return interaction.reply(shape({ embeds: [success("Talep açıldı", `<#${channel.id}>`)], ephemeral: true }));
}

function htmlEscape(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function saveTranscript(channel) {
  const lines = [];
  let lastId;
  for (let i = 0; i < 20; i++) {
    const batch = await channel.messages.fetch({ limit: 100, ...(lastId ? { before: lastId } : {}) });
    if (!batch.size) break;
    for (const message of batch.values()) {
      const body = message.content || message.embeds.map((embed) => embed.title || embed.description || "").filter(Boolean).join(" ") || (message.components?.length ? "[panel]" : "");
      lines.push(
        `<p><time>${htmlEscape(message.createdAt.toISOString())}</time> <b>${htmlEscape(message.author?.tag || message.author?.username || "üye")}</b><br>${htmlEscape(body)}</p>`
      );
    }
    lastId = batch.last().id;
    if (batch.size < 100) break;
  }
  lines.reverse();
  const dir = path.join(process.cwd(), "data", "transcripts");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${channel.id}-${Date.now()}.html`);
  const html = `<!doctype html><meta charset="utf-8"><title>${htmlEscape(channel.name)}</title><body>${lines.join("\n") || "<p>Boş</p>"}</body>`;
  fs.writeFileSync(file, html, "utf8");
  return file;
}

function durationText(ms) {
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes} dk`;
  const hours = Math.floor(minutes / 60);
  return `${hours} sa ${minutes % 60} dk`;
}

function closeEmbed(ticket, reason, closerId) {
  const handler = ticket.claimedBy || ticket.handledBy || closerId;
  return panelEmbed({
    title: "Talep kapandı",
    fields: [
      { name: "Açan", value: `<@${ticket.ownerId}>`, inline: true },
      { name: "İlgilenen", value: handler ? `<@${handler}>` : "—", inline: true },
      { name: "Süre", value: durationText(Date.now() - (ticket.createdAt || Date.now())), inline: true },
      { name: "Tür", value: TYPE_LABELS[ticket.type] || ticket.type || "—", inline: true },
      { name: "Sebep", value: clip(reason, 200) || "—" }
    ]
  });
}

function ratingRow(channelId) {
  return new ActionRowBuilder().addComponents(
    [1, 2, 3, 4, 5].map((score) =>
      new ButtonBuilder()
        .setCustomId(`ticket:rate:${channelId}:${score}`)
        .setLabel(String(score))
        .setStyle(ButtonStyle.Secondary)
    )
  );
}

async function finishClose(interaction, reason) {
  const ticket = normalizeTicket(db.tickets[interaction.channelId]);
  if (!ticket || ticket.closed) return note(interaction, "Bu talep açık değil.");
  if (!canUseBot(interaction.member) && interaction.user.id !== ticket.ownerId) {
    return note(interaction, "Yetkin yok.");
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  ticket.closed = true;
  ticket.closedAt = Date.now();
  ticket.closedBy = interaction.user.id;
  ticket.closeReason = clip(reason, 200);
  if (!db.ticketArchive || typeof db.ticketArchive !== "object") db.ticketArchive = {};
  db.ticketArchive[interaction.channelId] = { ...ticket };
  delete db.tickets[interaction.channelId];
  scheduleSave();

  let file = null;
  try {
    file = await saveTranscript(interaction.channel);
  } catch (err) {
    console.error("[ticket] transcript", err.message);
  }

  const embed = closeEmbed(ticket, reason, interaction.user.id);
  const attachment = file
    ? new AttachmentBuilder(file, { name: `ticket-${ticketNumber(ticket, interaction.channel)}.html` })
    : null;
  const logChannel = await interaction.client.channels.fetch(config.channels.adminLog).catch(() => null);
  if (logChannel?.isTextBased?.()) {
    await logChannel
      .send({ embeds: [embed], files: attachment ? [attachment] : [] })
      .catch(() => null);
  }
  const opener = await interaction.client.users.fetch(ticket.ownerId).catch(() => null);
  if (opener) {
    await opener
      .send({
        embeds: [embed],
        files: attachment ? [new AttachmentBuilder(file, { name: `ticket-${ticketNumber(ticket, interaction.channel)}.html` })] : [],
        components: [ratingRow(interaction.channelId)]
      })
      .catch(() => null);
  }

  await interaction.editReply({ embeds: [embed] });
  const channel = interaction.channel;
  setTimeout(() => {
    channel?.delete("Talep kapatıldı").catch(() => null);
  }, 5000);
}

async function addUserToTicket(interaction, user) {
  const ticket = db.tickets[interaction.channelId];
  if (!ticket || ticket.closed) {
    return interaction.reply(shape({ embeds: [danger("Geçersiz", "Bu kanal açık bir talep değil.")], ephemeral: true }));
  }
  if (!canUseBot(interaction.member) && interaction.user.id !== ticket.ownerId) {
    return note(interaction, "Yetkin yok.");
  }
  if (!user || user.bot) return note(interaction, "Bu üye eklenemez.");
  await interaction.channel.permissionOverwrites.edit(user.id, {
    ViewChannel: true,
    SendMessages: true,
    ReadMessageHistory: true,
    AttachFiles: true
  });
  await adminLog(interaction.client, "Talebe üye eklendi", `<#${interaction.channelId}> · ${user}`);
  return interaction.reply({
    embeds: [success("Üye eklendi", `${user}`)],
    allowedMentions: { users: [user.id] }
  });
}

async function removeUser(interaction, user) {
  const ticket = db.tickets[interaction.channelId];
  if (!ticket || ticket.closed) return note(interaction, "Bu talep açık değil.");
  if (!canUseBot(interaction.member)) return note(interaction, "Yetkin yok.");
  if (!user || user.id === ticket.ownerId || user.id === interaction.client.user.id) {
    return note(interaction, "Bu üye çıkarılamaz.");
  }
  await interaction.channel.permissionOverwrites.delete(user.id).catch(() => null);
  await adminLog(interaction.client, "Talepten üye çıkarıldı", `<#${interaction.channelId}> · ${user}`);
  return interaction.reply(shape({ content: `${user} çıkarıldı.`, ephemeral: true }));
}

async function refreshPanel(channel, ticket) {
  if (!ticket?.panelMessageId) return;
  const message = await channel.messages.fetch(ticket.panelMessageId).catch(() => null);
  if (!message) return;
  await message.edit(ticketPayload(ticket, channel)).catch(() => null);
}

async function serverInfo(interaction) {
  const guild = interaction.guild;
  const body = [
    `**${guild.name}**`,
    `Üye: ${guild.memberCount}`,
    `Kanal: ${guild.channels.cache.size}`,
    `Takviye: ${guild.premiumSubscriptionCount || 0}`,
    `Kuruluş: <t:${Math.floor(guild.createdTimestamp / 1000)}:D>`,
    "Ayrıntı için Destek Talebi aç."
  ].join("\n");
  return interaction.reply(ephemeral(buildPanel({ title: "Sunucu Bilgisi", body, banner: "help", ephemeral: true })));
}

async function assignRole(interaction, role) {
  const ticket = normalizeTicket(db.tickets[interaction.channelId]);
  if (!ticket || ticket.closed) return note(interaction, "Bu talep açık değil.");
  if (!canUseBot(interaction.member)) return note(interaction, "Yetkin yok.");
  if (!role || role.managed || roleIsDangerous(role) || !canAssignRole(interaction.member, role)) {
    return note(interaction, "Bu rol verilemez.");
  }
  const member = await interaction.guild.members.fetch(ticket.ownerId).catch(() => null);
  if (!member) return note(interaction, "Üye sunucuda yok.");
  await member.roles.add(role, "Talep onayi");
  ticket.decision = "approved";
  ticket.assignedRoleId = role.id;
  ticket.handledBy = interaction.user.id;
  if (!ticket.claimedBy) ticket.claimedBy = interaction.user.id;
  scheduleSave();
  await refreshPanel(interaction.channel, ticket);
  await adminLog(interaction.client, "Talep onaylandı", `<#${interaction.channelId}> · <@&${role.id}>`);
  return interaction.reply(shape({ content: `Rol verildi: <@&${role.id}>`, ephemeral: true }));
}

async function handleTicketInteraction(interaction) {
  const id = String(interaction.customId || "");
  if (!id.startsWith("ticket:")) return false;

  if (id.startsWith("ticket:rate:")) {
    const [, , channelId, score] = id.split(":");
    const archive = db.ticketArchive?.[channelId];
    if (archive && String(archive.ownerId) !== interaction.user.id) {
      return note(interaction, "Bu puanlama sana ait değil.");
    }
    if (archive) {
      archive.rating = Number(score);
      scheduleSave();
    }
    await adminLog(interaction.client, "Talep puanı", `<@${interaction.user.id}> · ${score}`);
    return interaction.update({ content: `Puan: ${score}`, embeds: [], components: [] });
  }

  if (id === "ticket:open:bilgi") return serverInfo(interaction);
  if (id === "ticket:open:destek" || (interaction.isStringSelectMenu() && id === "ticket:open")) {
    return interaction.showModal(destekModal());
  }
  if (id === "ticket:open:onayli") return interaction.showModal(onayliModal());
  if (id === "ticket:open:rank") return interaction.showModal(rankModal());
  if (id === "ticket:open:mod" || id === "ticket:open:staff") return interaction.showModal(modModal());

  if (interaction.isModalSubmit?.()) {
    if (id === "ticket:modal:destek") {
      const target = selectedUser(interaction);
      if (target?.bot) return note(interaction, "Bot seçilemez.");
      if (target) {
        const member = await interaction.guild.members.fetch(target.id).catch(() => null);
        if (!member) return note(interaction, "Bu üye sunucuda yok.");
      }
      const body = field(interaction, "body");
      if (!body) return note(interaction, "Metin boş olamaz.");
      return createTicket(interaction, {
        type: "support",
        subject: body.slice(0, 80),
        targetId: target?.id || null,
        answers: [{ name: "Şikayet", value: body }]
      });
    }
    if (id === "ticket:modal:onayli") {
      const accept = field(interaction, "accept").toLocaleLowerCase("tr");
      if (accept !== "kabul" && accept !== "kabul ediyorum") {
        return note(interaction, "Onay için kabul yaz.");
      }
      return createTicket(interaction, {
        type: "verified",
        subject: "Onaylı rol",
        answers: [
          { name: "Riot ID", value: field(interaction, "riot") },
          { name: "Rank", value: field(interaction, "rank") },
          { name: "Uygun saat", value: field(interaction, "hours") },
          { name: "Onay", value: "Kabul edildi" }
        ]
      });
    }
    if (id === "ticket:modal:rank") {
      return createTicket(interaction, {
        type: "rank",
        subject: "Rank doğrulama",
        answers: [
          { name: "Riot ID", value: field(interaction, "riot") },
          { name: "Rank", value: field(interaction, "rank") },
          { name: "Hesap seviyesi", value: field(interaction, "level") },
          { name: "Kanıt", value: field(interaction, "proof") }
        ]
      });
    }
    if (id === "ticket:modal:mod") {
      return createTicket(interaction, {
        type: "staff",
        subject: "Mod başvurusu",
        answers: [
          { name: "Yaş", value: field(interaction, "age") },
          { name: "Aktiflik", value: field(interaction, "hours") },
          { name: "Deneyim", value: field(interaction, "exp") },
          { name: "Neden", value: field(interaction, "why") }
        ]
      });
    }
    if (id === "ticket:modal:close") return finishClose(interaction, field(interaction, "reason"));
    if (id === "ticket:add-modal") {
      const raw = interaction.fields.getTextInputValue("user_id").trim();
      const user = await interaction.client.users.fetch(raw).catch(() => null);
      if (!user) return note(interaction, "Kullanıcı bulunamadı.");
      return addUserToTicket(interaction, user);
    }
  }

  if (interaction.isUserSelectMenu?.()) {
    const user = interaction.users?.first() || (await interaction.client.users.fetch(interaction.values[0]).catch(() => null));
    if (id === "ticket:add-user") return addUserToTicket(interaction, user);
    if (id === "ticket:remove-user") return removeUser(interaction, user);
  }

  if (interaction.isRoleSelectMenu?.() && id === "ticket:approve-role") {
    const role = interaction.roles?.first() || interaction.guild.roles.cache.get(interaction.values[0]);
    return assignRole(interaction, role);
  }

  const ticket = normalizeTicket(db.tickets[interaction.channelId]);
  if (!ticket || ticket.closed) return note(interaction, "Bu talep açık değil.");

  if (id === "ticket:claim") {
    if (!canUseBot(interaction.member)) return note(interaction, "Yetkin yok.");
    ticket.claimedBy = interaction.user.id;
    ticket.handledBy = interaction.user.id;
    scheduleSave();
    await interaction.update(ticketPayload(ticket, interaction.channel));
    await adminLog(interaction.client, "Talep devralındı", `<#${interaction.channelId}> · ${interaction.user}`);
    return true;
  }

  if (id.startsWith("ticket:check:")) {
    if (!canUseBot(interaction.member)) return note(interaction, "Yetkin yok.");
    const key = id.split(":")[2];
    if (!["camera", "screen", "rank"].includes(key)) return false;
    ticket.checks[key] = !ticket.checks[key];
    if (!ticket.claimedBy) ticket.claimedBy = interaction.user.id;
    scheduleSave();
    await interaction.update(ticketPayload(ticket, interaction.channel));
    await adminLog(interaction.client, "Talep kontrolü", `<#${interaction.channelId}> · ${key} · ${ticket.checks[key] ? "tamam" : "bekliyor"}`);
    return true;
  }

  if (id === "ticket:approve") {
    if (!canUseBot(interaction.member)) return note(interaction, "Yetkin yok.");
    if (ticket.type === "verified" && config.tickets.verifiedRoleId) {
      const role = interaction.guild.roles.cache.get(config.tickets.verifiedRoleId) || (await interaction.guild.roles.fetch(config.tickets.verifiedRoleId).catch(() => null));
      if (role) return assignRole(interaction, role);
    }
    return interaction.reply({
      flags: MessageFlags.Ephemeral,
      components: [
        new ActionRowBuilder().addComponents(
          new RoleSelectMenuBuilder()
            .setCustomId("ticket:approve-role")
            .setPlaceholder("Verilecek rol")
            .setMinValues(1)
            .setMaxValues(1)
        )
      ]
    });
  }

  if (id === "ticket:deny") {
    if (!canUseBot(interaction.member)) return note(interaction, "Yetkin yok.");
    ticket.decision = "denied";
    ticket.handledBy = interaction.user.id;
    scheduleSave();
    return interaction.showModal(closeModal());
  }

  if (id === "ticket:unlimited") {
    if (!canUseBot(interaction.member)) return note(interaction, "Yetkin yok.");
    ticket.unlimited = true;
    scheduleSave();
    await interaction.channel.setRateLimitPerUser(0).catch(() => null);
    return interaction.reply({ embeds: [success("Yavaş mod kapandı", "Bekleme süresi kalktı.")] });
  }

  if (id === "ticket:add") {
    const modal = new ModalBuilder().setCustomId("ticket:add-modal").setTitle("Üye ekle").addLabelComponents(
      inputLabel("user_id", "Kullanıcı ID", TextInputStyle.Short, 20, 17)
    );
    return interaction.showModal(modal);
  }

  if (id === "ticket:transcript") {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const file = await saveTranscript(interaction.channel);
    return interaction.editReply({
      content: "Kayıt alındı.",
      files: [new AttachmentBuilder(file, { name: path.basename(file) })]
    });
  }

  if (id === "ticket:close") {
    if (!canUseBot(interaction.member) && interaction.user.id !== ticket.ownerId) {
      return note(interaction, "Yetkin yok.");
    }
    return interaction.reply({
      flags: MessageFlags.Ephemeral,
      content: "Talep kapatılsın mı?",
      components: [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("ticket:close-yes").setLabel("Onayla").setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId("ticket:close-no").setLabel("İptal").setStyle(ButtonStyle.Secondary)
        )
      ]
    });
  }

  if (id === "ticket:close-no") {
    return interaction.update({ content: "Vazgeçildi.", components: [] });
  }

  if (id === "ticket:close-yes") return interaction.showModal(closeModal());

  return false;
}

module.exports = {
  sendTicketPanel,
  handleTicketInteraction,
  addUserToTicket,
  createTicket,
  saveTranscript,
  TYPE_LABELS,
  destekModal,
  onayliModal,
  rankModal,
  modModal,
  ticketPayload
};
