// @ts-expect-error: the Peras module is built by the harness beside this file.
import { render, __perasHeap } from "./markdown.js";
import { serve } from "./worker.ts";

const heap = __perasHeap as { memory?: () => number };
serve(render as (text: string) => string, () => (heap.memory ? heap.memory() : 0));
