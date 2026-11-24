const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const config = require("../config");
const { buildPanel, guildIcon } = require("../utils/panels");
const { buttonEmoji, emojiText } = require("../utils/emoji");

const LINKS = {
  site: {
    title: "Web sitesi",
    label: "Siteyi aç",
    icon: "info",
    body: "Maçlar, kadro ve duyurular resmi sitede."
  },
  youtube: {
    title: "YouTube",
    label: "Kanala git",
    icon: "screen",
    body: "Maç anları ve editler Creep Espor kanalında."
  },
  x: {
    title: "X",
    label: "Hesabı aç",
    icon: "star",
    body: "Kısa duyurular resmi X hesabında."
  }
};

function linkUrl(kind) {
  const url = config.links?.[kind];
  if (typeof url !== "string" || !/^https:\/\/\S+$/.test(url)) return null;
  return url;
}

function linkPanelPayload(kind, guild) {
  const spec = LINKS[kind];
  const url = linkUrl(kind);
  if (!spec || !url) return null;
  const payload = buildPanel({
    kicker: guild?.name || "CREEP E-SPOR",
    title: spec.title,
    icon: guildIcon(guild),
    sections: [
      {
        title: "Bağlantı",
        body: `${emojiText(spec.icon)} ${spec.body}`
      }
    ],
    footer: "Creep E-Spor",
    banner: "welcome",
    rows: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(spec.label).setURL(url).setEmoji(buttonEmoji(spec.icon))
      )
    ]
  });
  payload.allowedMentions = { parse: [] };
  return payload;
}

async function sendLinkPanel(channel, kind) {
  const payload = linkPanelPayload(kind, channel.guild);
  if (!payload) return null;
  return channel.send(payload);
}

module.exports = { LINKS, linkUrl, linkPanelPayload, sendLinkPanel };
