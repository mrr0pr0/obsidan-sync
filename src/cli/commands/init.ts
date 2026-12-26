import path from "node:path";
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import type { FeatureFlags, MyQuartzConfig } from "../../engine/types";
import { expandHome, findProjectRoot, loadRawConfig, normalizePathInput } from "../../engine/config";
import { c, check, parseFlags, ask, selectMany, selectMenu, confirm, type MenuOption } from "../ui";

interface WizardSettings {
  vault: string;
  output: string;
  title: string;
  description: string;
  url?: string;
  debounce: number;
  exclude: string[];
  features: Required<FeatureFlags>;
}

type FeatureName = keyof Required<FeatureFlags>;
const FEATURE_OPTIONS: Array<MenuOption & { value: FeatureName }> = [
  { value: "search", label: "Search", description: "Let visitors find notes by keyword." },
  { value: "graph", label: "Connection graph", description: "Show how notes link to one another." },
  { value: "backlinks", label: "Backlinks", description: "Show notes that link to each note." },
  { value: "tags", label: "Tag pages", description: "Create pages for note tags." },
  { value: "darkMode", label: "Dark mode", description: "Let visitors choose a dark appearance." },
];

const PROTECTED_OUTPUT_ROOTS = new Set([
  ".git",
  ".my-quartz",
  ".next",
  "app",
  "bin",
  "config",
  "node_modules",
  "out",
  "public",
  "samples",
  "scripts",
  "src",
]);

function renderConfig(settings: WizardSettings, asJson: boolean): string {
  const config: MyQuartzConfig = {
    vault: settings.vault,
    output: settings.output,
    site: {
      title: settings.title,
      description: settings.description,
      ...(settings.url ? { url: settings.url } : {}),
    },
    sync: { debounce: settings.debounce },
    exclude: settings.exclude,
    features: settings.features,
  };
  if (asJson) return `${JSON.stringify(config, null, 2)}\n`;

  return `/**
 * Ob-host configuration.
 * Edit this file, then run \`npx ob-host sync\` to publish your notes.
 */
const config = {
  /** The folder containing your Obsidian notes. Ob-host never changes it. */
  vault: ${JSON.stringify(settings.vault)},
  /** The folder where the generated website is written. */
  output: ${JSON.stringify(settings.output)},
  site: {
    title: ${JSON.stringify(settings.title)},
    description: ${JSON.stringify(settings.description)},
    /** Optional public website address, used in RSS and sitemap links. */
    ${settings.url ? `url: ${JSON.stringify(settings.url)},` : '// url: "https://notes.example.com",'}
  },
  sync: {
    /** Wait time after a vault change before watch mode starts syncing. */
    debounce: ${settings.debounce},
  },
  /** Extra file patterns to leave out of the generated website. */
  exclude: ${JSON.stringify(settings.exclude)},
  features: ${JSON.stringify(settings.features, null, 4).replace(/\n/g, "\n  ")},
};

export default config;
`;
}

function validateVault(value: string, rootDir: string): string | null {
  const vaultDir = path.resolve(rootDir, expandHome(value));
  if (!existsSync(vaultDir)) return `That folder does not exist: ${vaultDir}`;
  if (!statSync(vaultDir).isDirectory()) return `That location is not a folder: ${vaultDir}`;
  return null;
}

function resolveOutput(value: string, rootDir: string, vault: string): { path: string; error?: string } {
  if (!value.trim()) return { path: "", error: "Enter a folder for the generated website." };
  const outputDir = path.resolve(rootDir, expandHome(value));
  const vaultDir = path.resolve(rootDir, expandHome(vault));
  const relativeOutput = path.relative(rootDir, outputDir);
  if (outputDir === rootDir) {
    return { path: outputDir, error: "The project folder itself cannot be used as the generated website folder." };
  }
  const insideProject =
    relativeOutput !== ".." &&
    !relativeOutput.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relativeOutput);
  if (insideProject && PROTECTED_OUTPUT_ROOTS.has(relativeOutput.split(path.sep)[0])) {
    return { path: outputDir, error: "That folder belongs to the project and must not be used for the generated website." };
  }
  const overlaps =
    outputDir === vaultDir ||
    outputDir.startsWith(vaultDir + path.sep) ||
    vaultDir.startsWith(outputDir + path.sep);
  if (overlaps) return { path: outputDir, error: "The website folder must be separate from your vault." };
  return { path: outputDir };
}

