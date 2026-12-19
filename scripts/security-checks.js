const { PermissionFlagsBits } = require("discord.js");
const {
  canPunish,
  canRegisterRole,
  botCanAssignRole,
  botHas,
  memberHasChannelPerm
} = require("../src/utils/permissions");
const { burstLimit, roleIsDangerous } = require("../src/utils/safety");

let failed = 0;

function assert(name, cond) {
  if (cond) {
    console.log("OK", name);
    return;
  }
  failed += 1;
  console.error("FAIL", name);
}

function role(id, position, perms = []) {
  return {
    id,
    position,
    managed: false,
    permissions: {
      has: (bit) => perms.includes(bit)
    },
    guild: { id: "guild", channels: { cache: new Map() } }
  };
}

function member(id, highestPos, extra = {}) {
  const highest = {
    position: highestPos,
    comparePositionTo(other) {
      const pos = typeof other === "number" ? other : other.position;
      return highestPos - pos;
    }
  };
  return {
    id,
    guild: extra.guild,
    roles: {
      highest,
      cache: { has: () => false }
    },
    ...extra
  };
}

const guild = {
  id: "guild",
  ownerId: "owner",
  members: { me: null },
  channels: { cache: new Map() }
};

const botMember = member("bot", 50, {
  guild,
  permissions: { has: (bit) => bit === PermissionFlagsBits.BanMembers }
});
guild.members.me = botMember;

const staff = member("staff", 20, { guild });
staff.guild = guild;
const owner = member("owner", 5, { guild });
owner.guild = guild;

const lowRole = role("low", 10);
lowRole.guild = guild;
const highRole = role("high", 20);
highRole.guild = guild;
const botHighRole = role("bothigh", 50);
botHighRole.guild = guild;
const adminRole = role("admin", 8, [PermissionFlagsBits.Administrator]);
adminRole.guild = guild;

assert("staff can register lower safe role", canRegisterRole(staff, lowRole) === true);
assert("staff cannot register equal role", canRegisterRole(staff, highRole) === false);
assert("nobody registers role at bot height", canRegisterRole(staff, botHighRole) === false);
assert("admin role stays out of registration", canRegisterRole(staff, adminRole) === false);
assert("owner still cannot register bot-high role", canRegisterRole(owner, botHighRole) === false);
assert("bot cannot assign dangerous role", botCanAssignRole(guild, adminRole) === false);
assert("bot can assign lower safe role", botCanAssignRole(guild, lowRole) === true);
assert("dangerous helper flags administrator", roleIsDangerous(adminRole) === true);

const target = member("target", 10, { guild, user: { bot: false } });
assert("staff cannot punish higher member", canPunish(staff, member("up", 30, { guild, user: { bot: false } })) === false);
assert("staff can punish lower member", canPunish(staff, target) === true);

assert("botHas sees BanMembers", botHas(guild, PermissionFlagsBits.BanMembers) === true);
assert("botHas rejects missing perm", botHas(guild, PermissionFlagsBits.ManageChannels) === false);

const channel = {
  permissionsFor(who) {
    return {
      has: (bit) => who.id === "bot" && bit === PermissionFlagsBits.ManageChannels
    };
  }
};
assert("channel perm helper", memberHasChannelPerm(botMember, channel, PermissionFlagsBits.ManageChannels) === true);
assert("channel perm missing", memberHasChannelPerm(staff, channel, PermissionFlagsBits.ManageChannels) === false);

assert("burst allows first hit", burstLimit("burst-user", 3, 60_000) === 0);
assert("burst allows second hit", burstLimit("burst-user", 3, 60_000) === 0);
assert("burst allows third hit", burstLimit("burst-user", 3, 60_000) === 0);
assert("burst blocks fourth hit", burstLimit("burst-user", 3, 60_000) > 0);

if (failed) {
  console.error(`\n${failed} check failed`);
  process.exit(1);
}
console.log("\nSecurity checks OK");
