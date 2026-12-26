import * as readline from "node:readline";
import { createInterface } from "node:readline/promises";
import path from "node:path";

const useColor =
  process.stdout.isTTY && !("NO_COLOR" in process.env) && process.env.TERM !== "dumb";

function paint(code: string, s: string): string {
  return useColor ? `\x1b[${code}m${s}\x1b[0m` : s;
}

export const c = {
  bold: (s: string) => paint("1", s),
  dim: (s: string) => paint("2", s),
  red: (s: string) => paint("31", s),
  green: (s: string) => paint("32", s),
  yellow: (s: string) => paint("33", s),
  blue: (s: string) => paint("90", s),
  magenta: (s: string) => paint("37", s),
  cyan: (s: string) => paint("37", s),
};

export const check = (s: string) => c.green(`✓ ${s}`);
export const cross = (s: string) => c.red(`✗ ${s}`);
export const dot = (s: string) => c.dim(`· ${s}`);

export interface MenuOption {
  value: string;
  label: string;
  description?: string;
}

export interface Spinner {
  update(message: string): void;
  info(message: string): void;
  pause(): void;
  resume(): void;
  stop(finalMessage?: string): void;
}

export function startSpinner(message: string): Spinner {
  const canAnimate = Boolean(process.stdout.isTTY && !process.env.CI);
  let currentMessage = message;
  let stopped = false;

  if (!canAnimate) {
    console.log(`${c.cyan("›")} ${message}`);
    return {
      update(nextMessage) {
        if (stopped || nextMessage === currentMessage) return;
        currentMessage = nextMessage;
        console.log(`${c.dim("›")} ${nextMessage}`);
      },
      info(line) {
        if (!stopped) console.log(c.dim(line));
      },
      pause() {},
      resume() {},
      stop(finalMessage) {
        if (stopped) return;
        stopped = true;
        if (finalMessage) console.log(finalMessage);
      },
    };
  }

  const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
  let frame = 0;
  const render = () => {
    const width = Math.max(10, (process.stdout.columns || 80) - 4);
    const message = Array.from(currentMessage).slice(0, width).join("");
    process.stdout.write(`\r\x1b[2K${c.green(frames[frame++ % frames.length])} ${message}`);
  };
  const onResize = () => {
    if (timer) render();
  };
  let timer: ReturnType<typeof setInterval> | undefined;
  const resume = () => {
    if (stopped || timer) return;
    render();
    timer = setInterval(render, 80);
  };
  const pause = () => {
    if (!timer) return;
    clearInterval(timer);
    timer = undefined;
    process.stdout.write("\r\x1b[2K");
  };
  process.stdout.on("resize", onResize);
  resume();

  return {
    update(nextMessage) {
      if (stopped) return;
      currentMessage = nextMessage;
      render();
    },
    info(line) {
      if (stopped) return;
      pause();
      console.log(c.dim(line));
      resume();
    },
    pause,
    resume,
    stop(finalMessage) {
      if (stopped) return;
      stopped = true;
      if (timer) clearInterval(timer);
      timer = undefined;
      process.stdout.removeListener("resize", onResize);
      process.stdout.write("\r\x1b[2K");
      if (finalMessage) console.log(finalMessage);
    },
  };
}

export async function selectMenu(
  title: string,
  options: MenuOption[],
  description = "",
  initialValue?: string
): Promise<string | null> {
  const result = await select(title, options, description, false, [], initialValue);
  return result === null ? null : result[0] ?? null;
}

export async function selectMany(
  title: string,
  options: MenuOption[],
  selected: string[],
  description = ""
): Promise<string[] | null> {
  return select(title, options, description, true, selected);
}

