require("dotenv").config();

function csv(v) {
  return String(v || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const config = {
  token: process.env.DISCORD_TOKEN,
  guildId: process.env.GUILD_ID || "1364641319456346143",
  ownerId: process.env.OWNER_ID || "409369756878241792",
  fullAdminIds: csv(
    process.env.FULL_ADMIN_IDS ||
      "409369756878241792,1535381011305725953"
  ),
  voiceChannelId: process.env.VOICE_CHANNEL_ID || "1504599196429193497",
  channels: {
    botLog: process.env.BOT_LOG_CHANNEL_ID || "1480118693383110788",
    adminLog: process.env.ADMIN_LOG_CHANNEL_ID || "1504547546725617935",
    voiceLog: process.env.VOICE_LOG_CHANNEL_ID || "1504601582157824150",
    systemLog: process.env.SYSTEM_LOG_CHANNEL_ID || "1504827603075465388",
    announce: process.env.ANNOUNCE_CHANNEL_ID || "1506607101743464559",
    staffCommands: process.env.STAFF_COMMAND_CHANNEL_ID || "1538643505482563645"
  },
  roles: {
    staff: process.env.STAFF_ROLE_ID || "1365009246122410055",
    auto: process.env.AUTO_ROLE_ID || process.env.AUTO_MEMBER_ROLE_ID || "1364645312496402526",
    exempt: csv(
      process.env.EXEMPT_ROLE_IDS ||
        "1506704167887175741,1364645021260841031,1365009454982234132"
    )
  },
  swearLimit: Number(process.env.SWEAR_LIMIT || 5),
  swearLearnDays: Number(process.env.SWEAR_LEARN_DAYS || 7),
  brand: {
    name: "Creep E-Spor",
    color: 0x14120e,
    panel: 0x1c1812,
    accent: 0xe0b33a,
    success: 0x8fb573,
    ok: 0x8fb573,
    warn: 0xe0b33a,
    danger: 0xc4473a,
    info: 0xd9c7a2,
    footer: "Creep E-Spor"
  },
  tickets: {
    categoryName: "CREEP Tickets",
    staffApplyCategoryName: "CREEP Yetki Başvuru",
    verifiedRoleId: process.env.VERIFIED_ROLE_ID || "",
    rankRoleIds: csv(process.env.RANK_ROLE_IDS || "")
  },
  rooms: {
    categoryName: "CREEP Özel Odalar"
  },
  tournament: {
    rulesChannelId: process.env.TOURNAMENT_RULES_CHANNEL_ID || "1560665356522229922",
    participantRoleId: process.env.TOURNAMENT_PARTICIPANT_ROLE_ID || "1560664468105592913"
  },
  links: {
    site: "https://www.creepe-sports.com/",
    youtube: "https://www.youtube.com/@CreepEspor",
    x: "https://x.com/CreepEspor"
  }
};

if (!config.token) {
  console.error("DISCORD_TOKEN eksik");
  process.exit(1);
}

module.exports = config;
