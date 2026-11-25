const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags
} = require("discord.js");
const config = require("../config");
const { asset } = require("../utils/embeds");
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
  { label: "X", icon: "x", kind: "x" },
  { label: "YouTube", icon: "youtube", kind: "youtube" },
  { label: "Web Sitesi", icon: "web", kind: "site" }
];

function mediaPanelPayload() {
  const buttons = [];
  for (const item of MEDIA) {
    const url = linkUrl(item.kind);
    if (!url) continue;
    buttons.push(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(item.label).setURL(url).setEmoji(buttonEmoji(item.icon))
    );
  }
  if (!buttons.length) return null;
  const container = new ContainerBuilder().addMediaGalleryComponents(
    new MediaGalleryBuilder().addItems(
      new MediaGalleryItemBuilder().setURL("attachment://banner-media.png").setDescription("CREEP E-SPOR")
    )
  );
  container.addActionRowComponents(new ActionRowBuilder().addComponents(...buttons));
  return {
    components: [container],
    files: [new AttachmentBuilder(asset("media"), { name: "banner-media.png" })],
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
