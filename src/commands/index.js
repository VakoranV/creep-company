const { SlashCommandBuilder, ChannelType, MessageFlags, PermissionFlagsBits, InteractionContextType } = require("discord.js");
const config = require("../config");
const { db, scheduleSave } = require("../db");
const embeds = require("../utils/embeds");
const {
  canUseBot,
  hasFullPower,
  isFullAdmin,
  isStaffCommandChannel,
  canPunish,
  botOutranks,
  botHas,
  canAssignRole,
  canRegisterRole,
  memberHasChannelPerm,
  botHasChannelPerm
} = require("../utils/permissions");
const {
  clip,
  cooldown,
  burstLimit,
  isSnowflake,
  channelName,
  isCriticalChannel,
  roleIsDangerous
} = require("../utils/safety");
const { adminLog, botLog, safeReply } = require("../utils/logger");
const { remaining, resetSwears, getSwearCount } = require("../utils/swearFilter");
const { getUser, rankOf, xpForLevel } = require("../systems/levels");
const { sendTicketPanel, addUserToTicket } = require("../systems/tickets");
const { sendPrivateRoomPanel, addToRoom } = require("../systems/privateRooms");
const { sendRegistrationPanel, setRegistrationRoles } = require("../systems/registration");
const { sendHelpPanel, helpPanelPayload } = require("../systems/help");
const { sendLinkPanel } = require("../systems/links");
const { sendValorantRules } = require("../systems/tournament");
const {
  startRecording,
  stopRecording,
  listRecordings,
  joinHomeVoice,
  announceRecordingNotice
} = require("../systems/voice");
const { getStatus } = require("../systems/health");
const { scanGuild } = require("../systems/autoRole");
const { handleFontCommand } = require("../systems/fonts");

function deny(interaction, msg) {
  return safeReply(interaction, { content: msg || "Bu komutu kullanamazsın.", ephemeral: true });
}

function assertStaffCtx(interaction) {
  if (isFullAdmin(interaction.user.id)) return true;
  if (!canUseBot(interaction.member)) return false;
  return isStaffCommandChannel(interaction.channelId, interaction.user.id);
}

const COMMAND_PERMS = {
  ban: PermissionFlagsBits.BanMembers,
  unban: PermissionFlagsBits.BanMembers,
  kick: PermissionFlagsBits.KickMembers,
  timeout: PermissionFlagsBits.ModerateMembers,
  "timeout-kaldir": PermissionFlagsBits.ModerateMembers,
  uyar: PermissionFlagsBits.ModerateMembers,
  uyarilar: PermissionFlagsBits.ModerateMembers,
  "uyari-sil": PermissionFlagsBits.ModerateMembers,
  temizle: PermissionFlagsBits.ManageMessages,
  kilitle: PermissionFlagsBits.ManageChannels,
  "kilit-ac": PermissionFlagsBits.ManageChannels,
  slowmode: PermissionFlagsBits.ManageChannels,
  nick: PermissionFlagsBits.ManageNicknames,
  "rol-ver": PermissionFlagsBits.ManageRoles,
  "rol-al": PermissionFlagsBits.ManageRoles,
  "oda-sil": PermissionFlagsBits.ManageChannels,
  "oda-ac": PermissionFlagsBits.ManageChannels,
  "ses-at": PermissionFlagsBits.MoveMembers,
  "ses-tasi": PermissionFlagsBits.MoveMembers,
  duyuru: PermissionFlagsBits.ManageMessages,
  duyurular: PermissionFlagsBits.ManageMessages,
  panel: PermissionFlagsBits.ManageGuild,
  "kayit-rol-ekle": PermissionFlagsBits.ManageRoles,
  "kayit-rol-liste": PermissionFlagsBits.ManageRoles,
  "kayit-rol-temizle": PermissionFlagsBits.ManageRoles,
  "ticket-ekle": PermissionFlagsBits.ManageChannels,
  "kufur-sifirla": PermissionFlagsBits.ModerateMembers,
  "ses-yenile": PermissionFlagsBits.MoveMembers,
  "bot-durum": PermissionFlagsBits.ModerateMembers,
  "otorol-tara": PermissionFlagsBits.ManageRoles,
  kurulum: PermissionFlagsBits.Administrator,
  "turnuva-kurallar": PermissionFlagsBits.ManageGuild
};

const DESTRUCTIVE = new Set([
  "ban",
  "unban",
  "kick",
  "timeout",
  "timeout-kaldir",
  "uyar",
  "uyari-sil",
  "temizle",
  "kilitle",
  "kilit-ac",
  "nick",
  "rol-ver",
  "rol-al",
  "oda-sil",
  "oda-ac",
  "ses-at",
  "ses-tasi",
  "duyuru",
  "kayit-rol-temizle"
]);

