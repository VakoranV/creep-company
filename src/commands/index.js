const { SlashCommandBuilder, ChannelType } = require("discord.js");
const config = require("../config");
const { db, scheduleSave } = require("../db");
const embeds = require("../utils/embeds");
const {
  canUseBot,
  hasFullPower,
  isOwner,
  isFullAdmin,
  isStaffCommandChannel,
  isProtectedTarget
} = require("../utils/permissions");
const { adminLog, botLog, safeReply } = require("../utils/logger");
const { remaining, resetSwears, getSwearCount } = require("../utils/swearFilter");
const { getUser, rankOf, xpForLevel } = require("../systems/levels");
const { sendTicketPanel, addUserToTicket } = require("../systems/tickets");
const { sendPrivateRoomPanel, addToRoom } = require("../systems/privateRooms");
const { sendRegistrationPanel, setRegistrationRoles } = require("../systems/registration");
const { sendHelpPanel, helpMainEmbed, helpComponents, categoryEmbed } = require("../systems/help");
const { sendValorantRules } = require("../systems/tournament");
const { startRecording, stopRecording, listRecordings, joinHomeVoice } = require("../systems/voice");
const { getStatus } = require("../systems/health");
const { scanGuild } = require("../systems/autoRole");

function deny(interaction, msg) {
  return safeReply(interaction, { content: msg || "Bu komutu kullanamazsın.", ephemeral: true });
}

function assertStaffCtx(interaction) {
  if (isFullAdmin(interaction.user.id)) return true;
  if (!canUseBot(interaction.member)) return false;
  return isStaffCommandChannel(interaction.channelId, interaction.user.id);
}

function blockProtected(interaction, targetUser) {
  if (!targetUser) return false;
  if (isFullAdmin(targetUser.id)) {
    deny(interaction, "Bu kullanıcı botta korumalı — işlem yapılamaz.");
    return true;
  }
  return false;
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
        { name: "Yardım", value: "yardim" }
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
    .setName("turnuva-kurallar")
    .setDescription("Valorant turnuva kurallarını kanala gönder")
    .addChannelOption((o) =>
      o
        .setName("kanal")
        .setDescription("Hedef kanal (boş = turnuva kanalı)")
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
    )
].map((c) => c.toJSON());

function helpEmbed() {
  return helpMainEmbed();
}

function helpReplyComponents() {
  return helpComponents(true);
}

