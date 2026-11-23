const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require("discord.js");
const config = require("../config");
const { db, scheduleSave } = require("../db");
const { panelEmbed } = require("../utils/embeds");
const { text, sep, withBanner, withThumb, bannerFiles, ContainerBuilder } = require("../utils/panels");
const { buttonEmoji } = require("../utils/emoji");
const { adminLog, botLog, shape } = require("../utils/logger");

const BOOK_EMOJI = "📖";
const RULES_TITLE = "Valorant turnuva kuralları";

function rulesEmbed() {
  return panelEmbed({
    title: RULES_TITLE,
    fields: [
      {
        name: "1. Genel Kurallar",
        value: [
          "• Tüm katılımcılar turnuva kurallarına uymak zorundadır.",
          "• Küfür, hakaret, tehdit ve ayrımcılık yasaktır.",
          "• Organizasyon ve hakem kararlarına saygı gösterilmelidir.",
          "• Turnuva boyunca sportmenliğe aykırı davranışlardan kaçınılmalıdır."
        ].join("\n")
      },
      {
        name: "2. Takım Turnuvası",
        value: [
          "• Takımlar 5 as oyuncudan oluşmalıdır. Yedekler organizasyon sınırında.",
          "• Kayıtlı olmayan oyuncular oynatılamaz.",
          "• Bir oyuncu aynı turnuvada birden fazla takımda yer alamaz.",
          "• Kaptanlar maç saatlerini takip eder.",
          "• Maç saatinden 10 dk içinde hazır olmayan takım hükmen mağlup sayılabilir."
        ].join("\n")
      },
      {
        name: "3. Bireysel Turnuva",
        value: [
          "• Her oyuncu kendi hesabıyla katılmalıdır.",
          "• Başkasının hesabını kullanmak yasaktır.",
          "• Belirtilen saatlerde maça katılınmalıdır.",
          "• Anlaşmalı maç / sonuç manipülasyonu yasaktır."
        ].join("\n")
      },
      {
        name: "4. Hile ve Yasaklar",
        value: [
          "• Hile, makro ve üçüncü taraf avantaj yazılımları yasaktır.",
          "• Maç sonucunu anlaşmalı belirlemek yasaktır.",
          "• Rakibin yayınını izleyerek bilgi edinmek yasaktır.",
          "• İhlalde diskalifiye uygulanabilir."
        ].join("\n")
      },
      {
        name: "5. Teknik Sorunlar",
        value: [
          "• İnternet/PC sorunları otomatik rematch sağlamaz.",
          "• Sorunlar derhâl yetkililere bildirilmelidir.",
          "• Rematch kararını yalnızca organizasyon verir."
        ].join("\n")
      },
      {
        name: "6. İtiraz ve Sonuçlar",
        value: [
          "• İtirazlar maçtan sonra en geç 10 dk içinde iletilmelidir.",
          "• Mümkünse ekran görüntüsü veya video kanıtı sunulmalıdır.",
          "• Sonuçlar organizasyonun belirlediği şekilde bildirilmelidir."
        ].join("\n")
      },
      {
        name: "7. Ödüller",
        value: [
          "• Ödüller turnuva öncesinde açıklanır.",
          "• Hile/kural ihlali tespit edilenlerin ödülleri iptal edilebilir."
        ].join("\n")
      },
      {
      name: "Organizasyon",
      value: "Creep E-Spor ve Dijital Sporlar Derneği"
    }
  ]
  });
}

function acceptButtonRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("tournament:accept")
      .setLabel("Kabul ediyorum")
      .setEmoji(buttonEmoji("success"))
      .setStyle(ButtonStyle.Success)
  );
}

function isBookReaction(reaction) {
  const e = reaction.emoji;
  if (!e) return false;
  if (e.name === BOOK_EMOJI || e.toString() === BOOK_EMOJI) return true;
  if (e.id && e.name === "book") return true;
  return false;
}

function isTournamentRulesMessage(messageId) {
  const t = db.tournament || {};
  if (t.rulesMessageId && String(t.rulesMessageId) === String(messageId)) return true;
  if (Array.isArray(t.rulesMessageIds)) {
    return t.rulesMessageIds.some((id) => String(id) === String(messageId));
  }
  return false;
}