const HEAVY = {
  ban: 5000,
  unban: 5000,
  kilitle: 4000,
  "kilit-ac": 4000,
  kick: 5000,
  timeout: 4000,
  "timeout-kaldir": 4000,
  temizle: 6000,
  "oda-sil": 6000,
  "oda-ac": 5000,
  duyuru: 20000,
  panel: 10000,
  "turnuva-kurallar": 30000,
  "otorol-tara": 60000,
  "ses-kayit": 4000,
  "kayit-rol-temizle": 5000
};

async function punishMember(interaction, user) {
  if (!user) return null;
  if (isFullAdmin(user.id)) {
    await deny(interaction, "Bu kullanıcı korumalı.");
    return null;
  }
  const member = await interaction.guild.members.fetch(user.id).catch(() => null);
  if (!member) {
    await deny(interaction, "Üye sunucuda yok.");
    return null;
  }
  if (!canPunish(interaction.member, member)) {
    await deny(interaction, "Bu üyeye işlem yapamazsın.");
    return null;
  }
  if (!botOutranks(interaction.guild, member)) {
    await deny(interaction, "Botun rolü bu üyeden yukarıda değil.");
    return null;
  }
  return member;
}

const commandData = [
  new SlashCommandBuilder().setName("yardim").setDescription("Yardım menüsü"),
  new SlashCommandBuilder().setName("help").setDescription("Yardım menüsü"),
  new SlashCommandBuilder()
    .setName("ban")
    .setDescription("Banla")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye"))
    .addStringOption((o) => o.setName("sebep").setDescription("Sebep"))
    .addIntegerOption((o) => o.setName("mesaj_sil_gun").setDescription("0-7").setMinValue(0).setMaxValue(7)),
  new SlashCommandBuilder()
    .setName("unban")
    .setDescription("Ban kaldır")
    .addStringOption((o) => o.setName("kullanici_id").setRequired(true).setDescription("ID")),
  new SlashCommandBuilder()
    .setName("kick")
    .setDescription("At")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye"))
    .addStringOption((o) => o.setName("sebep").setDescription("Sebep")),
  new SlashCommandBuilder()
    .setName("timeout")
    .setDescription("Sustur")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye"))
    .addIntegerOption((o) => o.setName("dakika").setRequired(true).setMinValue(1).setMaxValue(40320).setDescription("Dk"))
    .addStringOption((o) => o.setName("sebep").setDescription("Sebep")),
  new SlashCommandBuilder()
    .setName("timeout-kaldir")
    .setDescription("Timeout kaldır")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye")),
  new SlashCommandBuilder()
    .setName("uyar")
    .setDescription("Uyarı")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye"))
    .addStringOption((o) => o.setName("sebep").setRequired(true).setDescription("Sebep")),
  new SlashCommandBuilder()
    .setName("uyarilar")
    .setDescription("Uyarıları gör")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye")),
  new SlashCommandBuilder()
    .setName("uyari-sil")
    .setDescription("Uyarıları sil")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye")),
  new SlashCommandBuilder()
    .setName("temizle")
    .setDescription("Mesaj sil")
    .addIntegerOption((o) => o.setName("adet").setRequired(true).setMinValue(1).setMaxValue(100).setDescription("Adet")),
  new SlashCommandBuilder()
    .setName("kilitle")
    .setDescription("Kanal kilitle")
    .addChannelOption((o) => o.setName("kanal").addChannelTypes(ChannelType.GuildText).setDescription("Kanal")),
  new SlashCommandBuilder()
    .setName("kilit-ac")
    .setDescription("Kilidi aç")
    .addChannelOption((o) => o.setName("kanal").addChannelTypes(ChannelType.GuildText).setDescription("Kanal")),
  new SlashCommandBuilder()
    .setName("slowmode")
    .setDescription("Yavaş mod")
    .addIntegerOption((o) => o.setName("saniye").setRequired(true).setMinValue(0).setMaxValue(21600).setDescription("Sn")),
  new SlashCommandBuilder()
    .setName("nick")
    .setDescription("Nick değiştir")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye"))
    .addStringOption((o) => o.setName("isim").setRequired(true).setDescription("İsim")),
  new SlashCommandBuilder()
    .setName("rol-ver")
    .setDescription("Rol ver")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye"))
    .addRoleOption((o) => o.setName("rol").setRequired(true).setDescription("Rol")),
  new SlashCommandBuilder()
    .setName("rol-al")
    .setDescription("Rol al")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye"))
    .addRoleOption((o) => o.setName("rol").setRequired(true).setDescription("Rol")),
  new SlashCommandBuilder()
    .setName("oda-sil")
    .setDescription("Kanal sil")
    .addChannelOption((o) => o.setName("kanal").setRequired(true).setDescription("Kanal")),
  new SlashCommandBuilder()
    .setName("oda-ac")
    .setDescription("Kanal aç")
    .addStringOption((o) => o.setName("isim").setRequired(true).setDescription("İsim"))
    .addStringOption((o) =>
      o.setName("tur").setRequired(true).setDescription("Tür").addChoices(
        { name: "Metin", value: "text" },
        { name: "Ses", value: "voice" }
      )
    ),
  new SlashCommandBuilder()
    .setName("ses-at")
    .setDescription("Sesten at")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye")),
  new SlashCommandBuilder()
    .setName("ses-tasi")
    .setDescription("Ses taşı")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye"))
    .addChannelOption((o) =>
      o
        .setName("kanal")
        .setRequired(true)
        .setDescription("Kanal")
        .addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice)
    ),
  new SlashCommandBuilder()
    .setName("duyuru")
    .setDescription("Duyuru")
    .addStringOption((o) => o.setName("baslik").setRequired(true).setDescription("Başlık"))
    .addStringOption((o) => o.setName("mesaj").setRequired(true).setDescription("Mesaj"))
    .addStringOption((o) =>
      o.setName("ping").setDescription("Ping").addChoices(
        { name: "Yok", value: "none" },
        { name: "@here", value: "here" },
        { name: "@everyone", value: "everyone" }
      )
    ),
  new SlashCommandBuilder().setName("duyurular").setDescription("Geçmiş duyurular"),
  new SlashCommandBuilder()
    .setName("panel")
    .setDescription("Panel kur")
    .addStringOption((o) =>
      o.setName("tur").setRequired(true).setDescription("Tür").addChoices(
        { name: "Ticket", value: "ticket" },
        { name: "Kayıt", value: "kayit" },
        { name: "Özel Oda", value: "oda" },
        { name: "Yardım", value: "yardim" },
        { name: "Site", value: "site" },
        { name: "YouTube", value: "youtube" },
        { name: "X", value: "x" }
      )
    ),
  new SlashCommandBuilder()
    .setName("kayit-rol-ekle")
    .setDescription("Kayıt rolü ekle")
    .addRoleOption((o) => o.setName("rol").setRequired(true).setDescription("Rol"))
    .addStringOption((o) => o.setName("etiket").setRequired(true).setDescription("Etiket"))
    .addStringOption((o) => o.setName("grup").setDescription("Grup"))
    .addStringOption((o) => o.setName("aciklama").setDescription("Açıklama")),
  new SlashCommandBuilder().setName("kayit-rol-liste").setDescription("Kayıt rolleri"),
  new SlashCommandBuilder().setName("kayit-rol-temizle").setDescription("Kayıt listesini temizle"),
  new SlashCommandBuilder()
    .setName("ticket-ekle")
    .setDescription("Ticket'a üye ekle")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye")),
  new SlashCommandBuilder()
    .setName("oda-ekle")
    .setDescription("Özel odaya üye ekle")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye")),
  new SlashCommandBuilder()
    .setName("seviye")
    .setDescription("Seviye")
    .addUserOption((o) => o.setName("uye").setDescription("Üye")),
  new SlashCommandBuilder().setName("siralama").setDescription("XP sıralama"),
  new SlashCommandBuilder()
    .setName("kufur-bilgi")
    .setDescription("Küfür hakkı")
    .addUserOption((o) => o.setName("uye").setDescription("Üye")),
  new SlashCommandBuilder()
    .setName("kufur-sifirla")
    .setDescription("Küfür sıfırla")
    .addUserOption((o) => o.setName("uye").setRequired(true).setDescription("Üye")),
  new SlashCommandBuilder()
    .setName("ses-kayit")
    .setDescription("Ses kaydı")
    .addStringOption((o) =>
      o.setName("islem").setRequired(true).setDescription("İşlem").addChoices(
        { name: "Başlat", value: "start" },
        { name: "Durdur", value: "stop" },
        { name: "Liste", value: "list" }
      )
    )
    .addUserOption((o) => o.setName("uye").setDescription("Üye")),
  new SlashCommandBuilder().setName("ses-yenile").setDescription("Sese yeniden bağlan"),
  new SlashCommandBuilder().setName("bot-durum").setDescription("Bot durumu"),
  new SlashCommandBuilder().setName("otorol-tara").setDescription("Oto rol tara"),
  new SlashCommandBuilder().setName("kurulum").setDescription("Kurulum özeti"),
  new SlashCommandBuilder()
    .setName("fontsifirla")
    .setDescription("Kanal adlarını düz yazıya çevirir")
    .setDefaultMemberPermissions("0")
    .setContexts(InteractionContextType.Guild),
  new SlashCommandBuilder()
    .setName("fontgerial")
    .setDescription("Son kanal adı yedeğini geri yükler")
    .setDefaultMemberPermissions("0")
    .setContexts(InteractionContextType.Guild),
  new SlashCommandBuilder()
    .setName("turnuva-kurallar")
    .setDescription("Valorant turnuva kurallarını kanala gönder")
    .addChannelOption((o) =>
      o
        .setName("kanal")
        .setDescription("Hedef kanal (boş = turnuva kanalı)")
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
    )
].map((c) => {
  const perm = COMMAND_PERMS[c.name];
  if (perm) c.setDefaultMemberPermissions(perm);
  return c.toJSON();
});

