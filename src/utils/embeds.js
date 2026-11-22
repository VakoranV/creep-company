const { EmbedBuilder } = require("discord.js");
const config = require("../config");

const LINE = "▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬";

function baseEmbed(color = config.brand.color) {
  return new EmbedBuilder()
    .setColor(color)
    .setFooter({
      text: `${config.brand.footer || config.brand.name} · Güvenlik & Yönetim`,
      iconURL: config.brand.iconUrl || undefined
    })
    .setTimestamp();
}

function brandHeader(embed, subtitle) {
  return embed
    .setAuthor({ name: config.brand.name, iconURL: config.brand.iconUrl || undefined })
    .setDescription(subtitle ? `*${subtitle}*\n${LINE}` : LINE);
}

/** panelEmbed(title, desc) OR panelEmbed({ title, description, fields, color, subtitle }) */
function panelEmbed(titleOrObj, description, fields = []) {
  if (typeof titleOrObj === "object" && titleOrObj) {
    const o = titleOrObj;
    const e = baseEmbed(o.color || config.brand.panel || config.brand.accent);
    brandHeader(e, o.subtitle);
    e.setTitle(o.title).setDescription([o.description, o.footerLine].filter(Boolean).join("\n") || null);
    if (o.fields?.length) e.addFields(o.fields);
    if (o.thumbnail) e.setThumbnail(o.thumbnail);
    return e;
  }
  const e = baseEmbed(config.brand.panel || config.brand.accent);
  brandHeader(e);
  e.setTitle(titleOrObj).setDescription(description || null);
  if (fields?.length) e.addFields(fields);
  return e;
}

function section(title, lines) {
  return `**${title}**\n${lines.map((l) => `› ${l}`).join("\n")}`;
}

function success(title, description) {
  return baseEmbed(config.brand.success).setTitle(`✅ ${title}`).setDescription(description || null);
}
function successEmbed(title, description) {
  return success(title, description);
}
function warn(title, description) {
  return baseEmbed(config.brand.warn).setTitle(`⚠️ ${title}`).setDescription(description || null);
}
function danger(title, description) {
  return baseEmbed(config.brand.danger).setTitle(`⛔ ${title}`).setDescription(description || null);
}
function errorEmbed(title, description) {
  return danger(title, description);
}
function info(title, description) {
  return baseEmbed(config.brand.info).setTitle(`ℹ️ ${title}`).setDescription(description || null);
}
function logEmbed(title, description, fields = []) {
  const e = baseEmbed(config.brand.info).setTitle(title).setDescription(description || "—");
  if (fields?.length) e.addFields(fields);
  return e;
}

module.exports = {
  LINE,
  baseEmbed,
  brandHeader,
  panelEmbed,
  section,
  success,
  successEmbed,
  warn,
  danger,
  errorEmbed,
  info,
  logEmbed
};
