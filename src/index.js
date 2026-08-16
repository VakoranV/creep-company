require("dotenv").config();

const {
  Client,
  Events,
  GatewayIntentBits,
  Partials,
  ActivityType
} = require("discord.js");

const config = require("./config");
const { commandData, handleCommand } = require("./commands");
const { handleMessageSwear } = require("./systems/swear");
const { handleLevelMessage } = require("./systems/levels");
const { joinHomeVoice, ensureVoiceWatchdog } = require("./systems/voice");
const { startAutoRoleLoop, ensureMemberRole } = require("./systems/autoRole");
const { startHealthMonitor } = require("./systems/health");
const { setupAntiNuke } = require("./systems/antiNuke");
const { handleTicketInteraction } = require("./systems/tickets");
const { handleRoomInteraction } = require("./systems/privateRooms");
const { handleRegistrationSelect } = require("./systems/registration");
const { systemLog, botLog } = require("./utils/logger");
const { save } = require("./db");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Channel, Partials.GuildMember, Partials.Message, Partials.User]
});

client.once(Events.ClientReady, async (c) => {
  console.log(`[ready] ${c.user.tag}`);
  c.user.setPresence({
    activities: [{ name: "CREEP Company", type: ActivityType.Watching }],
    status: "online"
  });

  try {
    const guild = await c.guilds.fetch(config.guildId);
    await guild.commands.set(commandData);
    console.log(`[commands] ${commandData.length} komut`);
  } catch (err) {
    console.error("[commands]", err);
    await systemLog(c, "Komut hatası", err.message);
  }

  try {
    await joinHomeVoice(c);
  } catch (err) {
    console.error("[voice]", err.message);
    await systemLog(c, "Ses hatası", err.message);
  }

  ensureVoiceWatchdog(c);
  startAutoRoleLoop(c);
  startHealthMonitor(c);
  setupAntiNuke(c);
  await botLog(c, "Online", `**${config.brand.name}** aktif.`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      await handleCommand(interaction);
      return;
    }
    if (interaction.isButton()) {
      if (interaction.customId.startsWith("ticket:")) {
        await handleTicketInteraction(interaction);
        return;
      }
      if (interaction.customId.startsWith("room:")) {
        await handleRoomInteraction(interaction);
        return;
      }
      if (interaction.customId === "reg:noop") {
        await interaction.reply({ content: "`/kayit-rol-ekle` ile roller ekle.", ephemeral: true });
      }
      return;
    }
    if (interaction.isStringSelectMenu()) {
      if (interaction.customId === "ticket:open") {
        await handleTicketInteraction(interaction);
        return;
      }
      await handleRegistrationSelect(interaction);
    }
  } catch (err) {
    console.error("[interaction]", err);
    await systemLog(client, "Interaction", `${interaction.commandName || interaction.customId}\n${err.message}`).catch(
      () => null
    );
    try {
      const payload = { content: "Bir sorun oluştu, kayıt alındı.", ephemeral: true };
      if (interaction.deferred || interaction.replied) await interaction.followUp(payload);
      else await interaction.reply(payload);
    } catch {
      /* ignore */
    }
  }
});

client.on(Events.MessageCreate, async (message) => {
  try {
    if (message.guild?.id !== config.guildId) return;
    await handleMessageSwear(message);
    await handleLevelMessage(message);
  } catch (err) {
    console.error("[message]", err.message);
  }
});

client.on(Events.GuildMemberAdd, async (member) => {
  if (member.guild.id !== config.guildId) return;
  try {
    await ensureMemberRole(member);
    await botLog(client, "Yeni üye", `${member}`);
  } catch (err) {
    console.error("[join]", err.message);
  }
});

client.on(Events.VoiceStateUpdate, async (oldState, newState) => {
  if (oldState.id === client.user?.id && oldState.channelId === config.voiceChannelId && newState.channelId !== config.voiceChannelId) {
    setTimeout(() => {
      joinHomeVoice(client).catch((err) => systemLog(client, "Ses geri dönüş", err.message));
    }, 2000);
  }
});

async function shutdown(signal) {
  console.log(`[shutdown] ${signal}`);
  save();
  try {
    await systemLog(client, "Kapanış", signal);
  } catch {
    /* ignore */
  }
  client.destroy();
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

client.login(config.token).catch((err) => {
  console.error("Login fail:", err.message);
  process.exit(1);
});