function helpEmbed(guild) {
  return helpPanelPayload(true, guild);
}

async function handleCommand(interaction) {
  const name = interaction.commandName;
  if (name === "fontsifirla" || name === "fontgerial") return handleFontCommand(interaction);
  const wait = cooldown(`${interaction.user.id}:${name}`, HEAVY[name] || 1500);
  if (wait) return deny(interaction, `${wait} sn bekle.`);

  if (name === "yardim" || name === "help") {
    return interaction.reply(helpPanelPayload(true, interaction.guild));
  }

  if (name === "seviye") {
    const user = interaction.options.getUser("uye") || interaction.user;
    const u = getUser(user.id);
    const { rank } = rankOf(user.id);
    return safeReply(interaction, {
      embeds: [
        embeds.info(
          `${user.username}`,
          `Seviye **${u.level}** · XP **${u.xp}/${xpForLevel(u.level)}** · Sıra **#${rank || "—"}**`
        )
      ],
      ephemeral: true
    });
  }

  if (name === "siralama") {
    const { top } = rankOf(interaction.user.id);
    const lines = top.map(([id, d], i) => `**${i + 1}.** <@${id}> — Lv.${d.level}`);
    return safeReply(interaction, {
      embeds: [embeds.panelEmbed({ title: "Sıralama", description: lines.join("\n") || "Boş" })],
      ephemeral: true
    });
  }

  if (name === "kufur-bilgi") {
    const user = interaction.options.getUser("uye") || interaction.user;
    if (user.id !== interaction.user.id && !canUseBot(interaction.member)) return deny(interaction);
    return safeReply(interaction, {
      embeds: [
        embeds.warn(
          "Küfür hakkı",
          `${user}\n${getSwearCount(user.id)}/${config.swearLimit} · kalan **${remaining(user.id)}**`
        )
      ],
      ephemeral: true
    });
  }

  if (name === "oda-ekle") {
    return addToRoom(interaction, interaction.options.getUser("uye", true));
  }

  if (!assertStaffCtx(interaction)) {
    if (!canUseBot(interaction.member)) return deny(interaction, "Yetkili rolün yok.");
    return deny(interaction, `Komutları <#${config.channels.staffCommands}> odasında kullan.`);
  }

  const needed = COMMAND_PERMS[name];
  if (needed && !interaction.memberPermissions?.has(needed)) {
    return deny(interaction, "Bu komut için Discord iznin yok.");
  }
  if (needed) {
    if (!interaction.guild.members.me) {
      await interaction.guild.members.fetchMe().catch(() => null);
    }
    if (!botHas(interaction.guild, needed)) {
      return deny(interaction, "Botun bu işlem için Discord izni yok.");
    }
  }

  if ((name === "unban" || name === "oda-sil") && !hasFullPower(interaction.member)) {
    return deny(interaction, "Tam yetki gerekir.");
  }

  if (DESTRUCTIVE.has(name)) {
    const again = burstLimit(interaction.user.id);
    if (again) return deny(interaction, `Çok sık kullanıyorsun. ${again} sn bekle.`);
  }

  if (name === "ban") {
    const user = interaction.options.getUser("uye", true);
    if (isFullAdmin(user.id)) return deny(interaction, "Bu kullanıcı korumalı.");
    const reason = clip(interaction.options.getString("sebep") || "Sebep yok", 400);
    const days = interaction.options.getInteger("mesaj_sil_gun") || 0;
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (member) {
      if (!canPunish(interaction.member, member)) return deny(interaction, "Bu üyeye işlem yapamazsın.");
      if (!botOutranks(interaction.guild, member)) return deny(interaction, "Botun rolü bu üyeden yukarıda değil.");
      if (!member.bannable) return deny(interaction, "Bot bu üyeyi banlayamaz.");
    }
    await interaction.guild.members.ban(user.id, { reason, deleteMessageSeconds: days * 86400 });
    await adminLog(interaction.client, "Ban", `${user} — ${interaction.user}\n${reason}`);
    return safeReply(interaction, { embeds: [embeds.danger("Ban", `${user}`)] });
  }

  if (name === "unban") {
    const id = clip(interaction.options.getString("kullanici_id", true), 22);
    if (!isSnowflake(id)) return deny(interaction, "Geçerli bir kullanıcı ID yaz.");
    if (isFullAdmin(id)) return deny(interaction, "Bu kullanıcı korumalı.");
    const banned = await interaction.guild.bans.fetch(id).catch(() => null);
    if (!banned) return deny(interaction, "Bu kullanıcı banlı değil.");
    await interaction.guild.members.unban(id);
    await adminLog(interaction.client, "Unban", `\`${id}\` - ${interaction.user}`);
    return safeReply(interaction, { embeds: [embeds.success("Ban kalktı", `\`${id}\``)] });
  }

  if (name === "kick") {
    const user = interaction.options.getUser("uye", true);
    const reason = clip(interaction.options.getString("sebep") || "Kick", 400);
    const member = await punishMember(interaction, user);
    if (!member) return;
    await member.kick(reason);
    await adminLog(interaction.client, "Kick", `${user} — ${interaction.user}`);
    return safeReply(interaction, { embeds: [embeds.warn("Atıldı", `${user}`)] });
  }

  if (name === "timeout") {
    const user = interaction.options.getUser("uye", true);
    const minutes = interaction.options.getInteger("dakika", true);
    const member = await punishMember(interaction, user);
    if (!member) return;
    await member.timeout(minutes * 60_000, clip(interaction.options.getString("sebep") || "Timeout", 400));
    return safeReply(interaction, { embeds: [embeds.warn("Susturuldu", `${user} · ${minutes} dk`)] });
  }

  if (name === "timeout-kaldir") {
    const user = interaction.options.getUser("uye", true);
    const member = await punishMember(interaction, user);
    if (!member) return;
    await member.timeout(null);
    return safeReply(interaction, { embeds: [embeds.success("Susturma kalktı", `${user}`)] });
  }

  if (name === "uyar") {
    const user = interaction.options.getUser("uye", true);
    const reason = clip(interaction.options.getString("sebep", true), 400);
    if (!reason) return deny(interaction, "Sebep yaz.");
    const member = await punishMember(interaction, user);
    if (!member) return;
    if (!db.warnings[user.id]) db.warnings[user.id] = [];
    db.warnings[user.id].push({ at: Date.now(), by: interaction.user.id, reason });
    scheduleSave();
    await adminLog(interaction.client, "Uyarı", `${user} — ${reason}`);
    return safeReply(interaction, {
      embeds: [embeds.warn("Uyarı", `${user}\n${reason}\nToplam: ${db.warnings[user.id].length}`)]
    });
  }

  if (name === "uyarilar") {
    const user = interaction.options.getUser("uye", true);
    const list = db.warnings[user.id] || [];
    const text = list.slice(-10).map((w, i) => `**${i + 1}.** ${w.reason}`).join("\n") || "Yok";
    return safeReply(interaction, { embeds: [embeds.info("Uyarılar", text)], ephemeral: true });
  }

  if (name === "uyari-sil") {
    const user = interaction.options.getUser("uye", true);
    if (isFullAdmin(user.id)) return deny(interaction, "Bu kullanıcı korumalı.");
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (member && !canPunish(interaction.member, member)) return deny(interaction, "Bu üyeye işlem yapamazsın.");
    db.warnings[user.id] = [];
    scheduleSave();
    return safeReply(interaction, { embeds: [embeds.success("Uyarılar silindi", `${user}`)] });
  }

  if (name === "temizle") {
    const amount = interaction.options.getInteger("adet", true);
    const deleted = await interaction.channel.bulkDelete(amount, true);
    await botLog(interaction.client, "Temizle", `${interaction.user} · ${deleted.size}`);
    return safeReply(interaction, {
      embeds: [embeds.success("Silindi", `${deleted.size} mesaj`)],
      ephemeral: true
    });
  }

  if (name === "kilitle" || name === "kilit-ac") {
    const picked = interaction.options.getChannel("kanal") || interaction.channel;
    const channel = await interaction.guild.channels.fetch(picked?.id).catch(() => null);
    if (!channel || String(channel.guildId) !== String(interaction.guild.id)) {
      return deny(interaction, "Kanal bulunamadı.");
    }
    if (!channel.permissionOverwrites?.edit) return deny(interaction, "Bu kanal kilitlenemez.");
    if (isCriticalChannel(channel) && !isFullAdmin(interaction.user.id)) {
      return deny(interaction, "Bu kanal kilitlenemez.");
    }
    if (!memberHasChannelPerm(interaction.member, channel, PermissionFlagsBits.ManageChannels)) {
      return deny(interaction, "Bu kanalda ManageChannels iznin yok.");
    }
    if (
      !botHasChannelPerm(interaction.guild, channel, PermissionFlagsBits.ManageChannels) ||
      !botHasChannelPerm(interaction.guild, channel, PermissionFlagsBits.ManageRoles)
    ) {
      return deny(interaction, "Botun bu kanalda kilit izni yok.");
    }
    const lock = name === "kilitle";
    await channel.permissionOverwrites.edit(interaction.guild.id, { SendMessages: lock ? false : null });
    await adminLog(interaction.client, lock ? "Kilit" : "Kilit aç", `${channel} - ${interaction.user}`);
    return safeReply(interaction, {
      embeds: [lock ? embeds.danger("Kilit", `${channel}`) : embeds.success("Açık", `${channel}`)]
    });
  }

  if (name === "slowmode") {
    const seconds = interaction.options.getInteger("saniye", true);
    await interaction.channel.setRateLimitPerUser(seconds);
    return safeReply(interaction, { embeds: [embeds.info("Slowmode", `${seconds}s`)] });
  }

  if (name === "nick") {
    const user = interaction.options.getUser("uye", true);
    const nick = clip(interaction.options.getString("isim", true), 32);
    if (!nick) return deny(interaction, "İsim boş olamaz.");
    const member = await punishMember(interaction, user);
    if (!member) return;
    await member.setNickname(nick);
    return safeReply(interaction, { embeds: [embeds.success("İsim değişti", `${user} → ${nick}`)] });
  }

  if (name === "rol-ver" || name === "rol-al") {
    const user = interaction.options.getUser("uye", true);
    const role = interaction.options.getRole("rol", true);
    if (!canAssignRole(interaction.member, role)) return deny(interaction, "Bu role dokunamazsın.");
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (!member) return deny(interaction, "Üye sunucuda yok.");
    if (member.id !== interaction.user.id && !canPunish(interaction.member, member)) {
      return deny(interaction, "Bu üyeye işlem yapamazsın.");
    }
    if (name === "rol-ver") await member.roles.add(role);
    else await member.roles.remove(role);
    await adminLog(interaction.client, name, `${user} ↔ ${role}`);
    return safeReply(interaction, { embeds: [embeds.success("Rol", `${user} · ${role}`)] });
  }

  if (name === "oda-sil") {
    const picked = interaction.options.getChannel("kanal", true);
    const channel = await interaction.guild.channels.fetch(picked?.id).catch(() => null);
    if (!channel || String(channel.guildId) !== String(interaction.guild.id)) {
      return deny(interaction, "Kanal bulunamadı.");
    }
    if (isCriticalChannel(channel)) return deny(interaction, "Bu kanal silinemez.");
    if (channel.type === ChannelType.GuildCategory && !isFullAdmin(interaction.user.id)) {
      return deny(interaction, "Kategori silmek için tam yetki gerekir.");
    }
    if (!memberHasChannelPerm(interaction.member, channel, PermissionFlagsBits.ManageChannels)) {
      return deny(interaction, "Bu kanalda ManageChannels iznin yok.");
    }
    if (!botHasChannelPerm(interaction.guild, channel, PermissionFlagsBits.ManageChannels)) {
      return deny(interaction, "Botun bu kanalı silme izni yok.");
    }
    const label = `${channel.name}`;
    await channel.delete(`Mod ${interaction.user.tag}`);
    await adminLog(interaction.client, "Kanal silindi", `${label} — ${interaction.user}`);
    return safeReply(interaction, { embeds: [embeds.danger("Silindi", label)], ephemeral: true });
  }

  if (name === "oda-ac") {
    const isim = channelName(interaction.options.getString("isim", true));
    const tur = interaction.options.getString("tur", true);
    const ch = await interaction.guild.channels.create({
      name: isim,
      type: tur === "voice" ? ChannelType.GuildVoice : ChannelType.GuildText,
      reason: `Mod ${interaction.user.tag}`
    });
    return safeReply(interaction, { embeds: [embeds.success("Kanal açıldı", `${ch}`)] });
  }

  if (name === "ses-at") {
    const user = interaction.options.getUser("uye", true);
    const member = await punishMember(interaction, user);
    if (!member) return;
    if (!member.voice?.channel) return deny(interaction, "Seste değil.");
    await member.voice.disconnect();
    return safeReply(interaction, { embeds: [embeds.warn("Sesten atıldı", `${user}`)] });
  }

  if (name === "ses-tasi") {
    const user = interaction.options.getUser("uye", true);
    const channel = interaction.options.getChannel("kanal", true);
    const member = await punishMember(interaction, user);
    if (!member) return;
    if (!member.voice?.channel) return deny(interaction, "Seste değil.");
    await member.voice.setChannel(channel);
    return safeReply(interaction, { embeds: [embeds.success("Taşındı", `${user} → ${channel}`)] });
  }

  if (name === "duyuru") {
    const baslik = clip(interaction.options.getString("baslik", true), 256);
    const mesaj = clip(interaction.options.getString("mesaj", true), 4000);
    if (!baslik || !mesaj) return deny(interaction, "Başlık ve mesaj gerekli.");
    const ping = interaction.options.getString("ping") || "none";
    if ((ping === "everyone" || ping === "here") && !isFullAdmin(interaction.user.id)) {
      return deny(interaction, "Toplu etiket sadece tam yetkide.");
    }
    const channel = await interaction.client.channels.fetch(config.channels.announce);
    if (!channel?.isTextBased?.()) return deny(interaction, "Duyuru kanalı yok.");
    const content = ping === "everyone" ? "@everyone" : ping === "here" ? "@here" : undefined;
    const msg = await channel.send({
      content,
      embeds: [embeds.panelEmbed({ title: baslik, description: mesaj })],
      allowedMentions: ping === "none" ? { parse: [] } : { parse: ["everyone"] }
    });
    db.announcements.unshift({ at: Date.now(), by: interaction.user.id, baslik, mesaj, messageId: msg.id });
    db.announcements = db.announcements.slice(0, 50);
    scheduleSave();
    return safeReply(interaction, { embeds: [embeds.success("Duyuru", `${channel}`)], ephemeral: true });
  }

  if (name === "duyurular") {
    const lines = (db.announcements || [])
      .slice(0, 10)
      .map((a, i) => `**${i + 1}.** ${a.baslik} — <@${a.by}>`);
    return safeReply(interaction, {
      embeds: [embeds.panelEmbed({ title: "Duyurular", description: lines.join("\n") || "Yok" })],
      ephemeral: true
    });
  }

  if (name === "panel") {
    const tur = interaction.options.getString("tur", true);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const labels = {
      ticket: "Destek paneli",
      kayit: "Kayıt paneli",
      oda: "Özel oda paneli",
      yardim: "Yardım paneli",
      site: "Site paneli",
      youtube: "YouTube paneli",
      x: "X paneli"
    };
    let sent = false;
    if (tur === "ticket") sent = await sendTicketPanel(interaction.channel);
    if (tur === "kayit") sent = await sendRegistrationPanel(interaction.channel);
    if (tur === "oda") sent = await sendPrivateRoomPanel(interaction.channel);
    if (tur === "yardim") sent = await sendHelpPanel(interaction.channel);
    if (tur === "site" || tur === "youtube" || tur === "x") sent = await sendLinkPanel(interaction.channel, tur);
    if (!sent) {
      return interaction.editReply({
        embeds: [embeds.warn("Panel yok", "Bu bağlantı kayıtlı değil.")]
      });
    }
    return interaction.editReply({
      embeds: [
        embeds.success("Panel kuruldu", `${labels[tur] || tur} bu kanala gönderildi.`)
      ]
    });
  }

  if (name === "kayit-rol-ekle") {
    const picked = interaction.options.getRole("rol", true);
    await interaction.guild.channels.fetch().catch(() => null);
    const role = interaction.guild.roles.cache.get(picked.id) || (await interaction.guild.roles.fetch(picked.id).catch(() => null));
    if (!role) return deny(interaction, "Rol bulunamadı.");
    if (roleIsDangerous(role)) return deny(interaction, "Yetkili rolü kayıt menüsüne konmaz.");
    if (!canRegisterRole(interaction.member, role)) {
      return deny(interaction, "Bu rol senin ve botun en yüksek rolünden aşağıda olmalı.");
    }
    const etiket = clip(interaction.options.getString("etiket", true), 80);
    if (!etiket) return deny(interaction, "Etiket boş olamaz.");
    const roles = db.registration.roles || [];
    if (roles.some((r) => r.roleId === role.id)) return deny(interaction, "Bu rol zaten listede.");
    if (roles.length >= 100) return deny(interaction, "Kayıt listesi dolu.");
    roles.push({
      roleId: role.id,
      label: etiket,
      group: clip(interaction.options.getString("grup") || "", 40) || null,
      description: clip(interaction.options.getString("aciklama") || "", 90)
    });
    return setRegistrationRoles(interaction, roles);
  }

  if (name === "kayit-rol-liste") {
    const roles = db.registration.roles || [];
    const text = roles.map((r, i) => `**${i + 1}.** ${r.label} → <@&${r.roleId}>`).join("\n") || "Boş";
    return safeReply(interaction, { embeds: [embeds.info("Kayıt rolleri", text)], ephemeral: true });
  }

  if (name === "kayit-rol-temizle") {
    if (!hasFullPower(interaction.member)) return deny(interaction, "Tam yetki gerekir.");
    return setRegistrationRoles(interaction, []);
  }

  if (name === "ticket-ekle") {
    return addUserToTicket(interaction, interaction.options.getUser("uye", true));
  }

  if (name === "kufur-sifirla") {
    const user = interaction.options.getUser("uye", true);
    if (isFullAdmin(user.id)) return deny(interaction, "Bu kullanıcı korumalı.");
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (member && !canPunish(interaction.member, member)) return deny(interaction, "Bu üyeye işlem yapamazsın.");
    resetSwears(user.id);
    return safeReply(interaction, { embeds: [embeds.success("Küfür hakkı sıfırlandı", `${user}`)] });
  }

  if (name === "ses-kayit") {
    if (!hasFullPower(interaction.member)) return deny(interaction, "Üst yetki gerekir.");
    const islem = interaction.options.getString("islem", true);
    if (islem === "list") {
      const list = listRecordings();
      return safeReply(interaction, {
        embeds: [embeds.info("Kayıtlar", list.map((id) => `<@${id}>`).join("\n") || "Yok")],
        ephemeral: true
      });
    }
    const user = interaction.options.getUser("uye");
    if (!user) return deny(interaction, "Üye seç.");
    if (user.bot) return deny(interaction, "Bot kaydedilemez.");
    if (islem === "start") {
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) return deny(interaction, "Üye sunucuda yok.");
      if (!member.voice?.channelId || String(member.voice.channelId) !== String(config.voiceChannelId)) {
        return deny(interaction, "Üye botun bulunduğu ses kanalında değil.");
      }
      const noticed = await announceRecordingNotice(
        interaction.client,
        `Ses kaydı başladı: ${user}. Bu kanaldaki konuşma kaydediliyor. Kayıt bitince ayrıca duyurulur.`,
        user.id
      );
      if (!noticed) return deny(interaction, "Kayıt duyurusu ses kanalına yazılamadı. Kayıt başlatılmadı.");
      try {
        await startRecording(interaction.client, user.id, user.tag);
      } catch (err) {
        await announceRecordingNotice(interaction.client, `Ses kaydı başlamadı: ${user}.`, user.id);
        return deny(interaction, err.message || "Kayıt başlatılamadı.");
      }
      return safeReply(interaction, { embeds: [embeds.warn("Kayıt", `${user} · kanalda duyuruldu`)], ephemeral: true });
    }
    try {
      const result = await stopRecording(interaction.client, user.id);
      await announceRecordingNotice(interaction.client, `Ses kaydı durdu: ${user}.`, user.id);
      return safeReply(interaction, {
        embeds: [embeds.success("Durdu", `${user} · ${result.durationSec}s · \`${result.fileName}\``)],
        ephemeral: true
      });
    } catch (err) {
      return deny(interaction, err.message || "Aktif kayıt yok.");
    }
  }

  if (name === "ses-yenile") {
    await joinHomeVoice(interaction.client);
    return safeReply(interaction, {
      embeds: [embeds.success("Ses", `<#${config.voiceChannelId}>`)],
      ephemeral: true
    });
  }

  if (name === "bot-durum") {
    const st = getStatus();
    return safeReply(interaction, {
      embeds: [
        embeds.info(
          "Durum",
          `Ping **${interaction.client.ws.ping}ms**\nUptime **${Math.floor(st.uptimeMs / 60000)} dk**\nOnarım **${st.restarts || 0}**\nHata: ${st.lastError || "yok"}`
        )
      ],
      ephemeral: true
    });
  }

  if (name === "otorol-tara") {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const r = await scanGuild(interaction.client);
    return interaction.editReply({
      embeds: [embeds.success("Tarama", `${r.scanned} tarandı · ${r.given} rol`)]
    });
  }

  if (name === "turnuva-kurallar") {
    if (!assertStaffCtx(interaction)) {
      if (!canUseBot(interaction.member)) return deny(interaction, "Yetkin yok.");
      return deny(interaction, `Komutları <#${config.channels.staffCommands}> odasında kullan.`);
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const ch =
      interaction.options.getChannel("kanal") ||
      (await interaction.client.channels.fetch(config.tournament.rulesChannelId).catch(() => null));
    if (!ch?.isTextBased?.()) {
      return interaction.editReply({ content: "Geçerli bir metin kanalı seç." });
    }
    await sendValorantRules(interaction.client, ch.id);
    return interaction.editReply({
      embeds: [
        embeds.success("Kurallar gönderildi", `<#${ch.id}>`)
      ]
    });
  }

  if (name === "kurulum") {
    if (!isFullAdmin(interaction.user.id)) return deny(interaction);
    return safeReply(interaction, {
      embeds: [
        embeds.panelEmbed({
          title: "Kurulum",
          description: [
            `Ses <#${config.voiceChannelId}>`,
            `Komut <#${config.channels.staffCommands}>`,
            `Duyuru <#${config.channels.announce}>`,
            `Staff <@&${config.roles.staff}> · Oto <@&${config.roles.auto}>`,
            "Paneller: `/panel`"
          ].join("\n")
        })
      ],
      ephemeral: true
    });
  }

  return deny(interaction, "Bilinmeyen komut.");
}

module.exports = { commandData, handleCommand, helpEmbed };