async function grantParticipant(member) {
  const roleId = config.tournament.participantRoleId;
  if (member.roles.cache.has(roleId)) return { already: true };
  await member.roles.add(roleId, "Valorant turnuva kuralları kabul");
  return { already: false };
}

async function sendValorantRules(client, channelId = config.tournament.rulesChannelId) {
  const channel = await client.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased?.()) {
    throw new Error("Turnuva kanalı bulunamadı: " + channelId);
  }

  const embed = rulesEmbed();
  const chunks = [];
  let current = "";
  for (const field of embed.data.fields || []) {
    const block = `**${field.name}**\n${field.value}`;
    if (current && current.length + block.length > 3500) {
      chunks.push(current);
      current = block;
    } else {
      current = current ? `${current}\n\n${block}` : block;
    }
  }
  if (current) chunks.push(current);
  const container = new ContainerBuilder().setAccentColor(config.brand.accent);
  withBanner(container, "tournament");
  withThumb(container, `## ${RULES_TITLE}`);
  container.addSeparatorComponents(sep());
  for (const chunk of chunks) container.addTextDisplayComponents(text(chunk));
  container.addActionRowComponents(acceptButtonRow());
  const msg = await channel.send({
    components: [container],
    files: bannerFiles("tournament"),
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] }
  });

  try {
    await msg.react(BOOK_EMOJI);
  } catch (err) {
    console.error("[tournament] react failed:", err.message);
  }

  if (!db.tournament) db.tournament = {};
  db.tournament.rulesChannelId = channel.id;
  db.tournament.rulesMessageId = msg.id;
  if (!Array.isArray(db.tournament.rulesMessageIds)) db.tournament.rulesMessageIds = [];
  if (!db.tournament.rulesMessageIds.includes(msg.id)) {
    db.tournament.rulesMessageIds.push(msg.id);
    db.tournament.rulesMessageIds = db.tournament.rulesMessageIds.slice(-20);
  }
  scheduleSave();

  await botLog(client, "Turnuva kuralları", `Gönderildi: <#${channel.id}> · ${msg.id}`);
  return msg;
}

async function handleTournamentAccept(member) {
  if (!member || member.user.bot) return null;
  if (member.guild.id !== config.guildId) return null;
  const result = await grantParticipant(member);
  await adminLog(
    member.client,
    "Turnuva katılımcı",
    `${member.user.tag} → <@&${config.tournament.participantRoleId}>${result.already ? " (zaten vardı)" : ""}`
  );
  return result;
}

async function handleTournamentReaction(reaction, user) {
  if (user.bot) return;
  try {
    if (reaction.partial) await reaction.fetch();
    if (reaction.message?.partial) await reaction.message.fetch();
  } catch {
    return;
  }

  const message = reaction.message;
  if (!message.guild || message.guild.id !== config.guildId) return;
  if (String(message.channelId) !== String(config.tournament.rulesChannelId)) return;
  if (!isTournamentRulesMessage(message.id)) return;
  if (!isBookReaction(reaction)) return;

  const member = await message.guild.members.fetch(user.id).catch(() => null);
  if (!member) return;

  await handleTournamentAccept(member);
}

async function handleTournamentButton(interaction) {
  if (interaction.customId !== "tournament:accept") return false;
  if (!isTournamentRulesMessage(interaction.message.id)) {
    await interaction.reply(shape({ content: "Bu mesaj aktif turnuva kaydı değil.", ephemeral: true }));
    return true;
  }

  const result = await handleTournamentAccept(interaction.member);
  if (result?.already) {
    await interaction.reply(
      shape({
        content: `Katılımcı rolün zaten var: <@&${config.tournament.participantRoleId}>`,
        ephemeral: true
      })
    );
  } else {
    await interaction.reply(
      shape({
        content: `Rol verildi: <@&${config.tournament.participantRoleId}>`,
        ephemeral: true
      })
    );
  }
  return true;
}

module.exports = {
  BOOK_EMOJI,
  rulesEmbed,
  sendValorantRules,
  handleTournamentReaction,
  handleTournamentButton,
  grantParticipant
};
