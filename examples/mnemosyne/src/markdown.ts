// The Markdown of the spring of Mnemosyne (decision 0052, L3): a subset of
// CommonMark, stated in docs/en/mnemosyne.md, written twice from that
// statement, here and in markdown.peras, which must give the same HTML byte
// for byte. Both use only what both languages do alike: splitting on ASCII
// markers, comparing prefixes, trimming spaces, tabs, CR and LF. Neither
// indexes a string, since JavaScript counts UTF-16 units and Peras bytes.

/** Spaces, tabs, CR and LF off both ends, as Peras's `trim`. */
export function trim(s: string): string {
  return s.replace(/^[ \t\r\n]+/, "").replace(/[ \t\r\n]+$/, "");
}

export function escape(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** `**` pairs in escaped text; a marker left without its pair is text. */
export function strong(s: string): string {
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
}

/** Code spans between backticks, then strong text in what is between them. */
export function inline(s: string): string {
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

/** `1. `, `12. `: digits in their canonical form, then a dot and a space. */
export function ordered(line: string): boolean {
  const at = line.indexOf(". ");
  if (at <= 0) return false;
  const prefix = line.slice(0, at);
  const n = Number.parseInt(prefix, 10);
  return Number.isInteger(n) && n >= 0 && n <= 2147483647 && String(n) === prefix;
}

function cells(line: string): string[] {
  const parts = line.split("|");
  const last = trim(line).endsWith("|") ? parts.length - 1 : parts.length;
  const out: string[] = [];
  for (let i = 1; i < last; i++) out.push(trim(parts[i] ?? ""));
  return out;
}

function separator(line: string): boolean {
  const cs = cells(line);
  if (cs.length === 0) return false;
  for (const c of cs) {
    if (c.length === 0 || trim(c.replaceAll("-", "").replaceAll(":", "")).length !== 0)
      return false;
  }
  return true;
}

/** One message's Markdown as HTML. */
export function render(text: string): string {
  const lines = text.split("\n");
  const n = lines.length;
  let out = "";
  let para = "";
  const flush = (): void => {
    if (para.length > 0) out += `<p>${inline(para)}</p>`;
    para = "";
  };
  let i = 0;
  while (i < n) {
    const line = lines[i] ?? "";
    const bare = trim(line);
    if (line.startsWith("```")) {
      flush();
      const lang = trim(line.slice(3));
      let body = "";
      let first = true;
      i++;
      while (i < n && trim(lines[i] ?? "") !== "```") {
        if (!first) body += "\n";
        body += lines[i] ?? "";
        first = false;
        i++;
      }
      i++;
      const cls = lang.length > 0 ? ` class="language-${escape(lang)}"` : "";
      out += `<pre><code${cls}>${escape(body)}</code></pre>`;
    } else if (line.startsWith("|") && i + 1 < n && separator(lines[i + 1] ?? "")) {
      flush();
      let html = "<table><thead><tr>";
      for (const c of cells(line)) html += `<th>${inline(c)}</th>`;
      html += "</tr></thead><tbody>";
      i += 2;
      while (i < n && (lines[i] ?? "").startsWith("|")) {
        html += "<tr>";
        for (const c of cells(lines[i] ?? "")) html += `<td>${inline(c)}</td>`;
        html += "</tr>";
        i++;
      }
      out += `${html}</tbody></table>`;
    } else if (line.startsWith("- ")) {
      flush();
      let html = "<ul>";
      while (i < n && (lines[i] ?? "").startsWith("- ")) {
        html += `<li>${inline(trim((lines[i] ?? "").slice(2)))}</li>`;
        i++;
      }
      out += `${html}</ul>`;
    } else if (ordered(line)) {
      flush();
      let html = "<ol>";
      while (i < n && ordered(lines[i] ?? "")) {
        const l = lines[i] ?? "";
        html += `<li>${inline(trim(l.slice(l.indexOf(". ") + 2)))}</li>`;
        i++;
      }
      out += `${html}</ol>`;
    } else if (bare.length === 0) {
      flush();
      i++;
    } else {
      para += para.length > 0 ? ` ${bare}` : bare;
      i++;
    }
  }
  flush();
  return out;
}
