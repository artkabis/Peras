// Decision 0086, T1 to T5, written for speed: what the ports are written
// from. Each takes one text, its rows, addresses or keys on lines.

// T1: the bytes of each row summed, the rows folded into one hash.
export function rows(text: string): number {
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
  return h;
}

// T2: the tokens of a source, their count folded with a hash of their text.
export function tokens(text: string): number {
  let count = 0;
  let h = 0;
  let inside = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    const word = (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57) || c === 95;
    if (word) {
      if (!inside) count += 1;
      h = (Math.imul(h, 31) + c) | 0;
    } else if (c > 32 && c < 127) {
      count += 1;
      h = (Math.imul(h, 37) + c) | 0;
    }
    inside = word;
  }
  return (Math.imul(count, 1000003) + h) | 0;
}

// T3: base64 of the text's UTF-8.
export function base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 32768) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  }
  return btoa(binary);
}

// T4: each address percent-encoded.
export function percent(text: string): string {
  return text.split("\n").map(encodeURIComponent).join("\n");
}

// T5: FNV-1a of each key, folded.
export function keys(text: string): number {
  let all = 0;
  let h = 0x811c9dc5 | 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 10) {
      all = (Math.imul(all, 31) + h) | 0;
      h = 0x811c9dc5 | 0;
    } else {
      h = Math.imul(h ^ c, 16777619);
    }
  }
  return all;
}
