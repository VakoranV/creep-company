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
  StringSelectMenuBuilder,
  AttachmentBuilder,
  MessageFlags
} = require("discord.js");
const fs = require("node:fs");
const config = require("../config");
const { db, scheduleSave } = require("../db");
const { panelEmbed, success, danger, asset } = require("../utils/embeds");
const { buildPanel, text, sep, withBanner, withThumb, bannerFiles, guildIcon, ContainerBuilder } = require("../utils/panels");
const { buttonEmoji, emojiText } = require("../utils/emoji");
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

const RANK_TIERS = [
  ["demir", "iron"],
  ["bronz", "bronze"],
  ["gumus", "silver"],
  ["altin", "gold"],
  ["platin", "platinum"],
  ["elmas", "diamond"],
  ["yucelik", "ascendant"],
  ["immortal", "olumsuz"],
  ["radiant", "radyant"]
];

function fold(value) {
  return String(value || "")
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i");
}

function tierIndex(name) {
  const folded = fold(name);
  return RANK_TIERS.findIndex((names) =>
    names.some((part) => folded === part || folded.startsWith(`${part} `) || folded.startsWith(`${part}-`))
  );
}

function rankRoles(guild) {
  const cache = guild?.roles?.cache;
  if (!cache) return [];
  const configured = (config.tickets.rankRoleIds || []).map((id) => cache.get(id)).filter(Boolean);
  const source = configured.length ? configured : [...cache.values()];
  return source
    .map((role) => ({ role, tier: tierIndex(role.name) }))
    .filter((row) => row.tier >= 0 && !row.role.managed && row.role.id !== guild.id)
    .sort((a, b) => a.tier - b.tier || fold(a.role.name).localeCompare(fold(b.role.name), "tr"))
    .map((row) => row.role)
    .slice(0, 25);
}

function matchRankRole(guild, raw) {
  const folded = fold(raw);
  if (!folded) return null;
  const roles = rankRoles(guild);
  return (
    roles.find((role) => fold(role.name) === folded) ||
    roles.find((role) => fold(role.name).startsWith(folded)) ||
    null
  );
}

async function findMember(guild, raw) {
  const text = String(raw || "").trim();
  if (!text || !guild) return null;
  const snowflake = text.match(/\d{17,20}/);
  if (snowflake) {
    const member = guild.members.cache.get(snowflake[0]) || (await guild.members.fetch(snowflake[0]).catch(() => null));
    return member && !member.user?.bot ? member : null;
  }
  const query = text.replace(/^@/, "").slice(0, 32);
  if (query.length < 2 || typeof guild.members.search !== "function") return null;
  const found = await guild.members.search({ query, limit: 5 }).catch(() => null);
  if (!found?.size) return null;
  const wanted = fold(query);
  return (
    found.find((member) =>
      [member.user?.username, member.user?.globalName, member.displayName, member.nickname].some(
        (name) => name && fold(name) === wanted
      )
    ) || null
  );
}

function ephemeral(payload) {
  return { ...payload, flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral };
}

function note(interaction, content) {
  return respond(interaction, { content, ephemeral: true });
}

function v2Edit(payload) {
  const edit = { ...payload };
  delete edit.ephemeral;
  delete edit.content;
  delete edit.embeds;
  edit.flags = MessageFlags.IsComponentsV2;
  return edit;
}

async function respond(interaction, payload) {
  const opts = payload.ephemeral ? shape(payload) : payload;
  if (interaction.deferred && !interaction.replied) {
    const v2 = Boolean(opts.flags & MessageFlags.IsComponentsV2) || opts.components?.some?.((row) => row?.type === 17);
    if (v2) return interaction.editReply(v2Edit(opts));
    const edit = { ...opts };
    delete edit.flags;
    delete edit.ephemeral;
    return interaction.editReply(edit);
  }
  if (interaction.replied) return interaction.followUp(opts);
  return interaction.reply(opts);
}

