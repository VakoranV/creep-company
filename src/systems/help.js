const {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const config = require("../config");
const { panelEmbed, section, LINE } = require("../utils/embeds");
const { canUseBot } = require("../utils/permissions");

const HELP_SELECT = "help:category";

function helpMainEmbed() {
  return panelEmbed({
    title: "📚 Komut & Sistem Rehberi",
    subtitle: "CREEP Company resmi bot paneli",
    description: [
      "Sunucunun moderasyon, destek ve topluluk sistemlerine buradan ulaşabilirsin.",
      "",
      section("Nasıl kullanılır?", [
        "Aşağıdaki menüden kategori seç",
        "Detaylar sana özel mesaj olarak gelir",
        "Yetkili komutları yalnızca yetkili kanalında çalışır"
      ]),
      "",
      `**Yetkili komut odası:** <#${config.channels.staffCommands}>`,
      `**Küfür hakkı:** \`${config.swearLimit}\` (yapımcı muaf)`
    ].join("\n"),
    fields: [
      {
        name: "🎫 Destek",
        value: "Ticket · Yetkili başvurusu · Özel oda",
        inline: true
      },
      {
        name: "🛡️ Güvenlik",
        value: "Küfür filtresi · Anti-nuke · Loglar",
        inline: true
      },
      {
        name: "📈 Topluluk",
        value: "Seviye · Duyuru · Kayıt",
        inline: true
      }
    ],
    footerLine: `\n${LINE}\n*Sorun yaşarsan ticket aç veya yetkiliye yaz.*`
  });
}

function helpSelectRow(includeStaff = true) {
  const options = [
    {
      label: "Moderasyon",
      value: "mod",
      description: "Ban, kick, timeout, uyarı, kanal",
      emoji: "🛡️"
    },
    {
      label: "Ticket & Özel Oda",
      value: "ticket",
      description: "Destek, başvuru, ses odası",
      emoji: "🎫"
    },
    {
      label: "Topluluk",
      value: "community",
      description: "Seviye, duyuru, kayıt",
      emoji: "📈"
    },
    {
      label: "Güvenlik & Kurallar",
      value: "security",
      description: "Küfür limiti, koruma",
      emoji: "🔒"
    }
  ];
  if (includeStaff) {
    options.push({
      label: "Yetkili Komutları",
      value: "staff",
      description: "Tam yetkili paneli",
      emoji: "👑"
    });
  }
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(HELP_SELECT)
      .setPlaceholder("📂 Kategori seç…")
      .addOptions(options)
  );
}

function helpComponents(includeStaff = true) {
  const rows = [helpSelectRow(includeStaff)];
  rows.push(
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("help:refresh")
        .setLabel("Yenile")
        .setStyle(ButtonStyle.Secondary)
        .setEmoji("🔄")
    )
  );
  return rows;
}

function categoryEmbed(key) {
  const maps = {
    mod: {
      title: "🛡️ Moderasyon Komutları",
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
      title: "🎫 Ticket & Özel Oda",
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
      title: "📈 Topluluk",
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
      title: "🔒 Güvenlik & Kurallar",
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
      title: "👑 Yetkili Komutları",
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
    embeds: [helpMainEmbed()],
    components: helpComponents(true)
  });
}

async function handleHelpInteraction(interaction) {
  if (interaction.isStringSelectMenu() && interaction.customId === HELP_SELECT) {
    const key = interaction.values[0];
    if (key === "staff" && !canUseBot(interaction.member)) {
      return interaction.reply({
        embeds: [
          panelEmbed({
            title: "👑 Yetkili Komutları",
            description: "Bu bölüm yalnızca yetkililere açıktır.\nYetkili rolün yoksa ticket ile başvurabilirsin.",
            color: config.brand.warn
          })
        ],
        ephemeral: true
      });
    }
    return interaction.reply({
      embeds: [categoryEmbed(key)],
      ephemeral: true
    });
  }

  if (interaction.isButton() && interaction.customId === "help:refresh") {
    await interaction.update({
      embeds: [helpMainEmbed()],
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
