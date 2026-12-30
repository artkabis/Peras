import { onTestFinished } from "vitest";

/** Under this, in milliseconds, a test says nothing. */
const LONG = 10_000;

/**
 * Tells where the time of a test goes: call what it gives when a step is done.
 * A long test prints the seconds of each of its steps, those of one name added
 * up, and since the last: the machines of the CI differ by two from one hour to
 * the next, and a test that takes half its limit one day passes it another
 * (findings M116 and M125).
 */
export function steps(test: string): (done: string) => void {
  const from = performance.now();
  const took = new Map<string, number>();
  let last = from;
  onTestFinished(() => {
    const now = performance.now();
    if (now - from < LONG) return;
    const told = [...took, ["since", now - last] as const].map(
      ([step, ms]) => `${step} ${(ms / 1000).toFixed(1)}`,
    );
    console.log(`${test}: ${((now - from) / 1000).toFixed(0)} s, of which ${told.join(", ")}`);
  });
  return (done) => {
    const now = performance.now();
    took.set(done, (took.get(done) ?? 0) + now - last);
    last = now;
  };
}

/**
 * Draws nothing, in a page of which no pixel is looked at: these machines have
 * no graphics card, and drawn, one test took 103 seconds of its 120 in the CI,
 * and more the day the runner was slower (finding M116).
 */
export function undrawn(): void {
  const all = WebGL2RenderingContext.prototype;
  all.drawArrays = () => undefined;
  all.drawArraysInstanced = () => undefined;
  all.drawElements = () => undefined;
  all.drawElementsInstanced = () => undefined;
}
