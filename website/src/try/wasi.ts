// Option w2 of decision 0072: the WASI calls `perasc` built for
// wasm32-wasip1 makes, written by hand over a file system held in memory.
// Only what `perasc` imports is here; any other call is a link error, so a
// new import is seen at once rather than guessed.

const ERRNO_SUCCESS = 0;
const ERRNO_BADF = 8;
const ERRNO_EXIST = 20;
const ERRNO_INVAL = 28;
const ERRNO_ISDIR = 31;
const ERRNO_NOENT = 44;
const ERRNO_NOTDIR = 54;

const FILETYPE_CHARACTER_DEVICE = 2;
const FILETYPE_DIRECTORY = 3;
const FILETYPE_REGULAR_FILE = 4;

const OFLAGS_CREAT = 1;
const OFLAGS_DIRECTORY = 2;
const OFLAGS_EXCL = 4;
const OFLAGS_TRUNC = 8;

/** The program asked to stop, with its exit code. */
export class Exit extends Error {
  readonly code: number;
  constructor(code: number) {
    super(`exit ${String(code)}`);
    this.code = code;
  }
}

interface Open {
  path: string;
  position: number;
  directory: boolean;
}

/** A file system of absolute paths, each a file's bytes or a directory. */
export class Files {
  readonly files = new Map<string, Uint8Array>();
  readonly directories = new Set<string>(["/"]);

  write(path: string, data: Uint8Array | string): void {
    this.files.set(path, typeof data === "string" ? new TextEncoder().encode(data) : data);
    for (let at = path.lastIndexOf("/"); at > 0; at = path.lastIndexOf("/", at - 1)) {
      this.directories.add(path.slice(0, at));
    }
  }
}

