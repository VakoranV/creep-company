const { EmbedBuilder } = require("discord.js");
const config = require("../config");

function baseEmbed(color = config.brand.color) {
  return new EmbedBuilder()
    .setColor(color)
    .setFooter({ text: config.brand.footer || config.brand.name })
    .setTimestamp();
}

/** panelEmbed(title, desc) OR panelEmbed({ title, description, fields }) */
function panelEmbed(titleOrObj, description, fields = []) {
  if (typeof titleOrObj === "object" && titleOrObj) {
    const e = baseEmbed(config.brand.accent)
      .setAuthor({ name: config.brand.name })
      .setTitle(titleOrObj.title)
      .setDescription(titleOrObj.description || null);
    if (titleOrObj.fields?.length) e.addFields(titleOrObj.fields);
    return e;
  }
  const e = baseEmbed(config.brand.accent)
    .setAuthor({ name: config.brand.name })
    .setTitle(titleOrObj)
    .setDescription(description || null);
  if (fields?.length) e.addFields(fields);
  return e;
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
  const e = baseEmbed(config.brand.info).setTitle(title).setDescription(description || "—");
  if (fields?.length) e.addFields(fields);
  return e;
}

module.exports = {
  baseEmbed,
  panelEmbed,
  success,
  successEmbed,
  warn,
  danger,
  errorEmbed,
  info,
  logEmbed
};
