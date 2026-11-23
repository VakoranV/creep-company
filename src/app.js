require("dotenv").config();

const {
  Client,
  Events,
  GatewayIntentBits,
  Partials
} = require("discord.js");

const config = require("./config");
const { joinHomeVoice, ensureVoiceWatchdog } = require("./systems/voice");
const { startHealthMonitor } = require("./systems/health");
const { startAutoRoleLoop, ensureMemberRole } = require("./systems/autoRole");
const { setupAntiNuke } = require("./systems/antiNuke");
const { handleMessageSwear } = require("./systems/swear");
const { handleLevelMessage } = require("./systems/levels");
const { handleTicketInteraction } = require("./systems/tickets");
const { handleRoomInteraction } = require("./systems/privateRooms");
const { handleRegistrationSelect } = require("./systems/registration");
const { handleHelpInteraction } = require("./systems/help");
const { handleTournamentReaction, handleTournamentButton } = require("./systems/tournament");
const { commandData, handleCommand } = require("./commands");
const { handleFontButton } = require("./systems/fonts");
const { systemLog, voiceLog, adminLog, shape } = require("./utils/logger");
const { emojiText } = require("./utils/emoji");

const client = new Client({
  allowedMentions: { parse: ["users"], repliedUser: false },
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions
  ],
  partials: [
    Partials.Channel,
    Partials.GuildMember,
    Partials.Message,
    Partials.User,
    Partials.Reaction
  ]
});

async function registerSlashCommands() {
  const guild = await client.guilds.fetch(config.guildId).catch(() => null);
  if (!guild) throw new Error("Guild not found: " + config.guildId);
  await guild.commands.set(commandData);
  console.log("[commands] set to guild " + guild.name);
}

function isHelpInteraction(interaction) {
  const id = String(interaction.customId || "");
  if (interaction.isButton?.() && id.startsWith("help:")) return true;
  if (interaction.isStringSelectMenu?.() && id === "help:category") return true;
  return false;
}

function isTicketInteraction(interaction) {
  const id = interaction.customId || "";
  if (interaction.isButton?.() && id.startsWith("ticket:")) return true;
  if (interaction.isStringSelectMenu?.() && id === "ticket:open") return true;
  return false;
}

function isRoomInteraction(interaction) {
  return interaction.isButton?.() && String(interaction.customId || "").startsWith("room:");
}

function isRegistrationSelect(interaction) {
  return interaction.isStringSelectMenu?.() && String(interaction.customId || "").startsWith("reg:pick:");
}

client.once(Events.ClientReady, async () => {
  console.log("[ready] " + (client.user && client.user.tag));
  try {
    await registerSlashCommands();
  } catch (err) {
    console.error("[commands] register failed:", err.message);
    await systemLog(client, "Komut kaydi hatasi", err.message).catch(() => null);
  }

  try {
    await joinHomeVoice(client);
  } catch (err) {
    console.error("[voice] join failed:", err.message);
  }

  ensureVoiceWatchdog(client);
  startHealthMonitor(client);
  startAutoRoleLoop(client);
  setupAntiNuke(client);
});

client.on("guildMemberAdd", async (member) => {
  if (member.guild.id !== config.guildId) return;
  try {
    await ensureMemberRole(member);
    await adminLog(client, "Giris", member.user.tag + " (" + member.id + ")");
  } catch (err) {
    console.error("[join]", err.message);
  }
});

client.on("guildMemberRemove", async (member) => {
  if (member.guild.id !== config.guildId) return;
  await adminLog(client, "Cikis", (member.user && member.user.tag) + " (" + member.id + ")").catch(() => null);
});

