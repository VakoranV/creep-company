const path = require("node:path");
const { AttachmentBuilder, EmbedBuilder } = require("discord.js");
const config = require("../config");

const FILES = {
  welcome: "banner-welcome.jpg",
  ticket: "banner-ticket.jpg",
  tournament: "banner-tournament.jpg",
  help: "banner-help.jpg",
  site: "banner-site.png",
  youtube: "banner-youtube.png",
  x: "banner-x.png",
  media: "banner-media.png",
  mediaWeb: "banner-media-web.png",
  mediaX: "banner-media-x.png",
  mediaYoutube: "banner-media-youtube.png",
  deer: "thumb-deer.png",
  mark: "thumb-creep.jpg"
};

function asset(name) {
  return path.join(__dirname, "..", "..", "assets", FILES[name]);
}

function baseEmbed(color = config.brand.panel) {
  return new EmbedBuilder()
    .setColor(color)
    .setFooter({ text: config.brand.footer })
    .setTimestamp();
}

function panelEmbed(titleOrObj, description, fields = []) {
  if (typeof titleOrObj === "object" && titleOrObj) {
    const o = titleOrObj;
    const e = baseEmbed(o.color || config.brand.panel);
    e.setAuthor({ name: config.brand.name });
    e.setTitle(o.title || null);
    const desc = [o.description, o.footerLine].filter(Boolean).join("\n\n");
    e.setDescription(desc || null);
    if (o.fields?.length) e.addFields(o.fields);
    return e;
  }
  const e = baseEmbed(config.brand.panel);
  e.setAuthor({ name: config.brand.name });
  e.setTitle(titleOrObj || null).setDescription(description || null);
  if (fields?.length) e.addFields(fields);
  return e;
}

function decorate(embed, banner) {
  const files = [new AttachmentBuilder(asset("mark"), { name: FILES.mark })];
  embed.setThumbnail(`attachment://${FILES.mark}`);
  if (banner && FILES[banner]) {
    embed.setImage(`attachment://${FILES[banner]}`);
    files.push(new AttachmentBuilder(asset(banner), { name: FILES[banner] }));
  }
  return { embeds: [embed], files };
}

function section(title, lines) {
  return `**${title}**\n${lines.map((l) => `· ${l}`).join("\n")}`;
}

function success(title, description) {
  return baseEmbed(config.brand.success).setTitle(title).setDescription(description || null);
}
function successEmbed(title, description) {
  return success(title, description);
}
function warn(title, description) {
  return baseEmbed(config.brand.warn).setTitle(title).setDescription(description || null);
}
function danger(title, description) {
  return baseEmbed(config.brand.danger).setTitle(title).setDescription(description || null);
}
function errorEmbed(title, description) {
  return danger(title, description);
}
function info(title, description) {
  return baseEmbed(config.brand.info).setTitle(title).setDescription(description || null);
}
function logEmbed(title, description, fields = []) {
  const e = baseEmbed(config.brand.panel).setTitle(title).setDescription(description || "—");
  if (fields?.length) e.addFields(fields);
  return e;
}

module.exports = {
  FILES,
  asset,
  baseEmbed,
  panelEmbed,
  decorate,
  section,
  success,
  successEmbed,
  warn,
  danger,
  errorEmbed,
  info,
  logEmbed
};
