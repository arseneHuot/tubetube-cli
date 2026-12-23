import { ApiError, NotLoggedIn } from "./api.js";
import { ArgError, parseArgs, wantsJson, withGlobals } from "./args.js";
import { c, errOut, out } from "./ui.js";
import * as auth from "./commands/auth.js";
import * as videos from "./commands/videos.js";
import * as reference from "./commands/reference.js";
import { create } from "./commands/create.js";
import { completion } from "./commands/completion.js";

export const VERSION = "1.0.0";

/**
 * Registre des commandes : une entrée = un nom, une spec d'arguments, une aide
 * et un exécutant. Tout passe par là — l'aide affichée ne peut pas dériver de
 * ce qui est réellement accepté, puisque les deux viennent du même objet.
 *
 * `resolvesId: true` = le premier argument positionnel est un id de vidéo, et
 * un préfixe suffit (les listes n'affichent que 8 caractères).
 */
const COMMANDS = {
  login: {
    summary: "Store an API key on this machine",
    spec: { options: ["key"] },
    usage: "tubetube login [--key tt_live_…]",
    run: auth.login,
  },
  logout: { summary: "Forget the stored key", spec: {}, usage: "tubetube logout", run: auth.logout },
  whoami: { summary: "Show the account, plan and credits", spec: {}, usage: "tubetube whoami", run: auth.whoami },
  credits: { summary: "Show the credit balance", spec: {}, usage: "tubetube credits", run: auth.credits },

  create: {
    summary: "Create and launch a video",
    spec: {
      options: [
        "title", "type", "format", "lyrics", "lyrics-file", "style", "style-text", "engine",
        "scene-duration", "duration", "audio-source", "music-style", "voice", "image-model",
        "upscale", "motion", "language", "scene-instructions", "from", "params-file", "tags",
        "description", "output-dir", "interval",
      ],
      flags: ["wait", "download", "dry-run", "no-sync", "bg-sound", "all"],
    },
    usage: "tubetube create --title \"My song\" --style \"Pixar-style 3D\" --lyrics-file song.txt [--wait]",
    help: [
      "  --title <text>          Video title (defaults to the first line of the text)",
      "  --type <kind>           song | narration | dialogue          (default: song)",
      "  --format <ratio>        16:9 | 9:16                          (default: 16:9)",
      "  --lyrics <text>         Lyrics or script, inline",
      "  --lyrics-file <file>    Read the text from a file (or pipe it on stdin)",
      "  --style <name>          Visual style — see `tubetube styles`",
      "  --style-text <prompt>   Free-form visual style instead of a preset",
      "  --engine <id>           Video engine — see `tubetube engines`",
      "  --scene-duration <s>    Seconds per scene (default 10; 5 suits fast lyrics)",
      "  --duration <s>          Target length of the finished video",
      "  --music-style <text>    Musical direction for the generated song",
      "  --voice <id>            ElevenLabs voice id for narration",
      "  --image-model <id>      Image model — see `tubetube options`",
      "  --from <video-id>       Reuse the settings of an existing video",
      "  --params-file <file>    Full params JSON (advanced)",
      "  --dry-run               Show the credit cost and stop",
      "  --wait                  Follow progress until the video is ready",
      "  --download              With --wait, download the result when done",
    ],
    run: create,
  },
  list: {
    summary: "List your videos",
    spec: { options: ["limit", "status", "cursor"] },
    usage: "tubetube list [--status completed] [--limit 20]",
    run: videos.list,
  },
  get: {
    summary: "Show one video in detail",
    spec: {},
    usage: "tubetube get <video-id>",
    resolvesId: true,
    run: videos.get,
  },
  watch: {
    summary: "Follow a video until it finishes",
    spec: { options: ["interval"] },
    usage: "tubetube watch <video-id> [--interval 5]",
    resolvesId: true,
    run: videos.watch,
  },
  download: {
    summary: "Download the finished files",
    spec: { options: ["asset", "output-dir"], flags: ["all", "url-only"] },
    usage: "tubetube download <video-id> [--all] [--output-dir ./out]",
    help: [
      "  --asset <what>          video (default) | all  (archive: alias of all)",
      "  --all                   Same as --asset all: every scene, image and audio file",
      "  --output-dir <dir>      Where to save (default: current folder)",
      "  --url-only              Print signed URLs instead of downloading",
    ],
    resolvesId: true,
    run: (values, positionals) =>
      videos.download({ ...values, output_dir: values["output-dir"] }, positionals),
  },
  assets: {
    summary: "List the files of a video",
    spec: {},
    usage: "tubetube assets <video-id>",
    resolvesId: true,
    run: videos.assets,
  },
  delete: {
    summary: "Delete a video permanently",
    spec: { flags: ["yes"] },
    usage: "tubetube delete <video-id> [--yes]",
    resolvesId: true,
    run: videos.remove,
  },

  styles: {
    summary: "List the visual styles",
    spec: { flags: ["all"] },
    usage: "tubetube styles [--all]",
    run: reference.styles,
  },
  engines: { summary: "List the video engines", spec: {}, usage: "tubetube engines", run: reference.engines },
  options: {
    summary: "Show every accepted value",
    spec: {},
    usage: "tubetube options [-o json]",
    run: reference.options,
  },
  completion: {
    summary: "Print a shell completion script",
    spec: {},
    usage: "tubetube completion <zsh|bash|fish>",
    run: completion,
  },
  version: { summary: "Show the CLI version", spec: {}, usage: "tubetube version", run: () => out(VERSION) },
};

