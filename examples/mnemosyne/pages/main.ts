// The page of L3: ?v=A…E&n=500|5000|20000 chooses the version and the size.
import { start as all } from "./all.ts";
import { mainThread, worker } from "./source.ts";
import { start as windowed } from "./window.ts";

const q = new URLSearchParams(location.search);
const v = q.get("v") ?? "A";
const n = Number(q.get("n") ?? "500");
if (v === "A" || v === "B") void all(v, n);
else if (v === "C") void windowed("C", n, mainThread);
else if (v === "D") void windowed("D", n, worker(new URL("./worker-js.js", import.meta.url)));
else void windowed("E", n, worker(new URL("./worker-peras.js", import.meta.url)));