async function handleCommand(interaction) {
  const name = interaction.commandName;

  if (name === "yardim" || name === "help") {
    return safeReply(interaction, {
      embeds: [helpEmbed()],
      components: helpReplyComponents(),
      ephemeral: true
    });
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

  if (name === "ban") {
    const user = interaction.options.getUser("uye", true);
    if (blockProtected(interaction, user)) return;
    const reason = interaction.options.getString("sebep") || "Sebep yok";
    const days = interaction.options.getInteger("mesaj_sil_gun") || 0;
    await interaction.guild.members.ban(user.id, { reason, deleteMessageSeconds: days * 86400 });
    await adminLog(interaction.client, "Ban", `${user} — ${interaction.user}\n${reason}`);
    return safeReply(interaction, { embeds: [embeds.danger("Ban", `${user}`)] });
  }

  if (name === "unban") {
    const id = interaction.options.getString("kullanici_id", true);
    await interaction.guild.members.unban(id);
    return safeReply(interaction, { embeds: [embeds.success("Unban", `\`${id}\``)] });
  }

  if (name === "kick") {
    const user = interaction.options.getUser("uye", true);
    if (blockProtected(interaction, user)) return;
    const reason = interaction.options.getString("sebep") || "Kick";
    const member = await interaction.guild.members.fetch(user.id);
    await member.kick(reason);
    await adminLog(interaction.client, "Kick", `${user} — ${interaction.user}`);
    return safeReply(interaction, { embeds: [embeds.warn("Kick", `${user}`)] });
  }

  if (name === "timeout") {
    const user = interaction.options.getUser("uye", true);
    if (blockProtected(interaction, user)) return;
    const minutes = interaction.options.getInteger("dakika", true);
    const member = await interaction.guild.members.fetch(user.id);
    await member.timeout(minutes * 60_000, interaction.options.getString("sebep") || "Timeout");
    return safeReply(interaction, { embeds: [embeds.warn("Timeout", `${user} · ${minutes}dk`)] });
  }

  if (name === "timeout-kaldir") {
    const user = interaction.options.getUser("uye", true);
    const member = await interaction.guild.members.fetch(user.id);
    await member.timeout(null);
    return safeReply(interaction, { embeds: [embeds.success("Timeout kalktı", `${user}`)] });
  }

  if (name === "uyar") {
    const user = interaction.options.getUser("uye", true);
    const reason = interaction.options.getString("sebep", true);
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
    db.warnings[user.id] = [];
    scheduleSave();
    return safeReply(interaction, { embeds: [embeds.success("Temiz", `${user}`)] });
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
    const channel = interaction.options.getChannel("kanal") || interaction.channel;
    const lock = name === "kilitle";
    await channel.permissionOverwrites.edit(interaction.guild.id, { SendMessages: lock ? false : null });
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
    const nick = interaction.options.getString("isim", true).slice(0, 32);
    const member = await interaction.guild.members.fetch(user.id);
    await member.setNickname(nick);
    return safeReply(interaction, { embeds: [embeds.success("Nick", `${user} → ${nick}`)] });
  }

  if (name === "rol-ver" || name === "rol-al") {
    const user = interaction.options.getUser("uye", true);
    const role = interaction.options.getRole("rol", true);
    const member = await interaction.guild.members.fetch(user.id);
    if (name === "rol-ver") await member.roles.add(role);
    else await member.roles.remove(role);
    await adminLog(interaction.client, name, `${user} ↔ ${role}`);
    return safeReply(interaction, { embeds: [embeds.success("Rol", `${user} ↔ ${role}`)] });
  }

  if (name === "oda-sil") {
    const channel = interaction.options.getChannel("kanal", true);
    const label = `${channel.name}`;
    await channel.delete(`Mod ${interaction.user.tag}`);
    await adminLog(interaction.client, "Kanal silindi", `${label} — ${interaction.user}`);
    return safeReply(interaction, { embeds: [embeds.danger("Silindi", label)], ephemeral: true });
  }

  if (name === "oda-ac") {
    const isim = interaction.options.getString("isim", true);
    const tur = interaction.options.getString("tur", true);
    const ch = await interaction.guild.channels.create({
      name: isim,
      type: tur === "voice" ? ChannelType.GuildVoice : ChannelType.GuildText
    });
    return safeReply(interaction, { embeds: [embeds.success("Açıldı", `${ch}`)] });
  }

  if (name === "ses-at") {
    const user = interaction.options.getUser("uye", true);
    const member = await interaction.guild.members.fetch(user.id);
    if (!member.voice?.channel) return deny(interaction, "Seste değil.");
    await member.voice.disconnect();
    return safeReply(interaction, { embeds: [embeds.warn("Atıldı", `${user}`)] });
  }

  if (name === "ses-tasi") {
    const user = interaction.options.getUser("uye", true);
    const channel = interaction.options.getChannel("kanal", true);
    const member = await interaction.guild.members.fetch(user.id);
    await member.voice.setChannel(channel);
    return safeReply(interaction, { embeds: [embeds.success("Taşındı", `${user} → ${channel}`)] });
  }

  if (name === "duyuru") {
    const baslik = interaction.options.getString("baslik", true);
    const mesaj = interaction.options.getString("mesaj", true);
    const ping = interaction.options.getString("ping") || "none";
    const channel = await interaction.client.channels.fetch(config.channels.announce);
    const content = ping === "everyone" ? "@everyone" : ping === "here" ? "@here" : undefined;
    const msg = await channel.send({
      content,
      embeds: [embeds.panelEmbed({ title: baslik, description: mesaj })]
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
    await interaction.deferReply({ ephemeral: true });
    const labels = {
      ticket: "🎫 Destek paneli",
      kayit: "📝 Kayıt paneli",
      oda: "🔊 Özel oda paneli",
      yardim: "📚 Yardım paneli"
    };
    if (tur === "ticket") await sendTicketPanel(interaction.channel);
    if (tur === "kayit") await sendRegistrationPanel(interaction.channel);
    if (tur === "oda") await sendPrivateRoomPanel(interaction.channel);
    if (tur === "yardim") await sendHelpPanel(interaction.channel);
    return interaction.editReply({
      embeds: [
        embeds.success(
          "Panel kuruldu",
          [
            `**${labels[tur] || tur}** bu kanala gönderildi.`,
            "",
            "› Eski panel mesajını silmen önerilir",
            "› Her panel türü için ayrı kanal kullan"
          ].join("\n")
        )
      ]
    });
  }

  if (name === "kayit-rol-ekle") {
    const role = interaction.options.getRole("rol", true);
    const etiket = interaction.options.getString("etiket", true);
    const roles = db.registration.roles || [];
    roles.push({
      roleId: role.id,
      label: etiket,
      group: interaction.options.getString("grup") || null,
      description: interaction.options.getString("aciklama") || ""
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
    resetSwears(user.id);
    return safeReply(interaction, { embeds: [embeds.success("Sıfırlandı", `${user}`)] });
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
    if (islem === "start") {
      startRecording(interaction.client, user.id, user.tag);
      return safeReply(interaction, { embeds: [embeds.warn("Kayıt", `${user}`)], ephemeral: true });
    }
    const result = stopRecording(interaction.client, user.id);
    return safeReply(interaction, {
      embeds: [embeds.success("Durdu", `${user} · ${result.durationSec}s · \`${result.fileName}\``)],
      ephemeral: true
    });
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
    await interaction.deferReply({ ephemeral: true });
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
    await interaction.deferReply({ ephemeral: true });
    const ch =
      interaction.options.getChannel("kanal") ||
      (await interaction.client.channels.fetch(config.tournament.rulesChannelId).catch(() => null));
    if (!ch?.isTextBased?.()) {
      return interaction.editReply({ content: "Geçerli bir metin kanalı seç." });
    }
    const msg = await sendValorantRules(interaction.client, ch.id);
    return interaction.editReply({
      embeds: [
        embeds.success(
          "Turnuva kuralları gönderildi",
          `<#${ch.id}>\nMesaj: ${msg.url}\n📖 Tıklayan / emojiye basan → <@&${config.tournament.participantRoleId}>`
        )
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

module.exports = { commandData, handleCommand, helpEmbed, categoryEmbed };
