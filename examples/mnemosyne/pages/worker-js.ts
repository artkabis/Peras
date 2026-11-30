import { render } from "../src/markdown.ts";
import { serve } from "./worker.ts";

serve(render, () => 0);
