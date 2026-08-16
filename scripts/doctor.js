require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");

const required = [
  "DISCORD_TOKEN",
  "GUILD_ID",
  "OWNER_ID",
  "VOICE_CHANNEL_ID",
  "BOT_LOG_CHANNEL_ID",
  "ADMIN_LOG_CHANNEL_ID",
  "VOICE_LOG_CHANNEL_ID",
  "SYSTEM_LOG_CHANNEL_ID",
  "ANNOUNCE_CHANNEL_ID",
  "STAFF_COMMAND_CHANNEL_ID",
  "STAFF_ROLE_ID",
  "EXEMPT_ROLE_IDS"
];

let ok = true;
for (const key of required) {
  if (!process.env[key]) {
    console.error(`EKSİK: ${key}`);
    ok = false;
  } else console.log(`OK: ${key}`);
}

if (!process.env.AUTO_ROLE_ID && !process.env.AUTO_MEMBER_ROLE_ID) {
  console.error("EKSİK: AUTO_ROLE_ID");
  ok = false;
} else console.log("OK: AUTO_ROLE_ID");

for (const d of ["data", "logs", "recordings", "data/transcripts"]) {
  const p = path.join(process.cwd(), d);
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
  console.log(`DIR: ${d}`);
}

if (!ok) {
  console.error("\nDoctor FAILED");
  process.exit(1);
}
console.log("\nDoctor OK");
