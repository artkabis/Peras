import type { Ask, Played } from "./band.ts";
import Band from "./band.ts?worker&inline";

// What is heard. Peras plays each stop, a round of four chords that goes on for
// ever; here the rounds are laid on one clock and flow into one another as the
// picture does. Nothing sounds and nothing is computed until a reader asks for
// it.

/** Samples a second, as score.peras has them. */
export const RATE = 32000;
/** Seconds in a round. */
const ROUND = 524288 / RATE;
/** What is heard once: two protons that meet, the first light, a star that is
 * torn, and the bell a finger rings. */
export const SHOCK = 0;
export const DAWN = 1;
export const STAR = 2;
const BELL = 3;
/** Seconds of held breath before the shock itself, and of groan before the star
 * is nearest. */
export const BREATH = 1.28;
export const GROAN = 3.4;
/** How far the music goes down under the voice. */
const UNDER = 0.34;

export interface Scene {
  /** The stops the eye is between, and how far from one to the other. */
  from: number;
  to: number;
  done: number;
  /** The stop the ring is asked to be at, and the one it comes to next. */
  goal: number;
  after: number;
  /** Turns of the ring a second: far more than the journey's own when one
   * travels. */
  speed: number;
  /** How much a hole feeds, 0 to 1. */
  fed: number;
  /** How fast a finger goes through matter, and where, from -1 to 1. */
  finger: { speed: number; x: number; y: number };
}
/** Off; held by the browser until one touches the page; its first music being
 * computed; or heard. */
export type State = "off" | "held" | "tuning" | "heard";
export interface Sound {
  readonly on: boolean;
  readonly state: State;
  /** Turned on in the hand's own gesture, or a browser keeps it silent. */
  turn(on: boolean): void;
  step(scene: Scene, dt: number): void;
  /** Plays once one of the above; whether it could. */
  once(which: number, loud: number): boolean;
  /** Has one of them ready. */
  ready(which: number): void;
  /** Seconds between a sound that is started and the same sound heard: what
   * falls with the picture sets out that much before it. */
  readonly late: number;
  /** Says a recording over the music, which bows; null until it is turned on. */
  readonly stage: { context: AudioContext; voice: AudioNode } | null;
  bow(under: boolean): void;
}

interface Round {
  buffer: AudioBuffer;
  source: AudioBufferSourceNode | null;
  gain: GainNode;
  level: number;
}

/** The notes a finger rings, in half tones from the bell's own: those of the
 * motif, which go with every chord of the journey. */
const RUNG = [-12, -7, -5, 0, 5, 7, 12, 17, 19];

