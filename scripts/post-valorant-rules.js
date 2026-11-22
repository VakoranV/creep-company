/**
 * Valorant turnuva kurallarını hedef kanala bir kez gönderir.
 * Kullanım: node scripts/post-valorant-rules.js
 */
require("dotenv").config();

const { Client, GatewayIntentBits } = require("discord.js");
const config = require("../src/config");
const { sendValorantRules } = require("../src/systems/tournament");

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]
});

client.once("ready", async () => {
  try {
    const msg = await sendValorantRules(client, config.tournament.rulesChannelId);
    console.log("[ok] Kurallar gonderildi:", msg.url);
    process.exit(0);
  } catch (err) {
    console.error("[fail]", err.message);
    process.exit(1);
  }
});

client.login(config.token).catch((err) => {
  console.error("[login]", err.message);
  process.exit(1);
});