client.on("voiceStateUpdate", async (oldState, newState) => {
  if (newState.guild.id !== config.guildId && oldState.guild.id !== config.guildId) return;
  const user = newState.member || oldState.member;
  if (!user || user.user.bot) return;
  const oldCh = oldState.channelId;
  const newCh = newState.channelId;
  if (oldCh === newCh) return;
  if (!oldCh && newCh) {
    await voiceLog(client, "Sese girdi", user.user.tag + " -> <#" + newCh + ">").catch(() => null);
  } else if (oldCh && !newCh) {
    await voiceLog(client, "Sesten cikti", user.user.tag + " <- <#" + oldCh + ">").catch(() => null);
  } else {
    await voiceLog(client, "Ses tasindi", user.user.tag + " <#" + oldCh + "> -> <#" + newCh + ">").catch(() => null);
  }
});

client.on("messageReactionAdd", async (reaction, user) => {
  try {
    await handleTournamentReaction(reaction, user);
  } catch (err) {
    console.error("[tournament-reaction]", err.message);
  }
});

client.on("messageCreate", async (message) => {
  try {
    await handleMessageSwear(message);
  } catch (err) {
    console.error("[swear] error:", err.message);
  }
  try {
    await handleLevelMessage(message);
  } catch (err) {
    console.error("[level] error:", err.message);
  }
});

client.on("interactionCreate", async (interaction) => {
  try {
    if (interaction.isChatInputCommand?.()) {
      return await handleCommand(interaction);
    }

    if (interaction.isButton?.()) {
      if (String(interaction.customId || "").startsWith("font:")) {
        await handleFontButton(interaction);
        return;
      }
      if (isHelpInteraction(interaction)) {
        await handleHelpInteraction(interaction);
        return;
      }
      if (isTicketInteraction(interaction)) {
        await handleTicketInteraction(interaction);
        return;
      }
      if (isRoomInteraction(interaction)) {
        await handleRoomInteraction(interaction);
        return;
      }
      if (await handleTournamentButton(interaction)) return;
    }

    if (interaction.isModalSubmit?.()) {
      if (String(interaction.customId || "").startsWith("ticket:")) {
        await handleTicketInteraction(interaction);
        return;
      }
    }

    if (interaction.isUserSelectMenu?.() || interaction.isRoleSelectMenu?.()) {
      if (String(interaction.customId || "").startsWith("ticket:")) {
        await handleTicketInteraction(interaction);
        return;
      }
    }

    if (interaction.isStringSelectMenu?.()) {
      if (isHelpInteraction(interaction)) {
        await handleHelpInteraction(interaction);
        return;
      }
      if (isTicketInteraction(interaction)) {
        await handleTicketInteraction(interaction);
        return;
      }
      if (isRegistrationSelect(interaction)) {
        await handleRegistrationSelect(interaction);
        return;
      }
    }
  } catch (err) {
    const where = interaction?.commandName || interaction?.customId || "interaction";
    console.error("[interaction]", where, err?.stack || err);
    if (err?.rawError) console.error("[interaction] body", JSON.stringify(err.rawError).slice(0, 800));
    await systemLog(client, "Komut hatasi", `${where} · ${String(err?.message || err).slice(0, 180)}`).catch(() => null);
    if (String(interaction?.customId || "").startsWith("ticket:")) {
      await adminLog(client, "Talep hatası", `${where} · ${String(err?.message || err).slice(0, 180)}`).catch(() => null);
    }
    if (interaction?.isRepliable?.()) {
      const payload = shape({ content: `${emojiText("error")} İşlem tamamlanamadı. Tekrar dene.`, ephemeral: true });
      if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => null);
      else await interaction.reply(payload).catch(() => null);
    }
  }
});

if (!config.token) {
  console.error("DISCORD_TOKEN .env icinde yok.");
  process.exit(1);
}

client.login(config.token).catch((err) => {
  console.error("[login] BASARISIZ:", err.message);
  if (err.code === "TokenInvalid") {
    console.error(
      "[login] Token gecersiz. Discord Developer Portal -> Bot -> Reset Token -> .env guncelle -> pm2 restart creep-company"
    );
  }
  process.exit(1);
});
