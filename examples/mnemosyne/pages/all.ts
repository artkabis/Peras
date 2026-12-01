// Versions A and B of L3: every message parsed and put in the page on the
// main thread, as a page first written does; B also lets the browser skip
// the layout and paint of the messages out of view (content-visibility).
import { render } from "../src/markdown.ts";
import {
  climb,
  historyPlaced,
  lastReadable,
  loadConversation,
  watchField,
  windowChanged,
} from "./probes.ts";

export async function start(version: "A" | "B", size: number): Promise<void> {
  const history = document.getElementById("history");
  const field = document.getElementById("field");
  if (!(history instanceof HTMLElement) || !(field instanceof HTMLTextAreaElement))
    throw new Error("the page has no history or no field");
  watchField(field);
  const texts = await loadConversation(size);
  const html: string[] = [];
  for (let i = 0; i < texts.length; i++) {
    html.push(
      `<div class="msg${version === "B" ? " cv" : ""}" data-i="${String(i)}">${render(texts[i] ?? "")}</div>`,
    );
  }
  history.innerHTML = html.join("");
  history.scrollTop = history.scrollHeight;
  windowChanged(0, texts.length - 1);
  historyPlaced(version, size);
  lastReadable();
  (globalThis as unknown as { __mnClimb: (ms: number) => Promise<void> }).__mnClimb = (ms) =>
    climb(history, ms);
}
