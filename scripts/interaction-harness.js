const path = require("node:path");
const { MessageFlags } = require("discord.js");
const config = require("../src/config");
const tickets = require("../src/systems/tickets");
const links = require("../src/systems/links");
const help = require("../src/systems/help");
const rooms = require("../src/systems/privateRooms");
const registration = require("../src/systems/registration");
const tournament = require("../src/systems/tournament");
const { db } = require("../src/db");

const results = [];

function record(name, ok, cause) {
  results.push({ name, ok, cause });
  if (!ok) console.error("FAIL", name, cause);
}

function callsOf() {
  return [];
}

function baseUser(id = config.ownerId) {
  return { id, username: "ali", bot: false, tag: "ali#1" };
}

function mock(customId, extra = {}) {
  const calls = callsOf();
  const interaction = {
    customId,
    commandName: extra.commandName || "",
    user: extra.user || baseUser(),
    member: extra.member || {
      id: (extra.user || baseUser()).id,
      user: extra.user || baseUser(),
      roles: { cache: { has: () => false }, highest: { comparePositionTo: () => 1, position: 50 } },
      guild: extra.guild
    },
    guild: extra.guild || null,
    channel: extra.channel || { id: "channel-1", name: "ticket-0001", guild: extra.guild, messages: { fetch: async () => null } },
    channelId: extra.channelId || "channel-1",
    client: extra.client || { user: { id: "bot" }, channels: { fetch: async () => null } },
    message: extra.message || { id: "m1", flags: { has: () => false } },
    values: extra.values || [],
    users: extra.users || { first: () => null },
    roles: extra.roles || { first: () => null },
    fields: extra.fields,
    deferred: false,
    replied: false,
    isButton: () => extra.kind !== "select" && extra.kind !== "modal",
    isModalSubmit: () => extra.kind === "modal",
    isUserSelectMenu: () => extra.kind === "user",
    isRoleSelectMenu: () => extra.kind === "role",
    isStringSelectMenu: () => extra.kind === "select",
    isRepliable: () => true,
    async showModal(modal) {
      if (this.deferred || this.replied) throw new Error("showModal ilk yanıt değil");
      calls.push("showModal");
      this.modal = modal.toJSON();
      this.replied = true;
    },
    async deferReply(opts) {
      if (this.deferred || this.replied) throw new Error("defer çift");
      calls.push("deferReply");
      this.deferFlags = opts?.flags;
      this.deferred = true;
    },
    async deferUpdate() {
      calls.push("deferUpdate");
      this.deferred = true;
    },
    async reply(payload) {
      if (this.deferred || this.replied) throw new Error("reply geç");
      calls.push("reply");
      this.payload = payload;
      this.replied = true;
    },
    async editReply(payload) {
      if (!this.deferred && !this.replied) throw new Error("editReply önce ack yok");
      calls.push("editReply");
      this.payload = payload;
      this.replied = true;
    },
    async update(payload) {
      if (this.deferred || this.replied) throw new Error("update geç");
      calls.push("update");
      this.payload = payload;
      this.replied = true;
    },
    async followUp(payload) {
      calls.push("followUp");
      this.payload = payload;
    }
  };
  interaction.member.guild = interaction.guild;
  return { interaction, calls };
}

function flagHas(flags, bit) {
  const value = typeof flags === "number" ? flags : Number(flags);
  return (value & bit) === bit;
}

function componentType(payload) {
  const row = payload?.components?.[0];
  const data = row?.toJSON?.() || row;
  return data?.type;
}

async function run(name, fn) {
  try {
    const cause = await fn();
    record(name, true, cause || "OK");
  } catch (err) {
    record(name, false, err.message);
  }
}

function rankGuild() {
  const names = ["Demir", "Bronz", "Gümüş", "Altın", "Platin", "Elmas", "Yücelik", "İmmortal", "Radiant", "Jett", "Üye"];
  const map = new Map();
  names.forEach((name, index) => {
    map.set(String(1000 + index), { id: String(1000 + index), name, managed: false });
  });
  map.set(config.roles.staff, { id: config.roles.staff, name: "Yetkili", managed: false });
  return { id: config.guildId, roles: { cache: map } };
}

