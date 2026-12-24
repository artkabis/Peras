// Planck's law as an eye sees it.

/** The colour of a body at `kelvin`, its light seen by an eye: Planck's law
 * through the eye's three responses (Wyman, Sloan and Shirley, 2013), as
 * linear red, green and blue, the brightest 1. */
export function glow(kelvin: number): [number, number, number] {
  const bell = (l: number, m: number, below: number, above: number): number =>
    Math.exp(-0.5 * ((l - m) * (l < m ? below : above)) ** 2);
  let [x, y, z] = [0, 0, 0];
  for (let l = 380; l <= 780; l += 5) {
    const m = l * 1e-9;
    // Over its value at 560 nm, so that no exponential is out of reach.
    const e = 0.01438777 / kelvin;
    const power = (560 / l) ** 5 * (Math.expm1(e / 560e-9) / Math.expm1(e / m));
    const light = Number.isFinite(power) ? power : (560 / l) ** 5 * Math.exp(e / 560e-9 - e / m);
    x +=
      light *
      (1.056 * bell(l, 599.8, 0.0264, 0.0323) +
        0.362 * bell(l, 442, 0.0624, 0.0374) -
        0.065 * bell(l, 501.1, 0.049, 0.0382));
    y += light * (0.821 * bell(l, 568.8, 0.0213, 0.0247) + 0.286 * bell(l, 530.9, 0.0613, 0.0322));
    z += light * (1.217 * bell(l, 437, 0.0845, 0.0278) + 0.681 * bell(l, 459, 0.0385, 0.0725));
  }
  const rgb = [
    3.2406 * x - 1.5372 * y - 0.4986 * z,
    -0.9689 * x + 1.8758 * y + 0.0415 * z,
    0.0557 * x - 0.204 * y + 1.057 * z,
  ].map((c) => Math.max(0, c));
  const most = Math.max(...rgb, 1e-9);
  return [(rgb[0] ?? 0) / most, (rgb[1] ?? 0) / most, (rgb[2] ?? 0) / most];
}
