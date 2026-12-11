// What the extension asks of Peras, whichever way it asks (decision 0061):
// positions are `line:column`, both from 1, the column in characters, as
// `perasc serve` gives them.

/** A position and its end, as `perasc --json` writes a range. */
export interface Range {
  start: { line: number; column: number };
  end: { line: number; column: number };
}

/** An error as `perasc check --json` writes it, the fields read here. */
export interface Item {
  code: string;
  severity: string;
  message: { text: string };
  labels: { primary: boolean; range: Range; message?: { text: string } }[];
  cause?: { text: string };
  fix?: { message: { text: string } };
}

export interface Diagnostics {
  items: Item[];
}

export interface Hover {
  name: string;
  what: string;
  type: string;
}

export interface Located {
  file: string;
  at: string;
}

export interface Symbols {
  symbols: { name: string; what: string; line: number }[];
}

/** The questions of an editor. */
export interface Backend {
  /** The process that answers, whose time and memory are measured. */
  readonly pid: number | undefined;
  change(file: string, text: string): Promise<void>;
  close(file: string): Promise<void>;
  diagnostics(file: string): Promise<Diagnostics>;
  hover(file: string, at: string): Promise<Hover | null>;
  definition(file: string, at: string): Promise<Located | null>;
  references(file: string, at: string): Promise<string[]>;
  symbols(file: string): Promise<Symbols>;
  completion(file: string, at: string): Promise<string[]>;
  /** The file as `perasc fmt` prints it, `null` when unchanged or refused. */
  format(file: string): Promise<string | null>;
  dispose(): void;
}
