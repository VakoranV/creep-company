const config = require("../config");
const { botLog } = require("../utils/logger");

async function ensureMemberRole(member) {
  if (!member || member.user.bot) return false;
  if (member.roles.cache.has(config.roles.auto)) return false;
  const extras = member.roles.cache.filter((r) => r.id !== member.guild.id).size;
  if (extras > 0) return false;
  await member.roles.add(config.roles.auto, "Otomatik üye rolü");
  return true;
}

async function scanGuild(client) {
  const guild = await client.guilds.fetch(config.guildId).catch(() => null);
  if (!guild) return { scanned: 0, given: 0 };
  await guild.members.fetch().catch(() => null);
  let given = 0;
  let scanned = 0;
  for (const member of guild.members.cache.values()) {
    scanned += 1;
    try {
      if (await ensureMemberRole(member)) given += 1;
    } catch (err) {
      console.error("autoRole", member.id, err.message);
    }
  }
  if (given > 0) {
    await botLog(client, "Otomatik rol", `${given} üyeye <@&${config.roles.auto}> verildi.`);
  }
  return { scanned, given };
}

function startAutoRoleLoop(client) {
  scanGuild(client).catch(console.error);
  setInterval(() => scanGuild(client).catch(console.error), 10 * 60_000).unref?.();
}

module.exports = { ensureMemberRole, scanGuild, startAutoRoleLoop };
