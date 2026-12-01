import { render } from "../src/markdown.ts";
import { serve } from "./worker.ts";

serve(Promise.resolve({ render, memory: () => 0 }));
