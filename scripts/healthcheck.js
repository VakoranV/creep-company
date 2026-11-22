require("dotenv").config();

const required = [
  "DISCORD_TOKEN",
  "VOICE_CHANNEL_ID",
  "ADMIN_LOG_CHANNEL_ID",
  "MODERATOR_IDS"
];

let hasError = false;

for (const key of required) {
  if (!process.env[key] || !String(process.env[key]).trim()) {
    console.error(`[HATA] ${key} .env icinde eksik.`);
    hasError = true;
  }
}

const major = Number(process.versions.node.split(".")[0]);
if (major < 20) {
  console.error(`[HATA] Node.js 20+ gerekli. Su an: ${process.version}`);
  hasError = true;
}

if (!/^\d+$/.test(process.env.VOICE_CHANNEL_ID || "")) {
  console.error("[HATA] VOICE_CHANNEL_ID sadece Discord kanal ID olmali.");
  hasError = true;
}

if (!/^\d+$/.test(process.env.ADMIN_LOG_CHANNEL_ID || "")) {
  console.error("[HATA] ADMIN_LOG_CHANNEL_ID sadece Discord kanal ID olmali.");
  hasError = true;
}

const moderatorIds = String(process.env.MODERATOR_IDS || "")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

if (moderatorIds.length === 0 || moderatorIds.some((id) => !/^\d+$/.test(id))) {
  console.error("[HATA] MODERATOR_IDS virgul ile ayrilmis Discord kullanici ID listesi olmali.");
  hasError = true;
}

if (hasError) {
  process.exit(1);
}

console.log("Healthcheck temiz. Bot VDS uzerinde calismaya hazir.");
