import lines from "./guide.json";
import { french } from "./lang.ts";
import type { Sound } from "./sound.ts";

// The voice that says what is on the screen, and its words written under it: a
// recording a stop, in English and in French. The browser's own voice is not
// used: some phones have none.

/** What is said at a stop: its sentences, when each begins, and how long the
 * whole is, in seconds. */
export interface Told {
  said: string[];
  at: number[];
  long: number;
}
export const guide = lines as Record<string, Record<"en" | "fr", Told> | undefined>;
const LANGUAGE = french ? "fr" : "en";
/** Seconds before the first word, for the music to bow, and after the last,
 * for its sentence to be read. */
const FIRST = 0.35;
const STAY = 1.1;

/** Seconds a stop is given so that it is told whole, its coming and its going
 * counted. */
export const needed = (id: string): number =>
  (guide[id]?.[LANGUAGE].long ?? 0) + FIRST + STAY + 1.6;

export interface Guide {
  readonly on: boolean;
  turn(on: boolean): void;
  /** Whether this stop is still to be told. */
  waits(id: string): boolean;
  /** Seconds until all is said, 0 where nothing is being told. */
  readonly left: number;
  /** A picture later: the stop one is at, null while one does something else;
   * whether it may be told now; and the one to have ready after it. */
  step(at: string | null, now: boolean, after: string): void;
}

export function guided(sound: Sound, write: (words: string) => void): Guide {
  let on = true;
  const recorded = new Map<string, Promise<AudioBuffer | null>>();
  let telling: {
    id: string;
    from: number;
    source: AudioBufferSourceNode | null;
    gain: GainNode;
  } | null = null;
  /** The stop one is at, and whether it was told: once is enough, until one
   * comes back to it. */
  let [place, told] = ["", false];

  const fetched = (id: string, context: AudioContext): Promise<AudioBuffer | null> => {
    const known = recorded.get(id);
    if (known !== undefined) return known;
    // Without its recording a stop still has its words.
    const asked = fetch(new URL(`./voice/${LANGUAGE}/${id}.mp3`, document.baseURI))
      .then((answer) => (answer.ok ? answer.arrayBuffer() : Promise.reject(new Error(id))))
      .then((data) => context.decodeAudioData(data))
      .catch(() => null);
    recorded.set(id, asked);
    // Two are enough: the one that is told, and the next.
    for (const old of recorded.keys()) if (recorded.size > 3) recorded.delete(old);
    return asked;
  };
  function hush(): void {
    const stage = sound.stage;
    if (telling === null || stage === null) return;
    const now = stage.context.currentTime;
    telling.gain.gain.setTargetAtTime(0, now, 0.07);
    telling.source?.stop(now + 0.5);
    telling = null;
    write("");
    sound.bow(false);
  }
  function tell(id: string, stage: NonNullable<Sound["stage"]>): void {
    const { context, voice } = stage;
    const gain = context.createGain();
    gain.connect(voice);
    const mine = { id, from: Infinity, source: null as AudioBufferSourceNode | null, gain };
    telling = mine;
    sound.bow(true);
    void fetched(id, context).then((buffer) => {
      if (telling !== mine) return;
      mine.from = context.currentTime + FIRST;
      if (buffer === null) return;
      mine.source = context.createBufferSource();
      mine.source.buffer = buffer;
      mine.source.connect(gain);
      mine.source.start(mine.from);
    });
  }
  return {
    get on() {
      return on && sound.on;
    },
    turn(wanted) {
      on = wanted;
      if (!on) hush();
      told = false;
    },
    waits: (id) => on && sound.on && !(told && place === id),
    get left() {
      const [line, stage] = [telling === null ? undefined : guide[telling.id], sound.stage];
      if (telling === null || line === undefined || stage === null) return 0;
      const gone = telling.from === Infinity ? 0 : stage.context.currentTime - telling.from;
      return Math.max(0, line[LANGUAGE].long + STAY - gone);
    },
    step(at, now, after) {
      const stage = sound.stage;
      if (!on || !sound.on || stage === null) {
        hush();
        return;
      }
      if (telling !== null && telling.id !== at) hush();
      if (at === null) return;
      if (at !== place) [place, told] = [at, false];
      if (now && !told) {
        told = true;
        tell(at, stage);
      }
      if (telling === null) return;
      const line = guide[telling.id]?.[LANGUAGE];
      const gone = stage.context.currentTime - telling.from;
      if (line === undefined || gone > line.long + STAY) {
        telling = null;
        write("");
        sound.bow(false);
        void fetched(after, stage.context);
      } else {
        // The music comes back as the last word leaves.
        if (gone > line.long) sound.bow(false);
        const which = line.at.findLastIndex((from) => gone >= from - 0.05);
        write(line.said[which] ?? "");
      }
    },
  };
}