export function sound(failed: (why: string) => void): Sound {
  let context: AudioContext | null = null;
  let band: Worker | null = null;
  let on = false;
  let off: ReturnType<typeof setTimeout> | undefined;
  let nodes: {
    all: GainNode;
    music: GainNode;
    held: GainNode;
    voice: GainNode;
    air: { band: BiquadFilterNode; gain: GainNode };
  } | null = null;
  /** When the first round began: all are laid on it. */
  let origin = 0;
  const rounds = new Map<number, Round>();
  const blows = new Map<number, AudioBuffer>();
  const asked = new Set<string>();
  const ask = (kind: Ask["kind"], which: number): void => {
    const key = `${kind} ${String(which)}`;
    if (asked.has(key)) return;
    asked.add(key);
    band?.postMessage({ kind, which } satisfies Ask);
  };

  function begun(): AudioContext {
    try {
      return new AudioContext({ sampleRate: RATE, latencyHint: "playback" });
    } catch {
      // At its own pace, where a loudspeaker has only one.
      return new AudioContext();
    }
  }
  function open(): AudioContext {
    if (context !== null) return context;
    const made = begun();
    // On an iPhone, heard even where the ringer is off, as a film is.
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session !== undefined) session.type = "playback";
    // A browser's limiter makes up for what it takes, by itself: 3.9 decibels at
    // these settings, taken off after it.
    const [all, music, held, voice, gust, even] = [0, 1, 1, 1, 0, 0.64].map((level) => {
      const gain = made.createGain();
      gain.gain.value = level;
      return gain;
    }) as [GainNode, GainNode, GainNode, GainNode, GainNode, GainNode];
    const limit = made.createDynamicsCompressor();
    limit.threshold.value = -7;
    limit.knee.value = 5;
    limit.ratio.value = 14;
    limit.attack.value = 0.003;
    limit.release.value = 0.22;
    music.connect(held).connect(all);
    voice.connect(all);
    all.connect(limit).connect(even).connect(made.destination);
    // The air one goes through: noise, kept in a band.
    const noise = made.createBuffer(2, 3 * RATE, RATE);
    for (const side of [0, 1]) {
      const data = noise.getChannelData(side);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const wind = made.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    const filter = made.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.8;
    wind.connect(filter).connect(gust).connect(held);
    wind.start();
    nodes = { all, music, held, voice, air: { band: filter, gain: gust } };
    origin = made.currentTime + 0.1;
    context = made;
    return made;
  }
  /** The musicians come when the sound is turned on. */
  function hire(made: AudioContext, music: AudioNode): void {
    band = new Band();
    band.addEventListener("message", (e: MessageEvent<Played>) => {
      const played = e.data;
      if (played.kind === "failed") {
        failed(played.why);
        return;
      }
      const { kind, which, left, right } = played;
      const buffer = made.createBuffer(2, left.length, RATE);
      buffer.copyToChannel(left, 0);
      buffer.copyToChannel(right, 1);
      if (kind === "once") blows.set(which, buffer);
      else {
        const gain = made.createGain();
        gain.gain.value = 0;
        gain.connect(music);
        rounds.set(which, { buffer, source: null, gain, level: 0 });
      }
    });
    band.addEventListener("error", (e) => {
      failed(e.message);
    });
  }
  /** Turned off, they go, with all they played: silence costs nothing. */
  function dismiss(): void {
    band?.terminate();
    band = null;
    for (const round of rounds.values()) {
      hush(round);
      round.gain.disconnect();
    }
    for (const kept of [rounds, blows, asked]) kept.clear();
  }
  function hush(round: Round): void {
    round.source?.stop();
    round.source?.disconnect();
    round.source = null;
    round.level = 0;
  }
  const resume = (): void => {
    if (context === null) return;
    if (on && !document.hidden) void context.resume();
    else void context.suspend();
  };
  document.addEventListener("visibilitychange", resume);
  // Some hold the sound until a touch that comes after it: any will do.
  for (const touch of ["pointerup", "touchend", "click", "keydown"])
    addEventListener(
      touch,
      () => {
        if (on && context?.state !== "running") resume();
      },
      { capture: true, passive: true },
    );

  let breeze = 0;
  let rang = 0;
  /** The stop the ring is asked to be at, and for how long it has been. */
  let [goal, since] = [-1, 0];
  function ring(finger: Scene["finger"], dt: number): void {
    rang += dt;
    const bell = blows.get(BELL);
    if (context === null || nodes === null || bell === undefined || finger.speed < 0.12) return;
    if (rang < 0.34 - 0.2 * Math.min(1, finger.speed)) return;
    rang = 0;
    const which = Math.round(((finger.y + 1) / 2) * (RUNG.length - 1) + Math.random() - 0.5);
    const source = context.createBufferSource();
    source.buffer = bell;
    source.playbackRate.value = 2 ** ((RUNG[Math.max(0, Math.min(8, which))] ?? 0) / 12);
    const side = context.createStereoPanner();
    side.pan.value = Math.max(-0.9, Math.min(0.9, finger.x));
    const gain = context.createGain();
    gain.gain.value = 0.25 + 0.6 * Math.min(1, finger.speed);
    source.connect(gain).connect(side).connect(nodes.held);
    source.start();
  }

  return {
    get on() {
      return on;
    },
    get state() {
      if (!on || context === null) return "off";
      if (context.state !== "running") return "held";
      return [...rounds.values()].some((round) => round.source !== null) ? "heard" : "tuning";
    },
    get late() {
      // Not every browser says how long its loudspeaker takes.
      const { baseLatency = 0, outputLatency = 0 }: Partial<AudioContext> = context ?? {};
      return Math.min(0.2, baseLatency + outputLatency);
    },
    get stage() {
      return context === null || nodes === null ? null : { context, voice: nodes.voice };
    },
    turn(wanted) {
      on = wanted;
      clearTimeout(off);
      if (on) {
        try {
          const now = open();
          resume();
          if (nodes === null) return;
          if (band === null) hire(now, nodes.music);
          ask("once", BELL);
          nodes.all.gain.setTargetAtTime(1, now.currentTime, 0.5);
        } catch (why) {
          // A browser with no sound to give.
          failed(String(why));
        }
      } else if (context !== null) {
        nodes?.all.gain.setTargetAtTime(0, context.currentTime, 0.1);
        off = setTimeout(() => {
          resume();
          dismiss();
        }, 600);
      }
    },
    step(scene, dt) {
      if (!on || context === null || nodes === null) return;
      const now = context.currentTime;
      // The faster one goes, the louder and the higher the air, and the more the
      // music goes behind it.
      const fast = Math.min(1, Math.max(0, scene.speed - 0.012) / 0.3);
      breeze += (Math.sqrt(fast) - breeze) * (1 - Math.exp(-dt / 0.12));
      nodes.air.gain.gain.setTargetAtTime(0.13 * breeze * breeze, now, 0.04);
      nodes.air.band.frequency.setTargetAtTime(220 + 1500 * breeze, now, 0.06);
      const heard = (1 + 0.3 * scene.fed) * (1 - 0.7 * breeze);
      const { from, to, done } = scene;
      const wanted = new Map([[from, from === to ? 1 : Math.cos((done * Math.PI) / 2)]]);
      if (to !== from) wanted.set(to, Math.sin((done * Math.PI) / 2));
      // Where one stops is played first, then what comes after it: never what one
      // flies over, or the musicians would be late where one lands.
      [goal, since] = scene.goal === goal ? [goal, since + dt] : [scene.goal, 0];
      if (since > 0.15) ask("round", goal);
      if (rounds.has(goal)) ask("round", scene.after);
      const kept = [goal, scene.after, ...wanted.keys()];
      // Until its round is played, what is heard goes on.
      const there = [...wanted].filter(([stop]) => rounds.has(stop));
      const enough = there.reduce((sum, [, level]) => sum + level * level, 0) > 0.4;
      for (const [stop, round] of rounds) {
        const target = wanted.get(stop) ?? (enough ? 0 : round.level);
        round.level += (target - round.level) * (1 - Math.exp(-dt / 0.45));
        if (round.level > 0.002 && round.source === null) {
          round.source = context.createBufferSource();
          round.source.buffer = round.buffer;
          round.source.loop = true;
          round.source.connect(round.gain);
          round.source.start(now, (now - origin + ROUND) % ROUND);
        }
        round.gain.gain.setTargetAtTime(round.level * heard, now, 0.05);
        if (round.level < 0.001 && round.source !== null && target === 0) hush(round);
        // The others are let go: two megabytes a side, played again in a moment.
        if (round.source === null && !kept.includes(stop)) {
          round.gain.disconnect();
          rounds.delete(stop);
          asked.delete(`round ${String(stop)}`);
        }
      }
      ring(scene.finger, dt);
    },
    ready(which) {
      if (on) ask("once", which);
    },
    once(which, loud) {
      const buffer = blows.get(which);
      if (!on || context === null || nodes === null || buffer === undefined) return false;
      const now = context.currentTime;
      const source = context.createBufferSource();
      source.buffer = buffer;
      const gain = context.createGain();
      gain.gain.value = loud;
      source.connect(gain).connect(nodes.all);
      source.start(now);
      if (which === SHOCK && loud > 0.6) {
        // Everything holds its breath.
        const held = nodes.held.gain;
        held.cancelScheduledValues(now);
        held.setTargetAtTime(0.06, now, 0.28);
        held.setTargetAtTime(1, now + BREATH + 0.4, 1.4);
      }
      return true;
    },
    bow(under) {
      if (context === null) return;
      nodes?.music.gain.setTargetAtTime(under ? UNDER : 1, context.currentTime, under ? 0.14 : 0.6);
    },
  };
}
