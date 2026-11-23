const {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const { MessageFlags } = require("discord.js");
const config = require("../config");
const { panelEmbed } = require("../utils/embeds");
const { buildPanel } = require("../utils/panels");
const { canUseBot } = require("../utils/permissions");
const { shape } = require("../utils/logger");

const HELP_SELECT = "help:category";

function helpMainEmbed() {
  return panelEmbed({
    title: "Yardım",
    description: `Kategori seç.\nKomut odası: <#${config.channels.staffCommands}>\nKüfür hakkı: ${config.swearLimit}`
  });
}

function helpPanelPayload(ephemeral = false) {
  return buildPanel({
    title: "Yardım",
    sections: [
      "Kategori seç.",
      `📌 Komut odası: <#${config.channels.staffCommands}>`,
      `🚫 Küfür hakkı: ${config.swearLimit}`
    ],
    footer: "Creep E-Spor",
    banner: "help",
    rows: helpComponents(true),
    ephemeral
  });
}

function helpSelectRow(includeStaff = true) {
  const options = [
    { label: "Moderasyon", value: "mod", description: "Ban, kick, timeout, uyarı", emoji: "🛡️" },
    { label: "Destek ve oda", value: "ticket", description: "Talep, başvuru, ses odası", emoji: "🎫" },
    { label: "Topluluk", value: "community", description: "Seviye, duyuru, kayıt", emoji: "🏆" },
    { label: "Güvenlik", value: "security", description: "Küfür limiti, koruma", emoji: "🚫" }
  ];
  if (includeStaff) {
    options.push({ label: "Yetkili", value: "staff", description: "Panel ve ek komutlar" });
  }
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId(HELP_SELECT).setPlaceholder("Kategori seç").addOptions(options)
  );
}

function helpComponents(includeStaff = true) {
  const rows = [helpSelectRow(includeStaff)];
  rows.push(
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("help:refresh").setLabel("Yenile").setEmoji("🔄").setStyle(ButtonStyle.Secondary)
    )
  );
  return rows;
}

function categoryEmbed(key) {
  const maps = {
    mod: {
      title: "Moderasyon",
      body: [
        "`/ban` `/kick` `/timeout` `/timeout-kaldir` `/unban`",
        "`/uyar` `/uyarilar` `/uyari-sil` `/temizle`",
        "`/kilitle` `/kilit-ac` `/slowmode` `/nick`",
        "`/rol-ver` `/rol-al` `/oda-ac` `/oda-sil`",
        "`/ses-at` `/ses-tasi`"
      ].join("\n")
    },
    ticket: {
      title: "Destek ve oda",
      body: [
        "Destek Talebi, Onaylı Rol, Rank Doğrula, Mod Başvuru.",
        "Talep içinde devral, kapat, üye ekle.",
        "`/oda-ekle` özel odaya üye alır."
      ].join("\n")
    },
    community: {
      title: "Topluluk",
      body: [
        "`/seviye` `/siralama`",
        "`/duyuru` `/duyurular`",
        "Kayıt rolü menüden seçilir."
      ].join("\n")
    },
    security: {
      title: "Güvenlik",
      body: [
        `Küfür hakkı: ${config.swearLimit}. Aşımda mesaj silinir.`,
        "`/kufur-bilgi`",
        `Log: <#${config.channels.adminLog}>`
      ].join("\n")
    },
    staff: {
      title: "Yetkili",
      body: [
        `Komutlar <#${config.channels.staffCommands}> kanalında kullanılır.`,
        "`/panel` ticket, kayit, oda, yardim",
        "`/kufur-sifirla` `/otorol-tara` `/bot-durum`"
      ].join("\n")
    }
  };
  const c = maps[key] || maps.mod;
  return panelEmbed({
    title: c.title,
    description: c.body,
    color: config.brand.info
  });
}

async function sendHelpPanel(channel) {
  return channel.send(helpPanelPayload(false));
}

async function handleHelpInteraction(interaction) {
  if (interaction.isStringSelectMenu() && interaction.customId === HELP_SELECT) {
    const key = interaction.values[0];
    if (key === "staff" && !canUseBot(interaction.member)) {
      return interaction.reply(
        shape({
          embeds: [
            panelEmbed({
              title: "Yetkili",
              description: "Bu bölüm yetkililere açık.",
              color: config.brand.warn
            })
          ],
          ephemeral: true
        })
      );
    }
    return interaction.reply(shape({ embeds: [categoryEmbed(key)], ephemeral: true }));
  }

  if (interaction.isButton() && interaction.customId === "help:refresh") {
    const ephemeral = Boolean(interaction.message?.flags?.has?.(MessageFlags.Ephemeral));
    await interaction.update(helpPanelPayload(ephemeral));
    return true;
  }

  return false;
}

module.exports = {
  helpMainEmbed,
  helpPanelPayload,
  helpComponents,
  helpSelectRow,
  categoryEmbed,
  sendHelpPanel,
  handleHelpInteraction,
  HELP_SELECT
};