async function fail(interaction, err, where) {
  const detail = err?.rawError ? JSON.stringify(err.rawError).slice(0, 400) : err?.message || String(err);
  console.error("[ticket]", where, detail);
  await adminLog(interaction.client, "Talep hatası", `${where} · ${String(err?.message || err).slice(0, 180)}`).catch(() => null);
  await note(interaction, `${emojiText("error")} İşlem tamamlanamadı. Tekrar dene.`).catch(() => null);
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

function mentionIds(...ids) {
  const seen = new Set();
  const out = [];
  for (const id of ids) {
    if (!id) continue;
    const value = String(id);
    if (seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

function archiveTicket(ticket, reason, closerId) {
  ticket.closed = true;
  ticket.closedAt = Date.now();
  ticket.closedBy = closerId || null;
  ticket.closeReason = reason;
  if (!db.ticketArchive || typeof db.ticketArchive !== "object") db.ticketArchive = {};
  db.ticketArchive[ticket.channelId] = { ...ticket };
  delete db.tickets[ticket.channelId];
  scheduleSave();
}

async function findTicketChannel(guild, ticket) {
  if (!ticket?.channelId || !guild?.channels) return null;
  const cached = guild.channels.cache?.get?.(ticket.channelId) || null;
  if (cached) return cached;
  if (typeof guild.channels.fetch !== "function") return null;
  return guild.channels.fetch(ticket.channelId).catch(() => null);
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

function checkButton(key, label, emojiKey, ticket) {
  const on = Boolean(ticket.checks?.[key]);
  return new ButtonBuilder()
    .setCustomId(`ticket:check:${key}`)
    .setLabel(on ? `${label} tamam` : label)
    .setEmoji(buttonEmoji(emojiKey))
    .setStyle(on ? ButtonStyle.Success : ButtonStyle.Secondary);
}

function btn(id, label, emojiKey, style) {
  return new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(buttonEmoji(emojiKey)).setStyle(style);
}

function openRows() {
  return [
    new ActionRowBuilder().addComponents(
      btn("ticket:open:destek", "Destek Talebi", "ticket", ButtonStyle.Primary),
      btn("ticket:open:rank", "Rank Doğrula", "rank", ButtonStyle.Secondary),
      btn("ticket:open:onayli", "Onaylı Rol", "verified", ButtonStyle.Secondary)
    ),
    new ActionRowBuilder().addComponents(
      btn("ticket:open:mod", "Mod Başvuru", "badge", ButtonStyle.Secondary),
      btn("ticket:open:bilgi", "Sunucu Bilgisi", "info", ButtonStyle.Secondary)
    )
  ];
}

function ticketRows(ticket) {
  const rows = [
    new ActionRowBuilder().addComponents(
      btn("ticket:claim", "Talebi Devral", "claim", ButtonStyle.Primary),
      btn("ticket:close", "Kapat", "lock", ButtonStyle.Danger)
    )
  ];
  if (ticket.type === "verified") {
    rows.push(
      new ActionRowBuilder().addComponents(
        checkButton("camera", "Kamera", "camera", ticket),
        checkButton("screen", "Ekran", "screen", ticket),
        checkButton("rank", "Rank", "rank", ticket)
      )
    );
  } else if (ticket.type === "rank") {
    rows.push(
      new ActionRowBuilder().addComponents(
        checkButton("screen", "Ekran", "screen", ticket),
        checkButton("rank", "Rank", "rank", ticket)
      )
    );
  }
  if (ticket.type === "verified" || ticket.type === "rank") {
    rows.push(
      new ActionRowBuilder().addComponents(
        btn("ticket:approve", "Onayla", "success", ButtonStyle.Success),
        btn("ticket:deny", "Reddet", "error", ButtonStyle.Danger)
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

function ticketPanelPayload(guild) {
  return buildPanel({
    kicker: guild?.name || "CREEP E-SPOR",
    title: "Destek",
    icon: guildIcon(guild),
    sections: [
      {
        title: "Seçenekler",
        body: [
          `${emojiText("ticket")} **Destek Talebi** — Şikayet ya da yardım. Üye seçmek zorunlu değil.`,
          `${emojiText("rank")} **Rank Doğrula** — Ekran paylaşımı ile rank kontrolü.`,
          `${emojiText("verified")} **Onaylı Rol** — Ad soyad ve rank rolü. Kontrol talep kanalında yapılır.`,
          `${emojiText("badge")} **Mod Başvuru** — Yetkili başvurusu. Kanalı yalnız yetkililer görür.`,
          `${emojiText("info")} **Sunucu Bilgisi** — Kısa özet. Talep açmaz.`
        ].join("\n")
      },
      {
        title: `${emojiText("shield")} Kurallar`,
        body: "Aynı anda tek açık talep.\nDönüş sırayla yapılır.\nBoş ya da spam talep kapatılır."
      }
    ],
    footer: "Creep E-Spor",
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
  const mark = (key, label, icon) =>
    `${emojiText(icon)} ${label}: ${ticket.checks?.[key] ? "tamam" : "bekliyor"}`;
  if (ticket.type === "verified") {
    return [mark("camera", "Kamera", "camera"), mark("screen", "Ekran", "screen"), mark("rank", "Rank", "rank")].join("\n");
  }
  if (ticket.type === "rank") {
    return [mark("screen", "Ekran", "screen"), mark("rank", "Rank", "rank")].join("\n");
  }
  return "";
}

function ticketPayload(ticket, channel) {
  normalizeTicket(ticket);
  const num = ticketNumber(ticket, channel);
  const claim = ticket.claimedBy ? `<@${ticket.claimedBy}>` : "Bekliyor";
  const decision =
    ticket.decision === "approved" ? "Onaylandı" : ticket.decision === "denied" ? "Reddedildi" : "Bekliyor";
  const icon = guildIcon(channel?.guild);
  const resultKey = ticket.decision === "approved" ? "success" : ticket.decision === "denied" ? "error" : "warn";
  const groups = [
    {
      title: "Talep",
      body: [
        `${emojiText("ticket")} **Tür** — ${TYPE_LABELS[ticket.type] || ticket.type}`,
        `${emojiText("info")} **Açan** — <@${ticket.ownerId}>`,
        `**Zaman** — <t:${Math.floor((ticket.createdAt || Date.now()) / 1000)}:f>`,
        `${emojiText("claim")} **Devralan** — ${claim}`,
        `${emojiText(resultKey)} **Sonuç** — ${decision}`
      ].join("\n")
    }
  ];
  if (ticket.type === "verified") {
    groups.push({ title: `${emojiText("shield")} Şartlar`, body: "Kamera açma, ekran paylaşımı ve rank doğrulama." });
  } else if (ticket.type === "rank") {
    groups.push({ title: `${emojiText("rank")} Şart`, body: "Ekran paylaşımı ile rank doğrulama." });
  }
  const checks = checkLines(ticket);
  if (checks) groups.push({ title: "Kontrol", body: checks });
  const answers = answerLines(ticket);
  if (answers) groups.unshift({ title: "Yanıtlar", body: answers });
  groups.push({
    title: "Üyeler",
    body: `${emojiText("add")} Eklemek için alttaki menüyü kullan.\n${emojiText("remove")} Çıkarmak için ikinci menüyü kullan.`
  });

  const container = new ContainerBuilder().setAccentColor(config.brand.accent);
  withBanner(container, "ticket");
  withThumb(container, `-# ${channel?.guild?.name || "CREEP E-SPOR"}\n## Destek\nTalep #${num}`, icon);
  for (const group of groups) {
    container.addSeparatorComponents(sep(true));
    container.addTextDisplayComponents(text(`### ${group.title}`));
    container.addTextDisplayComponents(text(group.body.slice(0, 4000)));
  }
  container.addSeparatorComponents(sep());
  container.addTextDisplayComponents(text("-# Creep E-Spor"));
  for (const row of ticketRows(ticket)) container.addActionRowComponents(row);

  const users = mentionIds(ticket.ownerId, ticket.claimedBy, ticket.targetId);
  return {
    components: [container],
    files: bannerFiles("ticket", { mark: !icon }),
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [], users, roles: mentionIds(config.roles.staff) }
  };
}

async function sendTicketPanel(channel) {
  return channel.send(ticketPanelPayload(channel.guild));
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

function optionalUserLabel() {
  return new LabelBuilder().setLabel("Kimi şikayet ediyorsun?").setDescription("Boş bırakılabilir").setUserSelectMenuComponent(
    new UserSelectMenuBuilder()
      .setCustomId("target")
      .setPlaceholder("Üye seç (isteğe bağlı)")
      .setMinValues(0)
      .setMaxValues(1)
      .setRequired(false)
  );
}

function destekModal() {
  return new ModalBuilder()
    .setCustomId("ticket:modal:destek")
    .setTitle("Destek Talebi")
    .addLabelComponents(
      optionalUserLabel(),
      inputLabel("body", "Şikayetinizi yazın", TextInputStyle.Paragraph, 1000, 5)
    );
}

function destekModalText() {
  return new ModalBuilder()
    .setCustomId("ticket:modal:destek")
    .setTitle("Destek Talebi")
    .addLabelComponents(
      new LabelBuilder().setLabel("Kimi şikayet ediyorsun?").setDescription("Kullanıcı adı veya ID, boş bırakılabilir").setTextInputComponent(
        new TextInputBuilder().setCustomId("who").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(64)
      ),
      inputLabel("body", "Şikayetinizi yazın", TextInputStyle.Paragraph, 1000, 5)
    );
}

function onayliModal(roles) {
  const modal = new ModalBuilder().setCustomId("ticket:modal:onayli").setTitle("Onaylı Rol");
  const labels = [inputLabel("name", "Ad Soyad", TextInputStyle.Short, 60, 3)];
  if (roles?.length) {
    labels.push(
      new LabelBuilder().setLabel("Rank").setStringSelectMenuComponent(
        new StringSelectMenuBuilder()
          .setCustomId("rank")
          .setPlaceholder("Rank rolü")
          .setMinValues(1)
          .setMaxValues(1)
          .setRequired(true)
          .addOptions(roles.slice(0, 25).map((role) => ({ label: role.name.slice(0, 100), value: role.id })))
      )
    );
  } else {
    labels.push(inputLabel("rankText", "Rank", TextInputStyle.Short, 40, 2));
  }
  return modal.addLabelComponents(...labels);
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

function findOpen(userId) {
  return Object.values(db.tickets).find((ticket) => ticket.ownerId === userId && !ticket.closed);
}

async function createTicket(interaction, typeOrOpts) {
  const opts = typeof typeOrOpts === "string" ? { type: typeOrOpts } : typeOrOpts || {};
  const type = opts.type || "support";
  const open = findOpen(interaction.user.id);
  if (open) {
    const existing = await findTicketChannel(interaction.guild, open);
    if (!existing) {
      archiveTicket(open, "Kanal bulunamadı", interaction.client.user?.id);
    } else {
      if (!open.panelMessageId) {
        const repaired = await existing.send(ticketPayload(open, existing)).catch(() => null);
        if (repaired) {
          open.panelMessageId = repaired.id;
          scheduleSave();
        }
      }
      return respond(interaction, {
        embeds: [panelEmbed({ title: "Açık talebin var", description: `${emojiText("warn")} <#${open.channelId}>`, color: config.brand.warn })],
        ephemeral: true
      });
    }
  }
  const wait = cooldown(`ticket:${interaction.user.id}`, 15000);
  if (wait) return note(interaction, `${emojiText("warn")} ${wait} sn bekle.`);
  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  }

  await interaction.guild.roles.fetch().catch(() => null);
  if (!interaction.guild.roles.cache.has(config.roles.staff)) {
    return note(interaction, `${emojiText("error")} Yetkili rolü bulunamadı. Talep açılmadı.`);
  }
  const category = await ensureCategory(
    interaction.guild,
    type === "staff" ? config.tickets.staffApplyCategoryName : config.tickets.categoryName
  );
  const num = nextNumber();
  const allowStaff = [
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.ReadMessageHistory
  ];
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
      allow: [...allowStaff, PermissionFlagsBits.AttachFiles]
    },
    ...config.roles.exempt
      .filter((id) => interaction.guild.roles.cache.has(id))
      .map((id) => ({ id, allow: allowStaff })),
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
    rankRoleId: opts.rankRoleId || null,
    checks: { camera: false, screen: false, rank: false },
    decision: null,
    assignedRoleId: null
  });
  db.tickets[channel.id] = ticket;
  scheduleSave();

  let message;
  try {
    message = await channel.send(ticketPayload(ticket, channel));
  } catch (err) {
    delete db.tickets[channel.id];
    scheduleSave();
    await channel.delete("Talep iletisi yazılamadı").catch(() => null);
    throw err;
  }
  ticket.panelMessageId = message.id;
  scheduleSave();

  await adminLog(
    interaction.client,
    "Talep açıldı",
    `<#${channel.id}> · <@${interaction.user.id}> · ${TYPE_LABELS[type] || type}`
  );

  return respond(interaction, { embeds: [success("Talep açıldı", `${emojiText("success")} <#${channel.id}>`)], ephemeral: true });
}

function readable(value) {
  return String(value || "")
    .replace(/<a?:(\w+):\d+>/g, "$1")
    .replace(/\r/g, "")
    .trim();
}

function componentText(components, out = []) {
  for (const component of components || []) {
    const data = typeof component?.toJSON === "function" ? component.toJSON() : component;
    if (!data || typeof data !== "object") continue;
    if (typeof data.content === "string" && data.content.trim()) out.push(data.content);
    if (Array.isArray(data.components)) componentText(data.components, out);
  }
  return out;
}

function messageBody(message) {
  const parts = [];
  if (message.content) parts.push(message.content);
  for (const embed of Array.from(message.embeds || [])) {
    if (embed.title) parts.push(embed.title);
    if (embed.description) parts.push(embed.description);
    for (const field of embed.fields || []) {
      if (field?.name) parts.push(`${field.name}: ${field.value || "—"}`);
    }
  }
  const texts = componentText(message.components);
  if (texts.length) parts.push(texts.join("\n"));
  const files = message.attachments?.size ? Array.from(message.attachments.values()) : [];
  for (const file of files) parts.push(`dosya: ${file.name || "ek"}`);
  const body = readable(parts.filter(Boolean).join("\n"));
  return body || "[boş ileti]";
}

function istanbulStamp(date) {
  const value = date instanceof Date ? date : new Date(date || Date.now());
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(value);
}

async function saveTranscript(channel, ticket) {
  const lines = [];
  let lastId;
  for (let i = 0; i < 20; i++) {
    const batch = await channel.messages.fetch({ limit: 100, ...(lastId ? { before: lastId } : {}) });
    if (!batch.size) break;
    for (const message of batch.values()) {
      const who = message.author?.tag || message.author?.username || "üye";
      lines.push(`${istanbulStamp(message.createdAt)} · ${who}\n${messageBody(message)}`);
    }
    lastId = batch.last().id;
    if (batch.size < 100) break;
  }
  lines.reverse();
  const header = [
    "CREEP E-SPOR",
    `Talep #${ticketNumber(ticket || {}, channel)}`,
    `Tür: ${TYPE_LABELS[ticket?.type] || ticket?.type || "—"}`,
    `Açan: ${ticket?.ownerId || "—"}`,
    `Kapatan: ${ticket?.closedBy || "—"}`,
    `Süre: ${ticketDuration(ticket || {})}`,
    ""
  ];
  return `${header.join("\n")}\n${lines.join("\n\n") || "İleti yok."}\n`;
}

function durationText(ms) {
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes} dk`;
  const hours = Math.floor(minutes / 60);
  return `${hours} sa ${minutes % 60} dk`;
}

function ticketDuration(ticket) {
  const start = ticket?.createdAt || Date.now();
  const end = ticket?.closedAt || Date.now();
  return durationText(Math.max(0, end - start));
}

function receiptEmbed(ticket, rating) {
  const closer = ticket?.closedBy || ticket?.claimedBy || ticket?.handledBy || null;
  const score = Number.isInteger(rating) ? rating : Number.isInteger(ticket?.rating) ? ticket.rating : null;
  const reason = clip(ticket?.closeReason || "", 200);
  const fields = [
    { name: "Tür", value: TYPE_LABELS[ticket?.type] || ticket?.type || "—", inline: true },
    { name: "Açan", value: ticket?.ownerId ? `<@${ticket.ownerId}>` : "—", inline: true },
    { name: "Kapatan", value: closer ? `<@${closer}>` : "—", inline: true },
    { name: "Süre", value: ticketDuration(ticket), inline: true },
    { name: "Puan", value: score ? `${score} / 5` : "—", inline: true }
  ];
  if (reason) fields.push({ name: "Sebep", value: reason });
  return panelEmbed({
    title: "Talep kapandı",
    description: score ? "Puanın kaydedildi." : "Talep kapatıldı.",
    fields
  });
}

function closeEmbed(ticket, reason, closerId) {
  return receiptEmbed({
    ...ticket,
    closeReason: reason || ticket?.closeReason,
    closedBy: ticket?.closedBy || closerId
  });
}

function ratingRow(channelId) {
  return new ActionRowBuilder().addComponents(
    [1, 2, 3, 4, 5].map((score) =>
      new ButtonBuilder()
        .setCustomId(`ticket:rate:${channelId}:${score}`)
        .setLabel(String(score))
        .setEmoji(buttonEmoji("star"))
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

  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  }
  ticket.closed = true;
  ticket.closedAt = Date.now();
  ticket.closedBy = interaction.user.id;
  ticket.closeReason = clip(reason, 200);
  if (!db.ticketArchive || typeof db.ticketArchive !== "object") db.ticketArchive = {};
  db.ticketArchive[interaction.channelId] = { ...ticket };
  delete db.tickets[interaction.channelId];
  scheduleSave();

  let transcript = "";
  try {
    transcript = await saveTranscript(interaction.channel, ticket);
  } catch (err) {
    console.error("[ticket] transcript", err.message);
  }

  const mentions = { parse: [], users: mentionIds(ticket.ownerId, ticket.closedBy) };
  const logChannel = await interaction.client.channels.fetch(config.channels.adminLog).catch(() => null);
  if (logChannel?.isTextBased?.()) {
    const payload = { embeds: [receiptEmbed(ticket)], allowedMentions: mentions };
    if (transcript) {
      payload.files = [
        new AttachmentBuilder(Buffer.from(transcript, "utf8"), {
          name: `ticket-${ticketNumber(ticket, interaction.channel)}.txt`
        })
      ];
    }
    await logChannel.send(payload).catch(() => null);
  }
  const opener = await interaction.client.users.fetch(ticket.ownerId).catch(() => null);
  if (opener) {
    await opener
      .send({
        embeds: [receiptEmbed(ticket)],
        components: [ratingRow(interaction.channelId)],
        allowedMentions: mentions
      })
      .catch(() => null);
  }

  await interaction.editReply({ embeds: [receiptEmbed(ticket)] });
  const channel = interaction.channel;
  const timer = setTimeout(() => {
    channel?.delete("Talep kapatıldı").catch(() => null);
  }, 5000);
  timer.unref?.();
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
  if (!interaction.deferred && !interaction.replied) await interaction.deferReply();
  await interaction.channel.permissionOverwrites.edit(user.id, {
    ViewChannel: true,
    SendMessages: true,
    ReadMessageHistory: true,
    AttachFiles: true
  });
  await adminLog(interaction.client, "Talebe üye eklendi", `<#${interaction.channelId}> · ${user}`);
  return interaction.editReply({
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
  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  }
  await interaction.channel.permissionOverwrites.delete(user.id).catch(() => null);
  await adminLog(interaction.client, "Talepten üye çıkarıldı", `<#${interaction.channelId}> · ${user}`);
  return note(interaction, `${user} çıkarıldı.`);
}

async function refreshPanel(channel, ticket) {
  if (!ticket?.panelMessageId) return;
  const message = await channel.messages.fetch(ticket.panelMessageId).catch(() => null);
  if (!message) return;
  await message.edit(ticketPayload(ticket, channel)).catch(() => null);
}

function serverInfoPayload(guild) {
  let icon = null;
  try {
    icon = guild?.iconURL?.({ extension: "png", size: 128 }) || null;
  } catch {
    icon = null;
  }
  const members = guild?.memberCount || guild?.approximateMemberCount || "—";
  const channels = guild?.channels?.cache?.size ?? "—";
  const created = guild?.createdTimestamp ? `<t:${Math.floor(guild.createdTimestamp / 1000)}:D>` : "—";
  const body = [
    `**${guild?.name || "Sunucu"}**`,
    `Üye: ${members}`,
    `Kanal: ${channels}`,
    `Takviye: ${guild?.premiumSubscriptionCount || 0}`,
    `Kuruluş: ${created}`,
    `${emojiText("ticket")} Ayrıntı için Destek Talebi aç.`
  ].join("\n");
  const banner = fs.existsSync(asset("help")) ? "help" : null;
  if (!icon && !fs.existsSync(asset("mark"))) icon = null;
  const payload = buildPanel({
    kicker: guild?.name || "CREEP E-SPOR",
    title: "Sunucu",
    icon,
    sections: [{ title: `${emojiText("info")} Özet`, body }],
    footer: "Creep E-Spor",
    banner
  });
  return v2Edit(payload);
}

async function serverInfo(interaction) {
  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2 });
  }
  return interaction.editReply(serverInfoPayload(interaction.guild));
}

async function approveVerified(interaction, ticket) {
  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  }
  const member = await interaction.guild.members.fetch(ticket.ownerId).catch(() => null);
  if (!member) return note(interaction, "Üye sunucuda yok.");

  const add = [];
  const skipped = [];
  const consider = (role) => {
    if (!role || add.some((row) => row.id === role.id)) return;
    if (!role.managed && canAssignRole(interaction.member, role)) add.push(role);
    else skipped.push(`<@&${role.id}>`);
  };
  consider(ticket.rankRoleId ? interaction.guild.roles.cache.get(ticket.rankRoleId) : null);
  let verified = null;
  if (config.tickets.verifiedRoleId) {
    verified =
      interaction.guild.roles.cache.get(config.tickets.verifiedRoleId) ||
      (await interaction.guild.roles.fetch(config.tickets.verifiedRoleId).catch(() => null));
    consider(verified);
  }
  if (add.length) await member.roles.add(add.map((role) => role.id), "Talep onayi");

  const verifiedGiven = Boolean(verified && add.some((role) => role.id === verified.id));
  const given = add.map((role) => `<@&${role.id}>`).join(", ");
  const skipText = skipped.length ? ` Verilemedi: ${skipped.join(", ")}.` : "";
  if (!verifiedGiven) {
    const lead = given ? `Verilen: ${given}.${skipText}` : `Onaylı rol henüz verilmedi.${skipText}`;
    return interaction.editReply({
      content: `${lead} Onaylı rolü menüden seç.`.replace(/\s+/g, " ").trim().slice(0, 1800),
      components: [
        new ActionRowBuilder().addComponents(
          new RoleSelectMenuBuilder()
            .setCustomId("ticket:approve-role")
            .setPlaceholder("Onaylı rol")
            .setMinValues(1)
            .setMaxValues(1)
        )
      ]
    });
  }

  ticket.decision = "approved";
  ticket.assignedRoleId = verified.id;
  ticket.handledBy = interaction.user.id;
  if (!ticket.claimedBy) ticket.claimedBy = interaction.user.id;
  scheduleSave();
  await refreshPanel(interaction.channel, ticket);
  await adminLog(interaction.client, "Talep onaylandı", `<#${interaction.channelId}> · ${given}`);
  return interaction.editReply({ content: `Rol verildi: ${given}` });
}

async function assignRole(interaction, role) {
  const ticket = normalizeTicket(db.tickets[interaction.channelId]);
  if (!ticket || ticket.closed) return note(interaction, "Bu talep açık değil.");
  if (!canUseBot(interaction.member)) return note(interaction, "Yetkin yok.");
  if (!role || role.managed || roleIsDangerous(role) || !canAssignRole(interaction.member, role)) {
    return note(interaction, "Bu rol verilemez.");
  }
  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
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
  return note(interaction, `Rol verildi: <@&${role.id}>`);
}

async function handleTicketInteraction(interaction) {
  return routeTicket(interaction);
}

async function routeTicket(interaction) {
  const id = String(interaction.customId || "");
  if (!id.startsWith("ticket:")) return false;

  if (id.startsWith("ticket:rate:")) {
    const [, , channelId, score] = id.split(":");
    const archive = db.ticketArchive?.[channelId];
    if (archive && String(archive.ownerId) !== interaction.user.id) {
      return note(interaction, "Bu puanlama sana ait değil.");
    }
    const rating = Number(score);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return note(interaction, "Puan geçersiz.");
    if (archive) {
      archive.rating = rating;
      scheduleSave();
    }
    await adminLog(interaction.client, "Talep puanı", `<@${interaction.user.id}> · ${rating}`);
    return interaction.update({
      content: "",
      embeds: [receiptEmbed(archive || { ownerId: interaction.user.id, closedAt: Date.now() }, rating)],
      components: [],
      attachments: []
    });
  }

  if (id === "ticket:open:bilgi") return serverInfo(interaction);
  if (id === "ticket:open:destek" || id === "ticket:destek-devam" || (interaction.isStringSelectMenu() && id === "ticket:open")) {
    return interaction.showModal(destekModal());
  }
  if (id === "ticket:destek-user") return interaction.showModal(destekModal());
  if (id === "ticket:open:onayli") return interaction.showModal(onayliModal(rankRoles(interaction.guild)));
  if (id === "ticket:open:rank") return interaction.showModal(rankModal());
  if (id === "ticket:open:mod" || id === "ticket:open:staff") return interaction.showModal(modModal());

  if (interaction.isModalSubmit?.()) {
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    }
    if (id === "ticket:modal:destek" || id.startsWith("ticket:modal:destek:")) {
      let targetId = id.split(":")[3] || null;
      let typedTarget = "";
      if (!targetId && interaction.fields.fields.has("target")) {
        const users = interaction.fields.getSelectedUsers("target", false);
        const user = users?.first?.() || null;
        if (user?.bot) return note(interaction, "Bu üye seçilemez.");
        if (user) targetId = user.id;
      }
      if (!targetId && interaction.fields.fields.has("who")) {
        typedTarget = String(interaction.fields.getTextInputValue("who") || "").trim();
        if (typedTarget) {
          const member = await findMember(interaction.guild, typedTarget);
          if (member) targetId = member.id;
        }
      }
      if (targetId) {
        const member =
          interaction.guild.members.cache.get(targetId) ||
          (await interaction.guild.members.fetch(targetId).catch(() => null));
        if (!member || member.user?.bot) return note(interaction, "Bu üye sunucuda yok.");
      }
      const body = field(interaction, "body");
      if (!body) return note(interaction, "Metin boş olamaz.");
      const answers = [{ name: "Şikayet", value: body }];
      if (!targetId && typedTarget) answers.unshift({ name: "İlgili üye", value: typedTarget });
      return createTicket(interaction, {
        type: "support",
        subject: body.slice(0, 80),
        targetId,
        answers
      });
    }
    if (id === "ticket:modal:onayli") {
      const name = field(interaction, "name");
      if (!name) return note(interaction, "Ad soyad boş olamaz.");
      let rankRole = null;
      let rankLabel = "";
      if (interaction.fields.fields.has("rank")) {
        const roleId = interaction.fields.getStringSelectValues("rank")?.[0];
        rankRole = interaction.guild.roles.cache.get(roleId) || null;
        rankLabel = rankRole ? `<@&${rankRole.id}>` : "—";
      } else {
        rankLabel = field(interaction, "rankText");
        rankRole = matchRankRole(interaction.guild, rankLabel);
        if (rankRole) rankLabel = `<@&${rankRole.id}>`;
      }
      return createTicket(interaction, {
        type: "verified",
        subject: name.slice(0, 80),
        rankRoleId: rankRole?.id || null,
        answers: [
          { name: "Ad Soyad", value: name },
          { name: "Rank", value: rankLabel || "—" }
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
    if (ticket.type === "verified" || ticket.rankRoleId) return approveVerified(interaction, ticket);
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
    await interaction.deferReply();
    await interaction.channel.setRateLimitPerUser(0).catch(() => null);
    return interaction.editReply({ embeds: [success("Yavaş mod kapandı", "Bekleme süresi kalktı.")] });
  }

  if (id === "ticket:add") {
    const modal = new ModalBuilder().setCustomId("ticket:add-modal").setTitle("Üye ekle").addLabelComponents(
      inputLabel("user_id", "Kullanıcı ID", TextInputStyle.Short, 20, 17)
    );
    return interaction.showModal(modal);
  }

  if (id === "ticket:transcript") {
    if (!canUseBot(interaction.member)) return note(interaction, "Yetkin yok.");
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const text = await saveTranscript(interaction.channel, ticket);
    return interaction.editReply({
      content: "Kayıt hazır.",
      files: [
        new AttachmentBuilder(Buffer.from(text, "utf8"), {
          name: `ticket-${ticketNumber(ticket, interaction.channel)}.txt`
        })
      ]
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
          new ButtonBuilder().setCustomId("ticket:close-yes").setLabel("Onayla").setEmoji(buttonEmoji("lock")).setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId("ticket:close-no").setLabel("İptal").setEmoji(buttonEmoji("remove")).setStyle(ButtonStyle.Secondary)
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
  ticketPanelPayload,
  handleTicketInteraction,
  addUserToTicket,
  createTicket,
  saveTranscript,
  TYPE_LABELS,
  destekModal,
  destekModalText,
  onayliModal,
  rankRoles,
  serverInfoPayload,
  rankModal,
  modModal,
  ticketPayload,
  closeEmbed
};
