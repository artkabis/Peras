# The spring of Mnemosyne: the conversation and its Markdown

_French translation: [../fr/mnemosyne.md](../fr/mnemosyne.md)._

The statement that the scene L3 of [decision 0052](decisions/0052-beside-javascript.md) rests on: the conversation every version shows, and the subset of Markdown every version turns into HTML. It is written once, here; the TypeScript ([`examples/mnemosyne/src/markdown.ts`](../../examples/mnemosyne/src/markdown.ts)) and the Peras ([`examples/mnemosyne/src/markdown.peras`](../../examples/mnemosyne/src/markdown.peras)) are both written from it, and must give the same HTML, byte for byte (grid line G8 of [decision 0054](decisions/0054-method-of-the-benchmarks.md)).

## The conversation

[`examples/mnemosyne/src/conversation.ts`](../../examples/mnemosyne/src/conversation.ts): message `i` of the conversation of seed `s` is drawn from `lowbias32` (Wellons, 2018), the garden's hash, by a stream of draws seeded with `s × 1000003 + i`, so that a message can be made again alone. An even message is a question, one line; an odd one is an answer: a paragraph, then up to three blocks among a fenced block of code, a table, a list, a numbered list and a paragraph. Its text holds code spans, strong text, the characters `<`, `&` and `"` that must be escaped, and letters outside ASCII. The scene's conversation is that of seed 54, at 500, 5,000 and 20,000 messages; the first 200 messages' JSON has the SHA-256 `9552f8a3…0a2ee7`, which a test keeps.

## The subset of Markdown

A subset of CommonMark (CommonMark Spec 0.31.2), stated so that it can be written alike in a language that counts strings in UTF-16 units and in one that counts them in bytes: a renderer only splits on ASCII markers, compares prefixes and trims; it never indexes a string. To trim is to take off both ends the spaces, tabs, carriage returns and line feeds, and only them.

A message is cut into lines at each line feed. From the first line, each line opens one block:

1. **A fenced block of code**: a line that starts with three backticks. What follows them, trimmed, is its language, if any. The lines after it, up to a line that is three backticks once trimmed, or up to the end, are its text, joined by line feeds: `<pre><code class="language-L">text</code></pre>`, the text escaped, the attribute written only when there is a language.
2. **A table**: a line that starts with `|`, followed by a line of separators. A line's cells are what lies between its `|`, each trimmed, the first piece left out, and the last one too when the trimmed line ends with `|`. A line of separators has at least one cell, and each cell is not empty and is nothing but `-` and `:` once trimmed. The first line gives the head, `<th>`; each following line that starts with `|` gives a row, `<td>`: `<table><thead><tr>…</tr></thead><tbody><tr>…</tr>…</tbody></table>`. A line that starts with `|` and is not followed by a line of separators is text.
3. **A list**: lines that start with `- `: `<ul><li>…</li>…</ul>`, each item what follows `- `, trimmed.
4. **A numbered list**: lines that start with a number in its canonical form, the digits of a non-negative `i32` with no sign, no space and no leading zero, followed by `. `: `<ol><li>…</li>…</ol>`, each item what follows the first `. `, trimmed. A blank line between two items ends the list.
5. **A blank line**, empty once trimmed, ends the paragraph under way.
6. **Any other line** is text: trimmed, it joins the paragraph under way, after a space. A paragraph ends at a blank line, at the opening of another block, or at the end: `<p>…</p>`.

Blocks are written one after the other, with nothing between them.

**Inline text**, in a paragraph, an item or a cell. It is cut at each backtick: the pieces of odd rank are code, `<code>…</code>`, their text escaped; the others are text, escaped, then cut at each `**`, whose pieces of odd rank are `<strong>…</strong>`. A marker without its pair, the last backtick or the last `**` when their number is odd, is written as it is, its piece as text. Strong text does not cross a code span.

**To escape** is to write `&` as `&amp;`, then `<` as `&lt;`, `>` as `&gt;` and `"` as `&quot;`.

## What holds it

- [`examples/mnemosyne/test/cases.ts`](../../examples/mnemosyne/test/cases.ts): 22 messages written by hand at the edges of this statement, each with the HTML it gives; [`test/markdown.test.ts`](../../examples/mnemosyne/test/markdown.test.ts) checks the TypeScript against them, and the conversation's digest.
- [`e2e/markdown.test.ts`](../../examples/mnemosyne/e2e/markdown.test.ts): the Peras module, built for production by the release `perasc`, gives the same HTML as the cases and as the TypeScript, on 3,000 messages of the conversation.
- Broken on purpose before it was kept (finding M015): `<strong>` written `<b>` in the Peras made 2,835 of the 3,020 messages differ; the canonical form of a number left out made 2 differ, both cases written by hand, which is why they are kept.

## Written as a user would

The Peras was first written with a `.copy()` wherever a string was given to a function, as a guard; without any, the checker accepts it, the HTML is the same, and the module is 324 bytes smaller, 16,528 bytes: the compiler lends the strings itself. The version kept is the one without. No diagnostic was met; the two renderers have the same structure, function for function, except one: the TypeScript's `flush` is a closure that writes a `let` of its function, which Peras refuses (E0251, as [Peras as it is today](../../agents/today.md) says), so the Peras writes out at each place what it does.
