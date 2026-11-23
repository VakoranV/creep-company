const MAP = new Map();

function addRange(start, chars) {
  for (let i = 0; i < chars.length; i++) MAP.set(start + i, chars[i]);
}

function addPattern(start, pattern) {
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i] !== ".") MAP.set(start + i, pattern[i]);
  }
}

const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWER = "abcdefghijklmnopqrstuvwxyz";
const DIGITS = "0123456789";

addRange(0x1d400, UPPER);
addRange(0x1d41a, LOWER);
addRange(0x1d434, UPPER);
addRange(0x1d44e, "abcdefg");
MAP.set(0x210e, "h");
addRange(0x1d456, "ijklmnopqrstuvwxyz");
addRange(0x1d468, UPPER);
addRange(0x1d482, LOWER);
addPattern(0x1d49c, "A.CD..G..JK.MNOP.RSTUVWXYZ");
addRange(0x1d4b6, LOWER);
addRange(0x1d4d0, UPPER);
addRange(0x1d4ea, LOWER);
addPattern(0x1d504, "AB.DEFG..JKLMNOPQ.STUVWXYZ");
addRange(0x1d51e, LOWER);
addPattern(0x1d538, "AB.DEFG.IJKLM.O...STUVWXY.");
addRange(0x1d552, LOWER);
addRange(0x1d56c, UPPER);
addRange(0x1d586, LOWER);
addRange(0x1d5a0, UPPER);
addRange(0x1d5ba, LOWER);
addRange(0x1d5d4, UPPER);
addRange(0x1d5ee, LOWER);
addRange(0x1d608, UPPER);
addRange(0x1d622, LOWER);
addRange(0x1d63c, UPPER);
addRange(0x1d656, LOWER);
addRange(0x1d670, UPPER);
addRange(0x1d68a, LOWER);

addRange(0x1d7ce, DIGITS);
addRange(0x1d7d8, DIGITS);
addRange(0x1d7e2, DIGITS);
addRange(0x1d7ec, DIGITS);
addRange(0x1d7f6, DIGITS);

addRange(0xff21, UPPER);
addRange(0xff41, LOWER);
addRange(0xff10, DIGITS);

addRange(0x24b6, UPPER);
addRange(0x24d0, LOWER);
MAP.set(0x24ea, "0");
addRange(0x2460, "123456789");
MAP.set(0x2469, "10");
addRange(0x2776, "123456789");
addRange(0x249c, LOWER);
addRange(0x1f130, UPPER);
addRange(0x1f150, UPPER);
addRange(0x1f170, UPPER);

const LETTERLIKE = {
  0x212c: "B",
  0x2130: "E",
  0x2131: "F",
  0x210b: "H",
  0x2110: "I",
  0x2112: "L",
  0x2133: "M",
  0x211b: "R",
  0x212d: "C",
  0x210c: "H",
  0x2111: "I",
  0x211c: "R",
  0x2102: "C",
  0x210d: "H",
  0x2115: "N",
  0x2119: "P",
  0x211a: "Q",
  0x211d: "R",
  0x2124: "Z",
  0x212f: "e",
  0x2113: "l",
  0x2134: "o",
  0x210a: "g",
  0x2128: "Z"
};
for (const [cp, ch] of Object.entries(LETTERLIKE)) MAP.set(Number(cp), ch);

const SMALL = {
  0x1d00: "A",
  0x0299: "B",
  0x1d04: "C",
  0x1d05: "D",
  0x1d07: "E",
  0xa730: "F",
  0x0262: "G",
  0x029c: "H",
  0x026a: "I",
  0x1d0a: "J",
  0x1d0b: "K",
  0x029f: "L",
  0x1d0d: "M",
  0x0274: "N",
  0x1d0f: "O",
  0x1d18: "P",
  0x0280: "R",
  0xa731: "S",
  0x1d1b: "T",
  0x1d1c: "U",
  0x1d20: "V",
  0x1d21: "W",
  0x028f: "Y",
  0x1d22: "Z"
};
for (const [cp, ch] of Object.entries(SMALL)) MAP.set(Number(cp), ch);

MAP.set(0x2070, "0");
MAP.set(0x00b9, "1");
MAP.set(0x00b2, "2");
MAP.set(0x00b3, "3");
addRange(0x2074, "456789");
addRange(0x2080, DIGITS);

function plainName(input) {
  let out = "";
  for (const ch of String(input || "")) {
    const cp = ch.codePointAt(0);
    out += MAP.get(cp) || ch;
  }
  return out.slice(0, 100);
}

module.exports = { plainName };
