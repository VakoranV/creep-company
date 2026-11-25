const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  TextDisplayBuilder
} = require("discord.js");
const config = require("../config");
const { FILES, asset } = require("../utils/embeds");
const { buildPanel } = require("../utils/panels");
const { buttonEmoji, emojiText } = require("../utils/emoji");

const LINKS = {
  site: {
    title: "Web sitesi",
    label: "Siteyi aç",
    icon: "info",
    accent: 0xe0b33a,
    footer: "creepe-sports.com",
    body: "Maçlar, kadro ve duyurular."
  },
  youtube: {
    title: "YouTube",
    label: "Kanala git",
    icon: "screen",
    accent: 0xff2a2a,
    footer: "@CreepEspor",
    body: "Maç anları ve editler."
  },
  x: {
    title: "X",
    label: "Hesabı aç",
    icon: "badge",
    accent: 0xffffff,
    footer: "@CreepEspor",
    body: "Duyurular ve kısa notlar."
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
    icon: "attachment://thumb-deer.png",
    accent: spec.accent,
    sections: [{ body: `${emojiText(spec.icon)} ${spec.body}` }],
    footer: spec.footer,
    banner: kind,
    rows: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(spec.label).setURL(url).setEmoji(buttonEmoji(spec.icon))
      )
    ]
  });
  payload.files.push(new AttachmentBuilder(asset("deer"), { name: "thumb-deer.png" }));
  payload.allowedMentions = { parse: [] };
  return payload;
}

const MEDIA = [
  { banner: "mediaWeb", line: "creepe-sports.com", label: "Siteyi aç", icon: "web", kind: "site" },
  { banner: "mediaX", line: "@CreepEspor", label: "Hesabı aç", icon: "x", kind: "x" },
  { banner: "mediaYoutube", line: "@CreepEspor", label: "Kanala git", icon: "youtube", kind: "youtube" }
];

function mediaPanelPayload() {
  const container = new ContainerBuilder();
  const files = [];
  for (const item of MEDIA) {
    const url = linkUrl(item.kind);
    if (!url) continue;
    const file = FILES[item.banner];
    container.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder().setURL(`attachment://${file}`).setDescription(item.line)
      )
    );
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(item.line));
    const button = new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(item.label).setURL(url);
    if (item.icon) button.setEmoji(buttonEmoji(item.icon));
    container.addActionRowComponents(new ActionRowBuilder().addComponents(button));
    files.push(new AttachmentBuilder(asset(item.banner), { name: file }));
  }
  if (!files.length) return null;
  return {
    components: [container],
    files,
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] }
  };
}

async function sendLinkPanel(channel, kind) {
  const payload = linkPanelPayload(kind, channel.guild);
  if (!payload) return null;
  return channel.send(payload);
}

async function sendMediaPanel(channel) {
  const payload = mediaPanelPayload();
  if (!payload) return null;
  return channel.send(payload);
}

module.exports = { LINKS, MEDIA, linkUrl, linkPanelPayload, mediaPanelPayload, sendLinkPanel, sendMediaPanel };