const ALIASES = { ls: "list", rm: "delete", show: "get", dl: "download", "--version": "version", "-v": "version" };

export async function run(argv) {
  const name = ALIASES[argv[0]] ?? argv[0];

  if (!name || name === "help" || name === "--help" || name === "-h") {
    // `tubetube help create` documente une commande précise.
    const target = ALIASES[argv[1]] ?? argv[1];
    if (target && COMMANDS[target]) return printCommandHelp(target);
    return printHelp();
  }

  const command = COMMANDS[name];
  if (!command) {
    errOut(`tubetube: unknown command "${name}". Run \`tubetube help\`.`);
    const near = Object.keys(COMMANDS).filter((k) => k.startsWith(name[0] ?? ""));
    if (near.length) errOut(`Did you mean: ${near.join(", ")}?`);
    process.exitCode = 1;
    return;
  }

  let parsed;
  try {
    parsed = parseArgs(argv.slice(1), withGlobals(command.spec));
  } catch (e) {
    if (e instanceof ArgError) {
      errOut(`tubetube: ${e.message}`);
      process.exitCode = 1;
      return;
    }
    throw e;
  }

  if (parsed.values.help) return printCommandHelp(name);

  try {
    // Résolution du préfixe d'id AVANT la commande : une seule implémentation
    // pour get/watch/download/assets/delete. DANS le try, pour que son échec
    // se présente comme les autres (✗ en texte, objet error en -o json).
    if (command.resolvesId && parsed.positionals[0])
      parsed.positionals[0] = await videos.resolveId(parsed.positionals[0]);
    await command.run(parsed.values, parsed.positionals);
  } catch (e) {
    handleError(e, parsed.values);
  }
}

function handleError(e, values) {
  process.exitCode = 1;
  if (wantsJson(values ?? {})) {
    process.stdout.write(
      `${JSON.stringify({ error: { code: e.code ?? "error", message: e.message } }, null, 2)}\n`
    );
    return;
  }
  if (e instanceof NotLoggedIn) {
    errOut(`${c.red("✗")} ${e.message}`);
    return;
  }
  if (e instanceof ApiError) {
    errOut(`${c.red("✗")} ${e.message}`);
    if (e.code === "invalid_api_key")
      errOut(c.gray("  Create a new key at https://www.tubetube.io/settings#api-keys"));
    if (e.code === "invalid_body" && e.details?.details)
      errOut(c.gray(`  ${JSON.stringify(e.details.details.fieldErrors ?? e.details.details)}`));
    return;
  }
  errOut(`${c.red("✗")} ${e.message}`);
}

function printHelp() {
  out(`${c.bold("tubetube")} — create AI videos from your terminal  ${c.gray(`v${VERSION}`)}`);
  out("");
  out(c.gray("USAGE"));
  out("  tubetube <command> [options]");
  out("");
  out(c.gray("COMMANDS"));
  const width = Math.max(...Object.keys(COMMANDS).map((k) => k.length));
  for (const [name, cmd] of Object.entries(COMMANDS))
    out(`  ${name.padEnd(width + 2)}${cmd.summary}`);
  out("");
  out(c.gray("GLOBAL OPTIONS"));
  out("  -o, --output <fmt>  text (default) or json");
  out("  -h, --help          Help for any command");
  out("");
  out(c.gray("GETTING STARTED"));
  out("  tubetube login");
  out('  tubetube create --title "Counting song" --style "Pixar-style 3D" \\');
  out("      --lyrics-file song.txt --scene-duration 5 --wait --download");
  out("");
  out(c.gray("ENVIRONMENT"));
  out("  TUBETUBE_API_KEY    Use this key instead of the stored one (CI)");
  out("  TUBETUBE_API_URL    Point the CLI at another instance");
  out("  NO_COLOR            Disable colours");
}

function printCommandHelp(name) {
  const cmd = COMMANDS[name];
  out(`${c.bold(name)} — ${cmd.summary}`);
  out("");
  out(c.gray("USAGE"));
  out(`  ${cmd.usage}`);
  if (cmd.help?.length) {
    out("");
    out(c.gray("OPTIONS"));
    for (const line of cmd.help) out(line);
  } else if (cmd.spec?.options?.length || cmd.spec?.flags?.length) {
    out("");
    out(c.gray("OPTIONS"));
    for (const o of cmd.spec.options ?? []) out(`  --${o} <value>`);
    for (const f of cmd.spec.flags ?? []) out(`  --${f}`);
  }
  out("");
  out(c.gray("  -o json for machine-readable output."));
}
