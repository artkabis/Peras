// The rules of the time zones are the engine's: how far a zone's clocks are
// ahead of UTC at an instant, in milliseconds. NaN when the engine does not
// know the zone, or the instant is out of its range.
/** @type {Map<string, Intl.DateTimeFormat>} */
const formats = new Map();

/** @param {number} ms @param {string} zone */
export function offsetAt(ms, zone) {
  let format = formats.get(zone);
  try {
    if (format === undefined) {
      format = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" });
      formats.set(zone, format);
    }
    // `8/16/1906, GMT+00:09:21`, or `GMT` alone for no offset.
    const text = format.format(ms);
    const at = text.lastIndexOf("GMT") + 3;
    if (at === text.length) return 0;
    const [hours = 0, minutes = 0, seconds = 0] = text
      .slice(at + 1)
      .split(":")
      .map(Number);
    const offset = ((hours * 60 + minutes) * 60 + seconds) * 1000;
    return text[at] === "-" ? -offset : offset;
  } catch {
    return NaN;
  }
}

export const localZone = () => new Intl.DateTimeFormat().resolvedOptions().timeZone;

export const epochNow = () => Date.now();