async function main() {
  db.tickets = {};
  db.ticketCounter = 0;
  db.privateRooms = {};
  const destek = tickets.destekModal().toJSON();
  const picker = destek.components[0].component;
  if (picker.type !== 5 || picker.required !== false || picker.min_values !== 0 || picker.max_values !== 1) {
    throw new Error("destek user select");
  }
  if (destek.components[1].component.custom_id !== "body" || destek.components[1].component.required !== true) {
    throw new Error("şikayet alanı");
  }
  record("Destek Talebi modal", true, "optional user select, required:false, min 0");

  const guild = rankGuild();
  const roles = tickets.rankRoles(guild);
  if (roles.map((role) => role.name).join(",") !== "Demir,Bronz,Gümüş,Altın,Platin,Elmas,Yücelik,İmmortal,Radiant") {
    throw new Error(roles.map((role) => role.name).join(","));
  }
  const onay = tickets.onayliModal(roles).toJSON();
  const rank = onay.components[1].component;
  if (onay.components[0].label !== "Ad Soyad" || rank.type !== 3 || rank.required !== true || rank.options.length !== 9) {
    throw new Error("onaylı modal");
  }
  if (tickets.onayliModal([]).toJSON().components[1].component.custom_id !== "rankText") {
    throw new Error("rank yazı yedeği yok");
  }
  record("Onaylı Rol modal", true, "Ad Soyad + 9 rank rolü");

  const openGuild = {
    ...guild,
    name: "CREEP",
    iconURL: () => null,
    memberCount: 10,
    channels: {
      cache: {
        size: 3,
        find: () => ({ id: "cat", type: 4, name: "CREEP Tickets" }),
        get: () => null
      },
      fetch: async () => null
    },
    roles: guild.roles,
    members: { cache: new Map(), fetch: async () => null, search: async () => new Map() }
  };

  await run("Destek Talebi", async () => {
    const { interaction, calls } = mock("ticket:open:destek", { guild: openGuild });
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "showModal") throw new Error(calls.join(","));
    if (interaction.modal.components[0].component.min_values !== 0) throw new Error("min");
    return "showModal ilk yanıt";
  });

  await run("Rank Doğrula", async () => {
    const { interaction, calls } = mock("ticket:open:rank", { guild: openGuild });
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "showModal" || interaction.modal.custom_id !== "ticket:modal:rank") throw new Error(calls.join(","));
    return "showModal ilk yanıt";
  });

  await run("Onaylı Rol", async () => {
    const { interaction, calls } = mock("ticket:open:onayli", { guild: openGuild });
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "showModal" || interaction.modal.components[1].component.type !== 3) throw new Error("select yok");
    return "showModal, rank select";
  });

  await run("Mod Başvuru", async () => {
    const { interaction, calls } = mock("ticket:open:mod", { guild: openGuild });
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "showModal" || interaction.modal.custom_id !== "ticket:modal:mod") throw new Error(calls.join(","));
    return "showModal ilk yanıt";
  });

  await run("Sunucu Bilgisi", async () => {
    const { interaction, calls } = mock("ticket:open:bilgi", { guild: openGuild });
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "deferReply") throw new Error(calls.join(","));
    if (!flagHas(interaction.deferFlags, MessageFlags.Ephemeral) || !flagHas(interaction.deferFlags, MessageFlags.IsComponentsV2)) {
      throw new Error("defer bayrağı " + interaction.deferFlags);
    }
    if (!flagHas(interaction.payload.flags, MessageFlags.IsComponentsV2)) throw new Error("edit bayrağı");
    if (interaction.payload.content || interaction.payload.embeds) throw new Error("v2 ile content");
    if (componentType(interaction.payload) !== 17) throw new Error("tip " + componentType(interaction.payload));
    if (JSON.stringify(interaction.payload).includes("members.fetch")) throw new Error("üyeler çekildi");
    return "defer v2, sonra edit";
  });

  const sent = [];
  const channel = {
    id: "channel-1",
    name: "ticket-0008",
    guild: openGuild,
    send: async (payload) => {
      sent.push(payload);
      return { id: "welcome-1" };
    },
    messages: { fetch: async () => null },
    permissionOverwrites: { edit: async () => null, delete: async () => null },
    setRateLimitPerUser: async () => null,
    delete: async () => null
  };
  openGuild.channels.create = async (data) => ({ ...channel, id: "channel-1", name: data.name });
  openGuild.roles.fetch = async () => null;

  await run("Destek formu gönder", async () => {
    const fields = new Map([
      ["target", { type: 5, customId: "target", users: null }],
      ["body", { type: 4, customId: "body", value: "Bir şikayet metni var." }]
    ]);
    const { interaction, calls } = mock("ticket:modal:destek", {
      kind: "modal",
      guild: openGuild,
      channel,
      fields: {
        fields,
        getTextInputValue: (id) => fields.get(id).value,
        getSelectedUsers: () => null
      }
    });
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "deferReply") throw new Error(calls.join(","));
    const blob = JSON.stringify(sent.at(-1), (key, value) => (value && value.toJSON ? value.toJSON() : value));
    if (!blob.includes("Bir şikayet metni var.")) throw new Error("karşılama yok");
    const mentions = sent.at(-1).allowedMentions;
    if (!Array.isArray(mentions.users) || mentions.users.length !== 1) throw new Error("mention " + JSON.stringify(mentions));
    if (mentions.parse?.includes("users")) throw new Error("parse users");
    return "boş üye seçimi kabul, talep açıldı";
  });

  await run("Üye kendini seçer", async () => {
    const self = "555555555555555555";
    const member = { id: self, user: baseUser(self) };
    openGuild.members.cache.set(self, member);
    openGuild.members.fetch = async (id) => (id === self ? member : null);
    const fields = new Map([
      ["target", { type: 5, customId: "target" }],
      ["body", { type: 4, customId: "body", value: "Kendim için yardım istiyorum." }]
    ]);
    const { interaction, calls } = mock("ticket:modal:destek", {
      kind: "modal",
      guild: openGuild,
      user: baseUser(self),
      fields: {
        fields,
        getTextInputValue: (id) => fields.get(id).value,
        getSelectedUsers: () => ({ first: () => baseUser(self) })
      }
    });
    await tickets.handleTicketInteraction(interaction);
    if (calls.includes("editReply") === false && calls[0] !== "deferReply") throw new Error(calls.join(","));
    const payload = sent.at(-1);
    const users = payload.allowedMentions.users;
    if (users.length !== 1 || users[0] !== self) throw new Error("yinelenen mention " + users.join(","));
    if (!payload.allowedMentions.parse || payload.allowedMentions.parse.length !== 0) throw new Error("parse");
    const blob = JSON.stringify(payload, (key, value) => (value && value.toJSON ? value.toJSON() : value));
    if (!blob.includes("Kendim için yardım istiyorum.")) throw new Error("karşılama yok");
    if (!db.tickets["channel-1"]?.panelMessageId) throw new Error("panel kaydı yok");
    openGuild.members.fetch = async () => null;
    return "aynı üye tek kez etiketlenir";
  });

  await run("Silinmiş açık talep", async () => {
    const userId = "666666666666666666";
    db.tickets["gone-1"] = {
      channelId: "gone-1",
      ownerId: userId,
      type: "support",
      number: "0002",
      closed: false,
      createdAt: Date.now(),
      answers: [],
      checks: { camera: false, screen: false, rank: false }
    };
    const fields = new Map([
      ["body", { type: 4, customId: "body", value: "Yeni bir talep." }]
    ]);
    const { interaction } = mock("ticket:modal:destek", {
      kind: "modal",
      guild: openGuild,
      user: baseUser(userId),
      fields: {
        fields,
        getTextInputValue: (id) => fields.get(id).value,
        getSelectedUsers: () => null
      }
    });
    await tickets.handleTicketInteraction(interaction);
    if (db.tickets["gone-1"]) throw new Error("eski kayıt duruyor");
    if (!db.ticketArchive["gone-1"]?.closed) throw new Error("arşiv yok");
    if (db.tickets["channel-1"]?.ownerId !== userId) throw new Error("yeni talep yok");
    return "kanal yoksa arşivlenir, yeni talep açılır";
  });

  await run("Onaylı form gönder", async () => {
    const fields = new Map([
      ["name", { type: 4, customId: "name", value: "Ada Lovelace" }],
      ["rank", { type: 3, customId: "rank", values: [roles[0].id] }]
    ]);
    const { interaction, calls } = mock("ticket:modal:onayli", {
      kind: "modal",
      guild: openGuild,
      channel,
      user: baseUser("444444444444444444"),
      fields: {
        fields,
        getTextInputValue: (id) => fields.get(id).value,
        getStringSelectValues: (id) => fields.get(id).values
      }
    });
    openGuild.roles.cache = guild.roles.cache;
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "deferReply") throw new Error(calls.join(","));
    const blob = JSON.stringify(sent.at(-1), (key, value) => (value && value.toJSON ? value.toJSON() : value));
    if (!blob.includes("Ada Lovelace") || !blob.includes(`<@&${roles[0].id}>`)) throw new Error("yanıtlar eksik");
    if (db.tickets["channel-1"]?.rankRoleId !== roles[0].id) throw new Error("rank rolü kaydı yok");
    return "Ad Soyad ve rank üstte";
  });

  db.tickets["channel-1"] = {
    channelId: "channel-1",
    ownerId: config.ownerId,
    type: "verified",
    number: "0008",
    answers: [{ name: "Ad Soyad", value: "Ada Lovelace" }],
    rankRoleId: roles[0].id,
    checks: { camera: false, screen: false, rank: false },
    createdAt: Date.now(),
    closed: false
  };

  await run("Talebi Devral", async () => {
    const { interaction, calls } = mock("ticket:claim", { guild: openGuild, channel });
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "update") throw new Error(calls.join(","));
    return "panel güncellendi";
  });

  await run("Kapat", async () => {
    const { interaction, calls } = mock("ticket:close", { guild: openGuild, channel });
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "reply") throw new Error(calls.join(","));
    return "onay sorusu";
  });

  await run("Kapat onay", async () => {
    const { interaction, calls } = mock("ticket:close-yes", { guild: openGuild, channel });
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "showModal" || interaction.modal.custom_id !== "ticket:modal:close") throw new Error(calls.join(","));
    return "kapanış modalı";
  });

  await run("Kamera", async () => {
    const { interaction, calls } = mock("ticket:check:camera", { guild: openGuild, channel });
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "update" || !db.tickets["channel-1"].checks.camera) throw new Error("kontrol");
    return "işaretlendi";
  });

  await run("Ekran", async () => {
    const { interaction, calls } = mock("ticket:check:screen", { guild: openGuild, channel });
    await tickets.handleTicketInteraction(interaction);
    if (!db.tickets["channel-1"].checks.screen) throw new Error("ekran");
    return calls[0];
  });

  await run("Rank kontrol", async () => {
    const { interaction, calls } = mock("ticket:check:rank", { guild: openGuild, channel });
    await tickets.handleTicketInteraction(interaction);
    if (!db.tickets["channel-1"].checks.rank) throw new Error("rank");
    return calls[0];
  });

  await run("Reddet", async () => {
    const { interaction, calls } = mock("ticket:deny", { guild: openGuild, channel });
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "showModal") throw new Error(calls.join(","));
    return "kapanış modalı";
  });

  await run("Üye ekle", async () => {
    const user = baseUser("222222222222222222");
    const { interaction, calls } = mock("ticket:add-user", {
      kind: "user",
      guild: openGuild,
      channel,
      users: { first: () => user }
    });
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "deferReply") throw new Error(calls.join(","));
    return "defer sonra izin";
  });

  await run("Üye çıkar", async () => {
    const user = baseUser("222222222222222222");
    const { interaction, calls } = mock("ticket:remove-user", {
      kind: "user",
      guild: openGuild,
      channel,
      users: { first: () => user }
    });
    await tickets.handleTicketInteraction(interaction);
    if (!calls.includes("deferReply") && calls[0] !== "reply") throw new Error(calls.join(","));
    return calls[0];
  });

  await run("Puan", async () => {
    db.ticketArchive = {
      "channel-1": {
        ownerId: config.ownerId,
        closedBy: "777777777777777777",
        type: "support",
        createdAt: Date.now() - 600000,
        closedAt: Date.now(),
        closeReason: "Çözüldü"
      }
    };
    const { interaction, calls } = mock("ticket:rate:channel-1:5", { guild: openGuild, channel });
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "update" || db.ticketArchive["channel-1"].rating !== 5) throw new Error("puan");
    const blob = JSON.stringify(interaction.payload, (key, value) => (value && value.toJSON ? value.toJSON() : value));
    if (!blob.includes("5 / 5") || !blob.includes("Tür") || !blob.includes("Kapatan")) throw new Error("özet yok");
    if (interaction.payload.files?.length) throw new Error("puan dosyası");
    if (interaction.payload.attachments?.length) throw new Error("ek silinmedi");
    if (interaction.payload.content) throw new Error("ham metin");
    return "özet embed, dosya yok";
  });

  await run("Kapanış özeti", async () => {
    const dm = { payload: null, async send(payload) { this.payload = payload; return { id: "dm" }; } };
    const log = {
      payload: null,
      isTextBased: () => true,
      async send(payload) { this.payload = payload; return { id: "log" }; }
    };
    const messages = [
      {
        id: "m1",
        createdAt: new Date("2026-11-23T21:00:00Z"),
        author: { tag: "uye#1", username: "uye" },
        content: "<:creep_ticket:123> Şikayet metni",
        embeds: [{ title: "Eski başlık", description: "açıklama", fields: [] }],
        components: [{ type: 17, components: [{ type: 10, content: "Talep paneli" }] }],
        attachments: { size: 0, values: () => [] }
      }
    ];
    db.tickets["channel-dm"] = {
      channelId: "channel-dm",
      ownerId: config.ownerId,
      type: "support",
      number: "0008",
      createdAt: Date.now() - 12 * 60000,
      closed: false,
      answers: [],
      checks: { camera: false, screen: false, rank: false }
    };
    const fields = new Map([["reason", { value: "Çözüldü" }]]);
    const { interaction } = mock("ticket:modal:close", {
      kind: "modal",
      guild: openGuild,
      channelId: "channel-dm",
      channel: {
        id: "channel-dm",
        name: "ticket-0008",
        guild: openGuild,
        messages: {
          fetch: async () => ({
            size: messages.length,
            values: () => messages.values(),
            last: () => messages.at(-1)
          })
        },
        delete: async () => null
      },
      client: {
        user: { id: "bot" },
        users: { fetch: async (id) => (id === config.ownerId ? dm : null) },
        channels: { fetch: async (id) => (id === config.channels.adminLog ? log : null) }
      },
      fields: { fields, getTextInputValue: () => "Çözüldü" }
    });
    await tickets.handleTicketInteraction(interaction);
    if (dm.payload?.files?.length) throw new Error("üyeye dosya gitti");
    const dmBlob = JSON.stringify(dm.payload, (key, value) => (value && value.toJSON ? value.toJSON() : value));
    for (const label of ["Tür", "Açan", "Kapatan", "Süre", "Puan"]) {
      if (!dmBlob.includes(label)) throw new Error("dm alan " + label);
    }
    if (!dmBlob.includes("Destek talebi") || dmBlob.includes("<!doctype")) throw new Error("dm özet");
    const file = log.payload?.files?.[0];
    const text = Buffer.isBuffer(file?.attachment) ? file.attachment.toString("utf8") : "";
    if (!String(file?.name || "").endsWith(".txt")) throw new Error("log dosya adı " + file?.name);
    if (!text.includes("Şikayet metni") || !text.includes("Talep paneli") || !text.includes("creep_ticket")) {
      throw new Error("kayıt okunaksız");
    }
    if (text.includes("<!doctype") || text.includes("\"type\":17") || text.includes("<p>")) throw new Error("ham kod");
    if (db.tickets["channel-dm"]) throw new Error("talep açık kaldı");
    return "üyeye embed, loga düz metin";
  });

  await run("Yardım yenile", async () => {
    const { interaction, calls } = mock("help:refresh", { guild: openGuild });
    await help.handleHelpInteraction(interaction);
    if (calls[0] !== "update") throw new Error(calls.join(","));
    if (!flagHas(interaction.payload.flags, MessageFlags.IsComponentsV2)) throw new Error("v2 yok");
    if (flagHas(interaction.payload.flags, MessageFlags.Ephemeral)) throw new Error("update ephemeral");
    return "v2 update";
  });

  await run("Yardım menü", async () => {
    const { interaction, calls } = mock("help:category", { kind: "select", values: ["mod"], guild: openGuild });
    await help.handleHelpInteraction(interaction);
    if (calls[0] !== "reply") throw new Error(calls.join(","));
    return "kategori yanıtı";
  });

  await run("Oda oluştur", async () => {
    const created = [];
    const roomGuild = {
      id: config.guildId,
      channels: {
        cache: { find: () => ({ id: "cat" }) },
        create: async (data) => {
          created.push(data);
          return { id: "voice-1" };
        },
        fetch: async () => null
      }
    };
    const { interaction, calls } = mock("room:create", { guild: roomGuild, user: baseUser("333333333333333333") });
    interaction.member.id = "333333333333333333";
    await rooms.handleRoomInteraction(interaction);
    if (calls[0] !== "deferReply" || !created.length) throw new Error(calls.join(","));
    return "önce defer";
  });

  await run("Oda sil", async () => {
    db.privateRooms["voice-1"] = { channelId: "voice-1", ownerId: "333333333333333333", active: true };
    const { interaction, calls } = mock("room:delete", {
      guild: { channels: { fetch: async () => ({ delete: async () => null }) } },
      user: baseUser("333333333333333333")
    });
    interaction.member.id = "333333333333333333";
    await rooms.handleRoomInteraction(interaction);
    if (calls[0] !== "deferReply") throw new Error(calls.join(","));
    return "önce defer";
  });

  await run("Kayıt seç", async () => {
    db.registration.roles = [{ roleId: "1009", group: "a" }];
    const member = {
      id: config.ownerId,
      roles: { cache: { has: () => false }, add: async () => null, remove: async () => null },
      toString: () => "<@owner>"
    };
    const { interaction, calls } = mock("reg:pick:1009", {
      kind: "select",
      values: ["1009"],
      guild: {
        id: config.guildId,
        roles: { cache: new Map([["1009", { id: "1009", name: "Üye", managed: false, permissions: { has: () => false }, guild: { channels: { cache: new Map() } } }]]) },
        channels: { cache: new Map() }
      },
      member
    });
    interaction.member = member;
    await registration.handleRegistrationSelect(interaction);
    if (calls[0] !== "deferReply") throw new Error(calls.join(","));
    return "önce defer";
  });

  await run("Turnuva kabul", async () => {
    db.tournament = { rulesMessageId: "rules-1", rulesMessageIds: ["rules-1"] };
    const { interaction, calls } = mock("tournament:accept", {
      guild: { id: config.guildId },
      message: { id: "rules-1" },
      member: {
        id: config.ownerId,
        user: { bot: false, tag: "ali" },
        guild: { id: config.guildId },
        roles: { cache: { has: () => false }, add: async () => null },
        client: { channels: { fetch: async () => null } }
      }
    });
    await tournament.handleTournamentButton(interaction);
    if (calls[0] !== "deferReply") throw new Error(calls.join(","));
    return "önce defer";
  });

  await run("Onayla", async () => {
    const rankRole = { id: roles[0].id, name: "Demir", managed: false, position: 5, permissions: { has: () => false }, guild: openGuild };
    openGuild.roles.cache.set(rankRole.id, rankRole);
    openGuild.members.me = { roles: { highest: { position: 100, comparePositionTo: () => 1 } } };
    openGuild.members.fetch = async () => ({ id: config.ownerId, roles: { add: async () => null } });
    db.tickets["channel-1"] = {
      channelId: "channel-1",
      ownerId: config.ownerId,
      type: "verified",
      rankRoleId: rankRole.id,
      checks: {},
      answers: [],
      createdAt: Date.now(),
      closed: false
    };
    const { interaction, calls } = mock("ticket:approve", { guild: openGuild, channel });
    interaction.member.guild = openGuild;
    await tickets.handleTicketInteraction(interaction);
    if (calls[0] !== "deferReply") throw new Error(calls.join(","));
    if (!JSON.stringify(interaction.payload).includes("ticket:approve-role")) throw new Error("rol menüsü yok");
    return "rank verildi, onaylı rol menüsü";
  });

  await run("Bağlantı paneli", async () => {
    const guild = { name: "CREEP E-SPOR", iconURL: () => null };
    for (const kind of ["site", "youtube", "x"]) {
      const payload = links.linkPanelPayload(kind, guild);
      const blob = JSON.stringify(payload, (key, value) => (value && value.toJSON ? value.toJSON() : value));
      if (!blob.includes(config.links[kind])) throw new Error(kind + " url");
      if (!blob.includes('"style":5')) throw new Error(kind + " link düğmesi");
      if (!flagHas(payload.flags, MessageFlags.IsComponentsV2)) throw new Error(kind + " v2");
      if (payload.allowedMentions.parse.length) throw new Error(kind + " mention");
    }
    if (links.linkPanelPayload("yok")) throw new Error("uydurma link");
    return "site, youtube, x";
  });

  await run("Medya paneli", async () => {
    const payload = links.mediaPanelPayload();
    const blob = JSON.stringify(payload, (key, value) => (value && value.toJSON ? value.toJSON() : value));
    for (const kind of ["site", "youtube", "x"]) {
      if (!blob.includes(config.links[kind])) throw new Error(kind + " url");
    }
    if ((blob.match(/"style":5/g) || []).length !== 3) throw new Error("üç link düğmesi");
    if (blob.includes("14725946") || blob.includes("accent_color") || blob.includes('"type":14')) {
      throw new Error("sarı çizgi veya ayraç");
    }
    if (blob.includes('"type":10')) throw new Error("fazla metin");
    if ((blob.match(/attachment:\/\/banner-media\.png/g) || []).length !== 1) throw new Error("tek görsel");
    for (const name of ["creep_web", "creep_x", "creep_youtube"]) {
      if (!blob.includes(name)) throw new Error(name);
    }
    if (payload.files.length !== 1) throw new Error("tek afiş");
    if (!flagHas(payload.flags, MessageFlags.IsComponentsV2)) throw new Error("v2");
    if (payload.allowedMentions.parse.length) throw new Error("mention");
    return "web, x, youtube";
  });

  const failed = results.filter((row) => !row.ok);
  for (const row of results) console.log(`${row.ok ? "OK" : "FAIL"}\t${row.name}\t${row.cause}`);
  if (failed.length) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
