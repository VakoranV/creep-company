const config = require("../config");

function isOwner(userId) {
  return String(userId) === String(config.ownerId);
}

function isFullAdmin(userId) {
  if (isOwner(userId)) return true;
  return (config.fullAdminIds || []).some((id) => String(id) === String(userId));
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
  if (isFullAdmin(member.id)) return true;
  if (hasExemptRole(member)) return true;
  return hasStaffRole(member);
}

function hasFullPower(member) {
  if (!member) return false;
  if (isFullAdmin(member.id)) return true;
  return hasExemptRole(member);
}

function isStaffCommandChannel(channelId, userId) {
  if (isFullAdmin(userId)) return true;
  return String(channelId) === String(config.channels.staffCommands);
}

function canBypassSwearLimit(userId) {
  return isFullAdmin(userId);
}

function isProtectedTarget(memberOrId) {
  const id = typeof memberOrId === "string" ? memberOrId : memberOrId?.id;
  if (!id) return false;
  if (isFullAdmin(id)) return true;
  if (typeof memberOrId === "object" && memberOrId) return hasExemptRole(memberOrId);
  return false;
}

function canPunish(actor, target) {
  if (!actor || !target) return false;
  if (String(target.id) === String(actor.id)) return false;
  if (target.user?.bot && target.id === actor.guild?.members?.me?.id) return false;
  if (isFullAdmin(target.id)) return false;
  if (isFullAdmin(actor.id)) return true;
  if (hasExemptRole(target)) return false;
  return actor.roles.highest.comparePositionTo(target.roles.highest) > 0;
}

function botOutranks(guild, target) {
  const me = guild?.members?.me;
  if (!me || !target?.roles?.highest) return false;
  return me.roles.highest.comparePositionTo(target.roles.highest) > 0;
}

function canAssignRole(actor, role) {
  const { roleIsDangerous } = require("./safety");
  if (!actor || !role) return false;
  if (role.id === actor.guild.id) return false;
  const me = actor.guild.members.me;
  if (!me || role.position >= me.roles.highest.position) return false;
  if (isFullAdmin(actor.id)) return !role.managed;
  if (roleIsDangerous(role)) return false;
  return role.position < actor.roles.highest.position;
}

module.exports = {
  isOwner,
  isFullAdmin,
  hasExemptRole,
  hasStaffRole,
  canUseBot,
  hasFullPower,
  isStaffCommandChannel,
  canBypassSwearLimit,
  isProtectedTarget,
  canPunish,
  botOutranks,
  canAssignRole
};
