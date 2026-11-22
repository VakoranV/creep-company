const config = require("../config");
const { canBypassSwearLimit } = require("../utils/permissions");
const {
  containsSwear,
  maybeSample,
  addSwear,
  getSwearCount
} = require("../utils/swearFilter");
const { adminLog, botLog } = require("../utils/logger");
const { warn, danger } = require("../utils/embeds");

async function handleMessageSwear(message) {
  if (!message.guild || message.author.bot) return;
  if (message.guild.id !== config.guildId) return;
  if (!message.content) return;
  if (canBypassSwearLimit(message.author.id)) return;

  const result = containsSwear(message.content);
  if (!result.hit) return;

  maybeSample(message, result);
  await message.delete().catch(() => null);

  const count = addSwear(message.author.id, {
    channelId: message.channel.id,
    matched: result.matched,
    via: result.via,
    snippet: message.content.slice(0, 120)
  });
  const left = Math.max(0, config.swearLimit - count);

  await botLog(
    message.client,
    "Küfür engellendi",
    `${message.author} · \`${result.matched}\` · ${count}/${config.swearLimit} · ${message.channel}`
  );

  if (left > 0) {
    const m = await message.channel
      .send({
        embeds: [
          warn(
            "Küfür uyarısı",
            `${message.author}, mesaj silindi. Kalan hak: **${left}/${config.swearLimit}**`
          )
        ]
      })
      .catch(() => null);
    if (m) setTimeout(() => m.delete().catch(() => null), 8000);
    return;
  }

  try {
    if (message.member?.moderatable) {
      await message.member.timeout(60 * 60 * 1000, `Küfür limiti (${config.swearLimit})`);
    }
  } catch (err) {
    console.error("swear timeout", err.message);
  }

  await adminLog(
    message.client,
    "Küfür limiti doldu",
    `${message.author} · toplam ${getSwearCount(message.author.id)}`
  );

  const m2 = await message.channel
    .send({
      embeds: [
        danger("Küfür limiti", `${message.author} hakkını doldurdu ve susturuldu.`)
      ]
    })
    .catch(() => null);
  if (m2) setTimeout(() => m2.delete().catch(() => null), 12000);
}

module.exports = { handleMessageSwear };
