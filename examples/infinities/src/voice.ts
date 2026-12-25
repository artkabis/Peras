// A tour read aloud (I105): the browser's own voice says each stop, with no
// dependency, where a browser has one.

/** A text as a voice says it, sentence by sentence: a voice reads raised
 * figures badly, so powers of ten are said in words; and some stop partway
 * through a long text. */
export function spoken(text: string, french: boolean): string[] {
  const words = text.replace(/(⁻?)([⁰¹²³⁴-⁹]+)/g, (_, minus: string, figures: string) => {
    const less = minus === "" ? "" : french ? "moins " : "minus ";
    return `${french ? " puissance " : " to the "}${less}${figures.normalize("NFKC")}`;
  });
  return words.split(/(?<=[.!?…])\s+/).filter((part) => part !== "");
}

/** Says the parts one after another in `voice`, then calls `done`; where a
 * voice never tells that it has ended, once it must have. Where the browser
 * cannot speak, as with no voice installed, it calls `failed` instead. Returns
 * what stops it. */
export function speak(
  voice: SpeechSynthesis,
  parts: readonly string[],
  lang: string,
  done: () => void,
  failed: () => void,
): () => void {
  let on = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const next = (at: number): void => {
    const part = parts[at];
    if (!on) return;
    if (part === undefined) {
      on = false;
      done();
      return;
    }
    const said = new SpeechSynthesisUtterance(part);
    said.lang = lang;
    let ended = false;
    const end = (): void => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      next(at + 1);
    };
    said.onend = end;
    said.onerror = (e) => {
      // A voice hushed on purpose says so too.
      if (e.error === "canceled" || e.error === "interrupted") end();
      else if (on && !ended) {
        [on, ended] = [false, true];
        clearTimeout(timer);
        failed();
      }
    };
    // Some fifteen letters a second, and as long again to spare.
    timer = setTimeout(end, 3000 + 130 * part.length);
    voice.speak(said);
  };
  voice.cancel();
  next(0);
  return () => {
    on = false;
    clearTimeout(timer);
    voice.cancel();
  };
}
