import { square } from "./hello.peras";

const result = document.getElementById("result");
if (result !== null) result.textContent = `square(12) = ${String(square(12))}`;