/** Joins a path relative to a directory, `.` and `..` resolved. */
function join(base: string, path: string): string {
  const parts: string[] = [];
  for (const part of `${path.startsWith("/") ? "" : base}/${path}`.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return `/${parts.join("/")}`;
}

/**
 * Runs a module of WASI's preview 1 to its end: `args` as its arguments,
 * `files` as its file system under the preopened directory `/`, what it
 * writes on its standard output and error returned with its exit code.
 */
export function run(
  module: WebAssembly.Module,
  args: string[],
  files: Files,
): { code: number; stdout: string; stderr: string; memory: number } {
  // The module's memory, known once it is instantiated.
  const held: { memory?: WebAssembly.Memory } = {};
  const view = (): DataView => {
    if (held.memory === undefined) throw new Error("no memory yet");
    return new DataView(held.memory.buffer);
  };
  const bytes = (ptr: number, len: number): Uint8Array<ArrayBuffer> => {
    if (held.memory === undefined) throw new Error("no memory yet");
    return new Uint8Array(held.memory.buffer, ptr, len);
  };
  const text = (ptr: number, len: number): string => new TextDecoder().decode(bytes(ptr, len));
  const out: number[][] = [[], [], []];
  const fds = new Map<number, Open>([[3, { path: "/", position: 0, directory: true }]]);
  let next = 4;
  const encoded = args.map((arg) => new TextEncoder().encode(`${arg}\0`));

  /** Writes a filestat for a file of `type` and `size` at `ptr`. */
  const filestat = (ptr: number, type: number, size: number): void => {
    const v = view();
    for (let i = 0; i < 64; i += 8) v.setBigUint64(ptr + i, 0n, true);
    v.setUint8(ptr + 16, type);
    v.setBigUint64(ptr + 32, BigInt(size), true);
  };
  /** The kind and size of what is at `path`, or undefined when nothing is. */
  const stat = (path: string): [number, number] | undefined => {
    if (files.directories.has(path)) return [FILETYPE_DIRECTORY, 0];
    const data = files.files.get(path);
    return data === undefined ? undefined : [FILETYPE_REGULAR_FILE, data.length];
  };
  /** Each iovec at `iovs`: its address and length. */
  const iovecs = (iovs: number, count: number): [number, number][] => {
    const v = view();
    return Array.from({ length: count }, (_, i) => [
      v.getUint32(iovs + i * 8, true),
      v.getUint32(iovs + i * 8 + 4, true),
    ]);
  };

  const wasi = {
    args_sizes_get(argc: number, size: number): number {
      view().setUint32(argc, encoded.length, true);
      view().setUint32(
        size,
        encoded.reduce((sum, arg) => sum + arg.length, 0),
        true,
      );
      return ERRNO_SUCCESS;
    },
    args_get(argv: number, buffer: number): number {
      let at = buffer;
      encoded.forEach((arg, i) => {
        view().setUint32(argv + i * 4, at, true);
        bytes(at, arg.length).set(arg);
        at += arg.length;
      });
      return ERRNO_SUCCESS;
    },
    environ_sizes_get(count: number, size: number): number {
      view().setUint32(count, 0, true);
      view().setUint32(size, 0, true);
      return ERRNO_SUCCESS;
    },
    environ_get(): number {
      return ERRNO_SUCCESS;
    },
    random_get(ptr: number, len: number): number {
      crypto.getRandomValues(bytes(ptr, len));
      return ERRNO_SUCCESS;
    },
    clock_time_get(_id: number, _precision: bigint, time: number): number {
      view().setBigUint64(time, BigInt(Math.round(performance.now() * 1e6)), true);
      return ERRNO_SUCCESS;
    },
    fd_close(fd: number): number {
      return fds.delete(fd) ? ERRNO_SUCCESS : ERRNO_BADF;
    },
    fd_fdstat_get(fd: number, ptr: number): number {
      const v = view();
      for (let i = 0; i < 24; i += 8) v.setBigUint64(ptr + i, 0n, true);
      if (fd <= 2) v.setUint8(ptr, FILETYPE_CHARACTER_DEVICE);
      else {
        const open = fds.get(fd);
        if (open === undefined) return ERRNO_BADF;
        v.setUint8(ptr, open.directory ? FILETYPE_DIRECTORY : FILETYPE_REGULAR_FILE);
      }
      v.setBigUint64(ptr + 8, 0xffffffffn, true);
      v.setBigUint64(ptr + 16, 0xffffffffn, true);
      return ERRNO_SUCCESS;
    },
    fd_filestat_get(fd: number, ptr: number): number {
      if (fd <= 2) {
        filestat(ptr, FILETYPE_CHARACTER_DEVICE, 0);
        return ERRNO_SUCCESS;
      }
      const open = fds.get(fd);
      const found = open === undefined ? undefined : stat(open.path);
      if (found === undefined) return ERRNO_BADF;
      filestat(ptr, found[0], found[1]);
      return ERRNO_SUCCESS;
    },
    fd_prestat_get(fd: number, ptr: number): number {
      if (fd !== 3) return ERRNO_BADF;
      view().setUint32(ptr, 0, true);
      view().setUint32(ptr + 4, 1, true);
      return ERRNO_SUCCESS;
    },
    fd_prestat_dir_name(fd: number, ptr: number, len: number): number {
      if (fd !== 3 || len < 1) return ERRNO_BADF;
      bytes(ptr, 1).set([0x2f]);
      return ERRNO_SUCCESS;
    },
    fd_read(fd: number, iovs: number, count: number, read: number): number {
      const open = fds.get(fd);
      if (fd === 0) {
        view().setUint32(read, 0, true);
        return ERRNO_SUCCESS;
      }
      if (open === undefined) return ERRNO_BADF;
      if (open.directory) return ERRNO_ISDIR;
      const data = files.files.get(open.path) ?? new Uint8Array();
      let total = 0;
      for (const [ptr, len] of iovecs(iovs, count)) {
        const chunk = data.subarray(open.position, open.position + len);
        bytes(ptr, chunk.length).set(chunk);
        open.position += chunk.length;
        total += chunk.length;
        if (chunk.length < len) break;
      }
      view().setUint32(read, total, true);
      return ERRNO_SUCCESS;
    },
    fd_write(fd: number, iovs: number, count: number, written: number): number {
      let total = 0;
      const chunks = iovecs(iovs, count).map(([ptr, len]) => bytes(ptr, len).slice());
      for (const chunk of chunks) total += chunk.length;
      const stream = out[fd];
      if (fd <= 2 && stream !== undefined) {
        for (const chunk of chunks) for (const byte of chunk) stream.push(byte);
      } else {
        const open = fds.get(fd);
        if (open === undefined || open.directory) return ERRNO_BADF;
        const old = files.files.get(open.path) ?? new Uint8Array();
        const grown = new Uint8Array(Math.max(old.length, open.position + total));
        grown.set(old);
        for (const chunk of chunks) {
          grown.set(chunk, open.position);
          open.position += chunk.length;
        }
        files.files.set(open.path, grown);
      }
      view().setUint32(written, total, true);
      return ERRNO_SUCCESS;
    },
    path_create_directory(fd: number, ptr: number, len: number): number {
      const base = fds.get(fd);
      if (base === undefined) return ERRNO_BADF;
      const path = join(base.path, text(ptr, len));
      if (stat(path) !== undefined) return ERRNO_EXIST;
      files.directories.add(path);
      return ERRNO_SUCCESS;
    },
    path_filestat_get(fd: number, _flags: number, ptr: number, len: number, buf: number): number {
      const base = fds.get(fd);
      if (base === undefined) return ERRNO_BADF;
      const found = stat(join(base.path, text(ptr, len)));
      if (found === undefined) return ERRNO_NOENT;
      filestat(buf, found[0], found[1]);
      return ERRNO_SUCCESS;
    },
    path_open(
      fd: number,
      _dirflags: number,
      ptr: number,
      len: number,
      oflags: number,
      _rights: bigint,
      _inheriting: bigint,
      _fdflags: number,
      opened: number,
    ): number {
      const base = fds.get(fd);
      if (base === undefined) return ERRNO_BADF;
      const path = join(base.path, text(ptr, len));
      const found = stat(path);
      if (found !== undefined && (oflags & OFLAGS_EXCL) !== 0) return ERRNO_EXIST;
      if (found === undefined) {
        if ((oflags & OFLAGS_CREAT) === 0) return ERRNO_NOENT;
        const parent = path.slice(0, Math.max(1, path.lastIndexOf("/")));
        if (!files.directories.has(parent)) return ERRNO_NOENT;
        files.files.set(path, new Uint8Array());
      } else if ((oflags & OFLAGS_DIRECTORY) !== 0 && found[0] !== FILETYPE_DIRECTORY) {
        return ERRNO_NOTDIR;
      } else if ((oflags & OFLAGS_TRUNC) !== 0 && found[0] === FILETYPE_REGULAR_FILE) {
        files.files.set(path, new Uint8Array());
      }
      const fdNew = next++;
      fds.set(fdNew, { path, position: 0, directory: files.directories.has(path) });
      view().setUint32(opened, fdNew, true);
      return ERRNO_SUCCESS;
    },
    path_readlink(): number {
      return ERRNO_INVAL;
    },
    proc_exit(code: number): never {
      throw new Exit(code);
    },
  };

  const instance = new WebAssembly.Instance(module, { wasi_snapshot_preview1: wasi });
  const exported = instance.exports as { memory: WebAssembly.Memory; _start: () => void };
  held.memory = exported.memory;
  let code = 0;
  try {
    exported._start();
  } catch (error) {
    if (error instanceof Exit) code = error.code;
    else throw error;
  }
  const decode = (fd: number): string => new TextDecoder().decode(new Uint8Array(out[fd] ?? []));
  return { code, stdout: decode(1), stderr: decode(2), memory: exported.memory.buffer.byteLength };
}
