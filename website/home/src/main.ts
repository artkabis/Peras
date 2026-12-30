// The home page's few behaviours: the living picture and its two forms, the
// tabs of the bugs, the theme and the language remembered.
import { listen } from "./bugs.apeiron";
import type { Form } from "./sky.ts";

const locale = document.body.dataset.lang === "fr" ? "fr-FR" : "en-GB";
const remember = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage may be unavailable: the choice then lasts for the page only.
  }
};

document.querySelector(".theme")?.addEventListener("click", () => {
  const root = document.documentElement;
  const dark = root.dataset.theme
    ? root.dataset.theme === "dark"
    : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
  remember("peras-theme", root.dataset.theme);
});

// The root of the site opens in the reader's language, until they choose one.
const language = document.querySelector<HTMLAnchorElement>("a.lang");
language?.addEventListener("click", () => {
  remember("peras-lang", language.dataset.lang ?? "en");
});

/** The form that is not shown. */
function other(buttons: readonly HTMLButtonElement[]): Form {
  const pressed = buttons.find((button) => button.getAttribute("aria-pressed") === "true");
  return pressed?.dataset.form === "peras" ? "apeiron" : "peras";
}

// Each race is run when it is first seen, and all again when asked. A reader who
// wants less movement finds them run, as does one whose browser runs no script.
const race = document.querySelector<HTMLElement>(".race");
if (race !== null && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const heats = [...race.querySelectorAll(".heat")];
  const eye = new IntersectionObserver(
    (seen) => {
      for (const { isIntersecting, target } of seen)
        if (isIntersecting) {
          target.classList.add("go");
          eye.unobserve(target);
        }
    },
    { threshold: 0.6 },
  );
  race.classList.add("held");
  for (const heat of heats) eye.observe(heat);
  const again = race.querySelector<HTMLButtonElement>(".again");
  if (again !== null) again.hidden = false;
  again?.addEventListener("click", () => {
    for (const heat of heats) heat.classList.remove("go");
    // Asked where it is, the page is laid out with them at rest: they start anew.
    race.getBoundingClientRect();
    for (const heat of heats) heat.classList.add("go");
  });
}

// The bugs, one at a time: the tabs are listened to in Apeiron.
const tabs = [...document.querySelectorAll<HTMLElement>("[role=tab]")];
listen(tabs.map((tab) => tab.id.replace("tab-", "")));
document.querySelector("[role=tablist]")?.addEventListener("keydown", (event) => {
  const { key } = event as KeyboardEvent;
  const at = tabs.findIndex((tab) => tab === document.activeElement);
  const next = key === "ArrowRight" ? at + 1 : key === "ArrowLeft" ? at - 1 : -1;
  if (at < 0 || (key !== "ArrowRight" && key !== "ArrowLeft")) return;
  const tab = tabs[(next + tabs.length) % tabs.length];
  tab?.focus();
  tab?.click();
});

// The picture, and what it costs on this machine, said under it.
const canvas = document.querySelector<HTMLCanvasElement>("#sky");
const live = document.querySelector<HTMLElement>("#live");
/** Draws in `canvas` and says under it, in `live`, what that costs. */
async function start(canvas: HTMLCanvasElement, live: HTMLElement): Promise<void> {
  const { sky } = await import("./sky.ts");
  const words = live.dataset.text ?? "";
  const number = (value: number, digits: number): string =>
    value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const kilo = locale === "fr-FR" ? "\u00a0Ko" : " KB";
  const show = sky(canvas, ({ grains, ms }) => {
    const module = performance
      .getEntriesByType("resource")
      .find((entry) => entry.name.endsWith(".wasm")) as PerformanceResourceTiming | undefined;
    const bytes = module?.decodedBodySize ?? 0;
    if (bytes === 0) return;
    live.textContent = words
      .replace("{grains}", number(grains, 0))
      .replace("{size}", number(bytes / 1000, 1) + kilo)
      .replace("{ms}", `${number(ms, 1)}\u00a0ms`);
  });
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("[data-form]")];
  const choose = (form: Form): void => {
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button.dataset.form === form));
    }
    show(form);
  };
  // The two forms in turn, until the reader takes one.
  let turn: ReturnType<typeof setInterval> | undefined;
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    turn = setInterval(() => {
      if (document.visibilityState === "visible") choose(other(buttons));
    }, 11_000);
  }
  const take = (form: Form): void => {
    clearInterval(turn);
    choose(form);
  };
  for (const button of buttons) {
    button.addEventListener("click", () => {
      take(button.dataset.form === "apeiron" ? "apeiron" : "peras");
    });
  }
  // A touch of the picture itself changes its form too.
  canvas.parentElement?.addEventListener("click", (event) => {
    if (event.target === canvas.parentElement || event.target === canvas) take(other(buttons));
  });
}
// A browser that cannot run the module has the page without its picture.
if (canvas !== null && live !== null) {
  start(canvas, live).catch((error: unknown) => {
    console.warn("the picture is not drawn:", error);
    document.querySelector(".forms")?.remove();
  });
}
