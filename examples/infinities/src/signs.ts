// The words and signs of the tunnel, written once with the page's own letters
// on a square of eight rows and two columns: on its left the names painted on
// the magnets and on the wall, of which only the ink is read; on its right
// the plates, whole.

import { tr } from "./lang.ts";

const SIDE = 1024;
const [WIDE, HIGH] = [SIDE / 2, SIDE / 8];

export function signs(): HTMLCanvasElement {
  const paper = document.createElement("canvas");
  [paper.width, paper.height] = [SIDE, SIDE];
  const pen = paper.getContext("2d");
  if (pen === null) return paper;
  pen.textBaseline = "middle";
  pen.lineCap = pen.lineJoin = "round";
  /** Draws in a cell of the square, and nowhere else. */
  const cell = (x: number, y: number, wide: number, high: number, draw: () => void): void => {
    pen.save();
    pen.beginPath();
    pen.rect(x, y, wide, high);
    pen.clip();
    pen.translate(x, y);
    draw();
    pen.restore();
  };
  const words = (
    text: string,
    size: number,
    colour: string,
    [x, y, wide]: [number, number, number],
    weight = 700,
  ): void => {
    pen.font = `${String(weight)} ${String(size)}px Inter, "Helvetica Neue", Arial, sans-serif`;
    pen.fillStyle = colour;
    pen.fillText(text, x, y, wide);
  };
  const line = (width: number, ...points: [number, number][][]): void => {
    pen.lineWidth = width;
    pen.beginPath();
    for (const all of points)
      for (const [i, [x, y]] of all.entries()) {
        if (i === 0) pen.moveTo(x, y);
        else pen.lineTo(x, y);
      }
    pen.stroke();
  };

  const dipole = tr("DIPOLE", "DIPÔLE");
  for (const [i, number] of ["0731", "0732", "0733"].entries())
    cell(0, i * HIGH, WIDE, HIGH, () => {
      words(`${dipole}  ${number}`, 74, "#fff", [14, HIGH / 2 + 4, WIDE - 28]);
    });
  cell(0, 4 * HIGH, WIDE, HIGH, () => {
    words(tr("SECTOR 8‑1", "SECTEUR 8‑1"), 88, "#fff", [10, HIGH / 2 + 4, WIDE - 20], 800);
  });

  // The way out, how far, and somebody who goes there.
  cell(WIDE, 2 * HIGH, WIDE, 2 * HIGH, () => {
    const pale = "#f4f6f2";
    pen.fillStyle = pale;
    pen.fillRect(0, 0, WIDE, 2 * HIGH);
    pen.fillStyle = "#0b7a43";
    pen.fillRect(10, 10, WIDE - 20, 2 * HIGH - 20);
    pen.strokeStyle = pen.fillStyle = pale;
    pen.beginPath();
    pen.arc(112, 62, 17, 0, 7);
    pen.fill();
    line(
      20,
      [
        [108, 92],
        [92, 146],
        [128, 170],
        [120, 214],
      ],
      [
        [92, 146],
        [74, 184],
        [40, 186],
      ],
    );
    line(
      14,
      [
        [104, 98],
        [66, 110],
        [54, 140],
      ],
      [
        [108, 98],
        [140, 126],
        [166, 114],
      ],
    );
    line(
      22,
      [
        [210, 92],
        [330, 92],
      ],
      [
        [290, 52],
        [332, 92],
        [290, 132],
      ],
    );
    words(tr("EXIT", "SORTIE"), 46, pale, [356, 94, 130], 800);
    words(tr("1,650 m", "1 650 m"), 62, pale, [206, 190, 280]);
  });

  // Beware of the cold.
  cell(WIDE, 4 * HIGH, WIDE / 2, 4 * HIGH, () => {
    const [w, top] = [WIDE / 2, 141];
    pen.fillStyle = "#e9e9e4";
    pen.fillRect(0, 0, w, 4 * HIGH);
    pen.strokeStyle = "#17181a";
    pen.fillStyle = "#f5c518";
    pen.lineWidth = 16;
    pen.beginPath();
    pen.moveTo(w / 2, top + 12);
    pen.lineTo(w - 14, top + 222);
    pen.lineTo(14, top + 222);
    pen.closePath();
    pen.stroke();
    pen.fill();
    const [x, y, r] = [w / 2, top + 150, 54];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      const fork: [number, number] = [x + 0.62 * r * s, y + 0.62 * r * c];
      line(9, [
        [x, y],
        [x + r * s, y + r * c],
      ]);
      for (const side of [-0.5, 0.5])
        line(9, [fork, [fork[0] + 18 * Math.sin(a + side), fork[1] + 18 * Math.cos(a + side)]]);
    }
    words(tr("COLD", "FROID"), 52, "#17181a", [46, 62, w - 92], 800);
    words(tr("HELIUM −271 °C", "HÉLIUM −271 °C"), 30, "#17181a", [16, 440, w - 32], 700);
  });
  return paper;
}
