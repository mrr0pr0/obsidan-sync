import * as readline from "node:readline/promises";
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
  blue: (s: string) => paint("34", s),
  magenta: (s: string) => paint("35", s),
  cyan: (s: string) => paint("36", s),
};

export const check = (s: string) => c.green(`✓ ${s}`);
export const cross = (s: string) => c.red(`✗ ${s}`);
export const dot = (s: string) => c.dim(`· ${s}`);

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
    process.stdout.write(`\r\x1b[2K${c.cyan(frames[frame++ % frames.length])} ${currentMessage}`);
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
      process.stdout.write("\r\x1b[2K");
      if (finalMessage) console.log(finalMessage);
    },
  };
}

/** Interactive prompt. */
export async function ask(question: string, fallback?: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const suffix = fallback ? c.dim(` (default: ${fallback})`) : "";
  const answer = (await rl.question(`${c.cyan("? ")}${question}${suffix} `)).trim();
  rl.close();
  return answer || fallback || "";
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