async function promptSetting(
  question: string,
  current: string,
  validate: (value: string) => string | null
): Promise<string> {
  for (;;) {
    const value = (await ask(question, current)).trim();
    const problem = validate(value);
    if (!problem) return value;
    console.error(c.red(problem));
  }
}

export async function commandInit(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const rootDir = findProjectRoot(process.cwd());
  const configPaths = [
    path.join(rootDir, "config", "my-quartz.ts"),
    path.join(rootDir, "config", "my-quartz.json"),
  ];
  const existingPath = configPaths.find((file) => existsSync(file));
  const previous = existingPath ? await loadRawConfig(existingPath) : undefined;
  const configPath = existingPath ?? configPaths[0];
  const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY);

  const previousTitle = previous?.site?.title;
  const titleDefault = typeof previousTitle === "string" && previousTitle ? previousTitle : "My Notes";
  const settings: WizardSettings = {
    vault: typeof previous?.vault === "string" ? normalizePathInput(previous.vault) : "~/Obsidian",
    output: typeof previous?.output === "string" ? previous.output : "./dist",
    title: titleDefault,
    description:
      typeof previous?.site?.description === "string"
        ? previous.site.description
        : `${titleDefault} — a notes website`,
    url: typeof previous?.site?.url === "string" ? previous.site.url : undefined,
    debounce: previous?.sync?.debounce ?? 2000,
    exclude: Array.isArray(previous?.exclude) ? previous.exclude : [],
    features: {
      search: previous?.features?.search ?? true,
      graph: previous?.features?.graph ?? true,
      backlinks: previous?.features?.backlinks ?? true,
      tags: previous?.features?.tags ?? true,
      darkMode: previous?.features?.darkMode ?? true,
    },
  };

  console.log("");
  console.log(c.bold("Set up your Ob-host website"));
  console.log(c.dim("Your original vault stays where it is and is never changed."));
  console.log("");

  const vaultFlag = flags.vault === undefined ? undefined : String(flags.vault);
  settings.vault = normalizePathInput(vaultFlag ?? await promptSetting(
    "Which folder contains your Obsidian vault?",
    settings.vault,
    (value) => validateVault(value, rootDir)
  ));
  const vaultProblem = validateVault(settings.vault, rootDir);
  if (vaultProblem) throw new Error(`${vaultProblem}. Choose the folder that contains your Obsidian notes.`);

  const titleFlag = flags.title === undefined ? undefined : String(flags.title);
  settings.title = titleFlag ?? await promptSetting(
    "What should your website be called?",
    settings.title,
    (value) => value ? null : "Enter a name for your website."
  );
  if (!settings.title.trim()) throw new Error("Enter a name for your website.");

  const descriptionFlag = flags.description === undefined ? undefined : String(flags.description);
  settings.description = descriptionFlag ?? await promptSetting(
    "In one sentence, what is this website about?",
    settings.description,
    (value) => value ? null : "Enter a short description for your website."
  );
  if (!settings.description.trim()) throw new Error("Enter a short description for your website.");

  const outputFlag = flags.output === undefined ? undefined : String(flags.output);
  settings.output = normalizePathInput(outputFlag ?? await promptSetting(
    "Where should the finished website be saved?",
    settings.output,
    (value) => resolveOutput(value, rootDir, settings.vault).error ?? null
  ));
  let output = resolveOutput(settings.output, rootDir, settings.vault);
  if (output.error) throw new Error(`${output.error} The vault is never used as the website output folder.`);

  if (interactive && flags.yes !== true) {
    const selectedFeatures = await selectMany(
      "Choose the website features",
      FEATURE_OPTIONS,
      FEATURE_OPTIONS.filter((option) => settings.features[option.value])
        .map((option) => option.value),
      "Use Space to turn a feature on or off. You can change these later."
    );
    if (selectedFeatures) {
      for (const option of FEATURE_OPTIONS) {
        settings.features[option.value] = selectedFeatures.includes(option.value);
      }
    }

    for (;;) {
      const summary = [
        `Vault: ${settings.vault}`,
        `Website name: ${settings.title}`,
        `Description: ${settings.description}`,
        `Website folder: ${settings.output}`,
        `Website features: ${FEATURE_OPTIONS.filter((option) => settings.features[option.value])
          .map((option) => option.label).join(", ") || "None"}`,
      ].join("\n");
      const choice = await selectMenu(
        "Review your setup",
        [
          { value: "save", label: "Save these settings", description: "Create or update the configuration." },
          { value: "vault", label: "Change the vault folder" },
          { value: "title", label: "Change the website name" },
          { value: "description", label: "Change the description" },
          { value: "output", label: "Change the website folder" },
          { value: "features", label: "Choose website features" },
          { value: "cancel", label: "Cancel setup" },
        ],
        summary
      );
      if (choice === "save") {
        const outputProblem = resolveOutput(settings.output, rootDir, settings.vault).error;
        if (outputProblem) {
          console.error(c.red(outputProblem));
          continue;
        }
        break;
      }
      if (!choice || choice === "cancel") {
        console.log(c.dim("Setup cancelled. Nothing was changed."));
        return;
      }
      if (choice === "vault") {
        settings.vault = await promptSetting("Which folder contains your Obsidian vault?", settings.vault, (value) =>
          validateVault(value, rootDir)
        );
      } else if (choice === "title") {
        settings.title = await promptSetting("What should your website be called?", settings.title, (value) =>
          value ? null : "Enter a name for your website."
        );
      } else if (choice === "description") {
        settings.description = await promptSetting("In one sentence, what is this website about?", settings.description, (value) =>
          value ? null : "Enter a short description for your website."
        );
      } else if (choice === "output") {
        settings.output = await promptSetting("Where should the finished website be saved?", settings.output, (value) =>
          resolveOutput(value, rootDir, settings.vault).error ?? null
        );
      } else if (choice === "features") {
        const nextFeatures = await selectMany(
          "Choose the website features",
          FEATURE_OPTIONS,
          FEATURE_OPTIONS.filter((option) => settings.features[option.value]).map((option) => option.value),
          "Use Space to turn a feature on or off."
        );
        if (nextFeatures) {
          for (const option of FEATURE_OPTIONS) {
            settings.features[option.value] = nextFeatures.includes(option.value);
          }
        }
      }
    }
  }

  output = resolveOutput(settings.output, rootDir, settings.vault);
  if (output.error) throw new Error(`${output.error} The vault is never used as the website output folder.`);

  if (existingPath && flags.yes !== true) {
    const replacing = path.relative(rootDir, existingPath);
    const approved = await confirm(
      "Replace the existing configuration?",
      `${replacing} will be updated. Your vault and its notes will not be changed.`
    );
    if (!approved) {
      console.log(c.dim("Setup cancelled. Your existing configuration was left unchanged."));
      return;
    }
  }

  mkdirSync(path.dirname(configPath), { recursive: true });
  mkdirSync(output.path, { recursive: true });
  writeFileSync(configPath, renderConfig(settings, configPath.endsWith(".json")));

  console.log("");
  console.log(c.green(c.bold("Setup complete")));
  console.log(check(`Vault connected: ${path.resolve(rootDir, expandHome(settings.vault))}`));
  console.log(check(`Settings saved: ${path.relative(rootDir, configPath)}`));
  console.log(check(`Website folder: ${output.path}`));
  console.log("");
  console.log("Next, choose “Start synchronization” from the menu or run:");
  console.log(`  ${c.cyan("npx ob-host sync")}`);
  console.log("");
}