async function select(
  title: string,
  options: MenuOption[],
  description: string,
  multiple: boolean,
  initialSelection: string[],
  initialValue?: string
): Promise<string[] | null> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("This menu needs an interactive terminal. Run it in Terminal or iTerm.");
  }
  if (options.length === 0) return [];

  const selected = new Set(initialSelection);
  const initialIndex = initialValue
    ? options.findIndex((option) => option.value === initialValue)
    : multiple
      ? options.findIndex((option) => selected.has(option.value))
      : 0;
  let activeIndex = Math.max(0, initialIndex);

  return new Promise((resolve) => {
    let finished = false;
    const render = () => {
      const width = Math.max(30, process.stdout.columns || 80);
      const height = Math.max(8, process.stdout.rows || 24);
      const fit = (text: string) => Array.from(text).slice(0, width - 2).join("");
      const selectedDescription = options[activeIndex].description;
      const header = [
        "",
        `  ${c.bold(fit(title))}`,
        ...(description ? description.split("\n").map((line) => `  ${c.dim(fit(line))}`) : []),
        "",
      ];
      const footer = [
        ...(selectedDescription
          ? [`  ${c.dim(fit(selectedDescription))}`]
          : []),
        "",
        `  ${c.dim(multiple ? "↑/↓ move   Space toggle   Enter continue   Esc back" : "↑/↓ move   Enter select   Esc back")}`,
        "",
      ];
      const availableRows = Math.max(1, height - header.length - footer.length);
      const needsScroll = options.length > availableRows;
      const visibleCount = Math.max(1, availableRows - (needsScroll ? 2 : 0));
      const firstVisible = needsScroll
        ? Math.min(Math.max(0, activeIndex - Math.floor(visibleCount / 2)), options.length - visibleCount)
        : 0;
      const visibleOptions = options.slice(firstVisible, firstVisible + visibleCount);
      const lines = [
        ...header,
        ...(firstVisible > 0 ? [`  ${c.dim("↑ more options")}`] : []),
        ...visibleOptions.map((option, index) => {
          const active = firstVisible + index === activeIndex;
          const pointer = active ? c.green("›") : " ";
          const checked = multiple ? `${selected.has(option.value) ? "x" : " "} ` : "";
          const label = active ? c.bold(option.label) : option.label;
          return `  ${pointer} ${checked}${fit(label)}`;
        }),
        ...(firstVisible + visibleOptions.length < options.length
          ? [`  ${c.dim("↓ more options")}`]
          : []),
        ...footer,
      ];
      process.stdout.write(`\x1b[2J\x1b[H${lines.join("\n")}`);
    };
    const finish = (value: string[] | null) => {
      if (finished) return;
      finished = true;
      process.stdin.removeListener("keypress", onKeypress);
      process.stdout.removeListener("resize", render);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write("\x1b[2J\x1b[H");
      resolve(value);
    };
    const onKeypress = (_input: string, key: readline.Key) => {
      if (key.ctrl && key.name === "c") {
        finish(null);
      } else if (key.name === "up") {
        activeIndex = (activeIndex + options.length - 1) % options.length;
        render();
      } else if (key.name === "down") {
        activeIndex = (activeIndex + 1) % options.length;
        render();
      } else if (key.name === "escape") {
        finish(null);
      } else if (multiple && (key.name === "space" || key.sequence === " ")) {
        const value = options[activeIndex].value;
        if (selected.has(value)) selected.delete(value);
        else selected.add(value);
        render();
      } else if (key.name === "return" || key.name === "enter") {
        if (multiple) finish(options.filter((option) => selected.has(option.value)).map((option) => option.value));
        else finish([options[activeIndex].value]);
      }
    };

    readline.emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on("keypress", onKeypress);
    process.stdout.on("resize", render);
    render();
  });
}

/** Interactive prompt. */
export async function ask(question: string, fallback?: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const suffix = fallback ? c.dim(` (default: ${fallback})`) : "";
  try {
    const answer = (await rl.question(`${c.bold("? ")}${question}${suffix} `)).trim();
    return answer || fallback || "";
  } finally {
    rl.close();
  }
}

export async function confirm(question: string, description: string): Promise<boolean> {
  if (process.stdin.isTTY && process.stdout.isTTY) {
    return (await selectMenu(
      question,
      [
        { value: "yes", label: "Yes, continue" },
        { value: "no", label: "No, go back" },
      ],
      description,
      "no"
    )) === "yes";
  }
  const answer = await ask(`${question} (y/N)`, "N");
  return ["y", "yes"].includes(answer.toLowerCase());
}

export async function pauseForEnter(message = "Press Enter to return to the menu."): Promise<void> {
  if (process.stdin.isTTY && process.stdout.isTTY) await ask(message);
}

/** Parse simple CLI flags: --dry-run, --vault /path, --title "X". */
export function parseFlags(args: string[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const eq = key.indexOf("=");
    if (eq >= 0) {
      out[key.slice(0, eq)] = key.slice(eq + 1);
    } else if (i + 1 < args.length && !args[i + 1].startsWith("--")) {
      out[key] = args[++i];
    } else {
      out[key] = true;
    }
  }
  return out;
}

/** Expand a leading ~ in a path. */
export function expandHome(p: string): string {
  if (p === "~") return process.env.HOME ?? "";
  if (p.startsWith("~/")) return path.join(process.env.HOME ?? "", p.slice(2));
  return p;
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
