const config = require("../config");

function isOwner(userId) {
  return String(userId) === String(config.ownerId);
}

function hasExemptRole(member) {
  if (!member?.roles?.cache) return false;
  return config.roles.exempt.some((id) => member.roles.cache.has(id));
}

function hasStaffRole(member) {
  if (!member?.roles?.cache) return false;
  return member.roles.cache.has(config.roles.staff);
}

function canUseBot(member) {
  if (!member) return false;
  if (isOwner(member.id)) return true;
  if (hasExemptRole(member)) return true;
  return hasStaffRole(member);
}

function hasFullPower(member) {
  if (!member) return false;
  if (isOwner(member.id)) return true;
  return hasExemptRole(member);
}

function isStaffCommandChannel(channelId, userId) {
  if (isOwner(userId)) return true;
  return String(channelId) === String(config.channels.staffCommands);
}

function canBypassSwearLimit(userId) {
  return isOwner(userId);
}

function isProtectedTarget(member) {
  if (!member) return false;
  return isOwner(member.id) || hasExemptRole(member);
}

module.exports = {
  isOwner,
  hasExemptRole,
  hasStaffRole,
  canUseBot,
  hasFullPower,
  isStaffCommandChannel,
  canBypassSwearLimit,
  isProtectedTarget
};
