const {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const config = require("../config");
const { panelEmbed, section, decorate } = require("../utils/embeds");
const { canUseBot } = require("../utils/permissions");
const { shape } = require("../utils/logger");

const HELP_SELECT = "help:category";

function helpMainEmbed() {
  return panelEmbed({
    title: "Yardım",
    description: [
      "Kategori seç. Yetkili komutları sadece yetkili kanalında çalışır.",
      "",
      `Komut odası: <#${config.channels.staffCommands}>`,
      `Küfür hakkı: ${config.swearLimit}`
    ].join("\n"),
    fields: [
      { name: "Destek", value: "Talep, başvuru, özel oda", inline: true },
      { name: "Güvenlik", value: "Küfür filtresi, anti-nuke", inline: true },
      { name: "Topluluk", value: "Seviye, duyuru, kayıt", inline: true }
    ]
  });
}

function helpSelectRow(includeStaff = true) {
  const options = [
    { label: "Moderasyon", value: "mod", description: "Ban, kick, timeout, uyarı" },
    { label: "Destek ve oda", value: "ticket", description: "Talep, başvuru, ses odası" },
    { label: "Topluluk", value: "community", description: "Seviye, duyuru, kayıt" },
    { label: "Güvenlik", value: "security", description: "Küfür limiti, koruma" }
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
      new ButtonBuilder().setCustomId("help:refresh").setLabel("Yenile").setStyle(ButtonStyle.Secondary)
    )
  );
  return rows;
}

function categoryEmbed(key) {
  const maps = {
    mod: {
      title: "Moderasyon",
      body: [
        section("Ceza", [
          "`/ban` — Kalıcı ban",
          "`/kick` — Sunucudan at",
          "`/timeout` — Süreli susturma",
          "`/timeout-kaldir` — Susturmayı kaldır",
          "`/unban` — Ban kaldır (ID ile)"
        ]),
        "",
        section("Uyarı & Temizlik", [
          "`/uyar` · `/uyarilar` · `/uyari-sil`",
          "`/temizle` — Toplu mesaj sil (1–100)"
        ]),
        "",
        section("Kanal & Üye", [
          "`/kilitle` · `/kilit-ac` · `/slowmode`",
          "`/nick` · `/rol-ver` · `/rol-al`",
          "`/oda-ac` · `/oda-sil`",
          "`/ses-at` · `/ses-tasi`"
        ])
      ].join("\n")
    },
    ticket: {
      title: "Destek ve oda",
      body: [
        section("Destek paneli", [
          "Menüden tür seç → özel kanal açılır",
          "**Genel Destek** — yardım & sorun",
          "**Şikayet** — kullanıcı / ihlal bildirimi",
          "**Diğer** — kalan konular",
          "**Yetkili Başvurusu** — yeşil buton"
        ]),
        "",
        section("Ticket içi (yetkili)", [
          "**Üstlen** — ticketi claimle",
          "**Üye Ekle** — `/ticket-ekle` ile davet",
          "**Sınırsız** — slowmode kaldır",
          "**Geçmiş** — transcript kaydet",
          "**Kapat** — kanalı sil (5 sn)"
        ]),
        "",
        section("Özel ses odası", [
          "**Oda Oluştur** — kişisel ses kanalı",
          "**Odamı Sil** — kendi odanı kapat",
          "`/oda-ekle` — arkadaşını odaya al"
        ])
      ].join("\n")
    },
    community: {
      title: "Topluluk",
      body: [
        section("Seviye", [
          "`/seviye` — XP ve seviye bilgisi",
          "`/siralama` — liderlik tablosu",
          "Mesaj yazarak XP kazanırsın (cooldown var)"
        ]),
        "",
        section("Duyuru (yetkili)", [
          "`/duyuru` — duyuru kanalına gönder",
          "`/duyurular` — geçmiş duyurular"
        ]),
        "",
        section("Kayıt paneli", [
          "Menüden kayıt rolünü seç",
          "Yanlış rol için yetkiliye ticket aç",
          "Yetkili: `/kayit-rol-ekle` ile rol tanımla"
        ])
      ].join("\n")
    },
    security: {
      title: "Güvenlik",
      body: [
        section("Küfür filtresi", [
          `Herkesin **${config.swearLimit} hak** vardır`,
          "Aşımda mesaj silinir + timeout",
          "Kaçırma denemeleri (a...mk vb.) engellenir",
          "`/kufur-bilgi` — kalan hakkını gör"
        ]),
        "",
        section("Koruma", [
          "Anti-nuke: toplu ban/kick/kanal silme",
          "Otomatik rol: yeni üyelere üye rolü",
          "Tüm işlemler log kanallarına düşer"
        ]),
        "",
        section("Log kanalları", [
          `Bot: <#${config.channels.botLog}>`,
          `Admin: <#${config.channels.adminLog}>`,
          `Ses: <#${config.channels.voiceLog}>`,
          `Sistem: <#${config.channels.systemLog}>`
        ])
      ].join("\n")
    },
    staff: {
      title: "Yetkili",
      body: [
        `Komutlar **yalnızca** <#${config.channels.staffCommands}> kanalında kullanılır.`,
        "",
        section("Panel kurulum", [
          "`/panel tur:ticket` — destek paneli",
          "`/panel tur:kayit` — kayıt paneli",
          "`/panel tur:oda` — özel oda paneli",
          "`/panel tur:yardim` — bu rehber paneli"
        ]),
        "",
        section("Ek yetkili", [
          "`/kufur-sifirla` · `/otorol-tara`",
          "`/ses-kayit` · `/ses-yenile` · `/bot-durum`",
          "`/kurulum` — yapımcı özet"
        ]),
        "",
        "*Üst yetki rolleri tam moderasyon + ses kaydı kullanabilir.*"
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
  return channel.send({
    ...decorate(helpMainEmbed(), "help"),
    components: helpComponents(true)
  });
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
    await interaction.update({
      ...decorate(helpMainEmbed(), "help"),
      components: helpComponents(true)
    });
    return true;
  }

  return false;
}

module.exports = {
  helpMainEmbed,
  helpComponents,
  helpSelectRow,
  categoryEmbed,
  sendHelpPanel,
  handleHelpInteraction,
  HELP_SELECT
};
