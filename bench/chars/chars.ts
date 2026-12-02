// Decision 0056, W1 to W3 in TypeScript, the reference: written for speed,
// with `charCodeAt`, and as usually written, with `for…of`, `split` and a
// regular expression. Each gives what floor.peras and s0.peras give.

export interface Classes {
  letters: number;
  digits: number;
  spaces: number;
  others: number;
}

export interface Tokens {
  identifiers: number;
  numbers: number;
  operators: number;
  hash: number;
}

// W1, for speed: each row's bytes summed (the CSV is ASCII: a code unit is a
// byte), the rows folded into one hash.
export function rowsFast(text: string): number {
  let h = 0;
  let row = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 10) {
      h = (Math.imul(h, 31) + row) | 0;
      row = 0;
    } else {
      row += c;
    }
  }
  if (row > 0) h = (Math.imul(h, 31) + row) | 0;
  return h;
}

// W1, as usually written.
export function rowsUsual(text: string): number {
  let h = 0;
  for (const line of text.split("\n")) {
    if (line === "") continue;
    const sum = [...line].reduce((s, ch) => s + ch.charCodeAt(0), 0);
    h = (Math.imul(h, 31) + sum) | 0;
  }
  return h;
}

const letter = (p: number): boolean => {
  const low = p | 32;
  return (low >= 97 && low <= 122) || (p >= 192 && p <= 591 && p !== 215 && p !== 247);
};

// W2, for speed: code points from the code units, surrogate pairs joined.
export function classesFast(text: string): Classes {
  let letters = 0;
  let digits = 0;
  let spaces = 0;
  let others = 0;
  for (let i = 0; i < text.length; i++) {
    let p = text.charCodeAt(i);
    if (p >= 0xd800 && p < 0xdc00 && i + 1 < text.length) {
      p = 0x10000 + ((p - 0xd800) << 10) + (text.charCodeAt(i + 1) - 0xdc00);
      i++;
    }
    if (letter(p)) letters++;
    else if (p >= 48 && p <= 57) digits++;
    else if (p === 32 || p === 9 || p === 10 || p === 13) spaces++;
    else others++;
  }
  return { letters, digits, spaces, others };
}

// W2, as usually written.
export function classesUsual(text: string): Classes {
  const out = { letters: 0, digits: 0, spaces: 0, others: 0 };
  for (const ch of text) {
    const p = ch.codePointAt(0) ?? 0;
    if (letter(p)) out.letters++;
    else if (/[0-9]/.test(ch)) out.digits++;
    else if (/[ \t\n\r]/.test(ch)) out.spaces++;
    else out.others++;
  }
  return out;
}

const word = (c: number): boolean => {
  const low = c | 32;
  return (low >= 97 && low <= 122) || c === 95;
};
const digit = (c: number): boolean => c >= 48 && c <= 57;
const mix = (h: number, text: string, from: number, to: number): number => {
  let x = h;
  for (let k = from; k < to; k++) x = Math.imul(x ^ text.charCodeAt(k), 16777619);
  return Math.imul(x, 16777619);
};

// W3, for speed: the tokens of Peras source; a code unit outside printable
// ASCII, or a space, is between tokens.
export function tokensFast(text: string): Tokens {
  let identifiers = 0;
  let numbers = 0;
  let operators = 0;
  let h = -2128831035;
  const n = text.length;
  let i = 0;
  while (i < n) {
    const c = text.charCodeAt(i);
    const start = i;
    if (word(c)) {
      i++;
      while (i < n && (word(text.charCodeAt(i)) || digit(text.charCodeAt(i)))) i++;
      identifiers++;
      h = mix(h, text, start, i);
    } else if (digit(c)) {
      i++;
      while (i < n && digit(text.charCodeAt(i))) i++;
      if (i + 1 < n && text.charCodeAt(i) === 46 && digit(text.charCodeAt(i + 1))) {
        i++;
        while (i < n && digit(text.charCodeAt(i))) i++;
      }
      numbers++;
      h = mix(h, text, start, i);
    } else if (c <= 32 || c >= 127) {
      i++;
    } else {
      i++;
      operators++;
      h = mix(h, text, start, i);
    }
  }
  return { identifiers, numbers, operators, hash: h };
}

// W3, as usually written: a regular expression, its matches classified.
export function tokensUsual(text: string): Tokens {
  const out = { identifiers: 0, numbers: 0, operators: 0, hash: -2128831035 };
  for (const [t] of text.matchAll(/[A-Za-z_][A-Za-z0-9_]*|[0-9]+(?:\.[0-9]+)?|[!-~]/g)) {
    if (/^[A-Za-z_]/.test(t)) out.identifiers++;
    else if (/^[0-9]/.test(t)) out.numbers++;
    else out.operators++;
    out.hash = mix(out.hash, t, 0, t.length);
  }
  return out;
}

// W4, the inline Markdown of the spring of Mnemosyne: `escape` and `strong`
// as examples/mnemosyne/src/markdown.ts writes them.
const escape = (s: string): string =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const strong = (s: string): string => {
  const parts = s.split("**");
  const n = parts.length;
  let out = "";
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      if (n % 2 === 0 && i === n - 1) out += "**";
      else if (i % 2 === 1) out += "<strong>";
      else out += "</strong>";
    }
    out += parts[i] ?? "";
  }
  return out;
};

// W4, for speed: the backticks found with `charCodeAt`, the text cut by
// `slice`; a backtick left without its pair is text.
export function inlineFast(s: string): string {
  const n = s.length;
  let ticks = 0;
  for (let i = 0; i < n; i++) if (s.charCodeAt(i) === 96) ticks++;
  let out = "";
  let seen = 0;
  let from = 0;
  for (let i = 0; i < n; i++) {
    if (s.charCodeAt(i) !== 96) continue;
    seen++;
    const piece = s.slice(from, i);
    out += seen % 2 === 0 ? `<code>${escape(piece)}</code>` : strong(escape(piece));
    if (ticks % 2 === 1 && seen === ticks) {
      from = i;
      break;
    }
    from = i + 1;
  }
  return out + strong(escape(s.slice(from)));
}

// W4, as usually written: Mnemosyne's own, splitting on backticks.
export function inlineUsual(s: string): string {
  const parts = s.split("`");
  const n = parts.length;
  let out = "";
  for (let i = 0; i < n; i++) {
    const part = parts[i] ?? "";
    if (n % 2 === 0 && i === n - 1) out += strong(escape(`\`${part}`));
    else if (i % 2 === 1) out += `<code>${escape(part)}</code>`;
    else out += strong(escape(part));
  }
  return out;
}
