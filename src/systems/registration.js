const {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const config = require("../config");
const { db, scheduleSave } = require("../db");
const { panelEmbed, success, section, LINE } = require("../utils/embeds");
const { adminLog, botLog } = require("../utils/logger");
const { canUseBot, hasFullPower } = require("../utils/permissions");

function registrationComponents() {
  const roles = db.registration.roles || [];
  if (!roles.length) {
    return [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("reg:noop")
          .setLabel("Kayıt rolleri henüz ayarlanmadı")
          .setStyle(ButtonStyle.Secondary)
          .setEmoji("⚙️")
          .setDisabled(true)
      )
    ];
  }

  const chunks = [];
  for (let i = 0; i < roles.length; i += 25) chunks.push(roles.slice(i, i + 25));

  return chunks.slice(0, 4).map((chunk, idx) =>
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`reg:pick:${idx}`)
        .setPlaceholder(idx === 0 ? "📝 Kayıt rolünü seç…" : `📝 Kayıt rolleri (${idx + 1})`)
        .setMinValues(1)
        .setMaxValues(1)
        .addOptions(
          chunk.map((r) => ({
            label: r.label.slice(0, 100),
            value: r.roleId,
            description: (r.description || "Kayıt rolü").slice(0, 100),
            emoji: "🏷️"
          }))
        )
    )
  );
}

function registrationPanelEmbed() {
  const roleCount = (db.registration.roles || []).length;
  return panelEmbed({
    title: "📝 Sunucu Kayıt Paneli",
    subtitle: "Hoş geldin — topluluğa katıl",
    description: [
      "Sunucuda tam erişim ve doğru kanallar için **kayıt rolünü** seç.",
      "",
      section("Adımlar", [
        "Aşağıdaki menüden sana uygun rolü seç",
        "Rol otomatik verilir",
        "Yanlış seçim yaptıysan yetkiliye ticket aç"
      ]),
      "",
      section("Yetkili olmak ister misin?", [
        "Ticket panelinde **Yetkili Başvurusu** butonunu kullan",
        "Başvurunu ciddi ve eksiksiz yaz"
      ]),
      "",
      roleCount > 0
        ? `**Tanımlı kayıt rolü:** \`${roleCount}\` adet`
        : "*Yetkili henüz kayıt rollerini tanımlamadı.*"
    ].join("\n"),
    fields: [
      { name: "✅ Otomatik", value: "Üye rolü de verilir", inline: true },
      { name: "🎫 Destek", value: "Ticket paneli", inline: true },
      { name: "📋 Grup", value: "Aynı grupta tek rol", inline: true }
    ],
    footerLine: `\n${LINE}\n*Kayıt sonrası kuralları okuduğunu kabul etmiş sayılırsın.*`
  });
}

async function sendRegistrationPanel(channel) {
  const msg = await channel.send({
    embeds: [registrationPanelEmbed()],
    components: registrationComponents()
  });
  db.registration.channelId = channel.id;
  db.registration.messageId = msg.id;
  scheduleSave();
  return msg;
}

async function setRegistrationRoles(interaction, roleEntries) {
  if (!hasFullPower(interaction.member) && !canUseBot(interaction.member)) {
    return interaction.reply({ content: "Yetkin yok.", ephemeral: true });
  }
  db.registration.roles = roleEntries;
  scheduleSave();

  if (db.registration.channelId && db.registration.messageId) {
    try {
      const ch = await interaction.client.channels.fetch(db.registration.channelId);
      const msg = await ch.messages.fetch(db.registration.messageId);
      await msg.edit({
        embeds: [registrationPanelEmbed()],
        components: registrationComponents()
      });
    } catch {
      /* ignore */
    }
  }

  await adminLog(interaction.client, "Kayıt rolleri", `${interaction.user} · ${roleEntries.length} rol`);
  return interaction.reply({
    embeds: [success("Kayıt paneli güncellendi", `${roleEntries.length} rol menüye eklendi.`)],
    ephemeral: true
  });
}

async function handleRegistrationSelect(interaction) {
  if (!interaction.customId.startsWith("reg:pick:")) return false;

  const roleId = interaction.values[0];
  const entry = (db.registration.roles || []).find((r) => r.roleId === roleId);
  if (!entry) {
    await interaction.reply({ content: "Rol bulunamadı.", ephemeral: true });
    return true;
  }

  const member = interaction.member;
  if (entry.group) {
    for (const r of db.registration.roles) {
      if (r.group === entry.group && r.roleId !== roleId && member.roles.cache.has(r.roleId)) {
        await member.roles.remove(r.roleId).catch(() => null);
      }
    }
  }

  await member.roles.add(roleId, "Kayıt paneli");
  if (!member.roles.cache.has(config.roles.auto)) {
    await member.roles.add(config.roles.auto, "Kayıt üye rolü").catch(() => null);
  }

  await botLog(interaction.client, "Kayıt tamamlandı", `${member} → <@&${roleId}>`);

  await interaction.reply({
    embeds: [
      success(
        "Kayıt başarılı",
        [
          `Rolün verildi: <@&${roleId}>`,
          "",
          "Sunucumuza hoş geldin. İyi eğlenceler."
        ].join("\n")
      )
    ],
    ephemeral: true
  });
  return true;
}

module.exports = {
  sendRegistrationPanel,
  setRegistrationRoles,
  handleRegistrationSelect,
  registrationComponents
};
