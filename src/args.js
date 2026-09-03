/**
 * Analyseur d'arguments minimal, piloté par une SPEC par commande.
 *
 * Pourquoi pas `util.parseArgs` : il faut savoir si `--wait` est booléen pour
 * ne pas avaler l'argument suivant, et rendre une erreur lisible sur un drapeau
 * inconnu (une faute de frappe silencieusement ignorée ferait lancer une vidéo
 * avec de mauvais réglages, donc dépenser des crédits pour rien).
 */

export class ArgError extends Error {
  constructor(message) {
    super(message);
    this.name = "ArgError";
  }
}

/**
 * @param {string[]} argv
 * @param {{ flags?: string[], options?: string[], aliases?: Record<string,string> }} spec
 */
export function parseArgs(argv, spec = {}) {
  const flags = new Set(spec.flags ?? []);
  const options = new Set(spec.options ?? []);
  const aliases = spec.aliases ?? {};
  const values = {};
  const positionals = [];

  const canonical = (name) => aliases[name] ?? name;

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--") {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (!token.startsWith("-")) {
      positionals.push(token);
      continue;
    }
    const eq = token.indexOf("=");
    const raw = eq === -1 ? token : token.slice(0, eq);
    const inline = eq === -1 ? null : token.slice(eq + 1);
    const name = canonical(raw.replace(/^--?/, ""));

    if (flags.has(name)) {
      if (inline !== null) values[name] = inline !== "false";
      else values[name] = true;
      continue;
    }
    if (options.has(name)) {
      if (inline !== null) {
        values[name] = inline;
      } else {
        const next = argv[i + 1];
        if (next === undefined || (next.startsWith("-") && next !== "-"))
          throw new ArgError(`Option --${name} needs a value.`);
        values[name] = next;
        i += 1;
      }
      continue;
    }
    throw new ArgError(`Unknown option ${raw}. Run with --help to see the available options.`);
  }
  return { values, positionals };
}

/** Drapeaux acceptés par toutes les commandes. */
export const GLOBAL_SPEC = {
  flags: ["help", "json"],
  options: ["output"],
  aliases: { h: "help", o: "output" },
};

/** Fusionne la spec globale et celle d'une commande. */
export function withGlobals(spec = {}) {
  return {
    flags: [...(GLOBAL_SPEC.flags ?? []), ...(spec.flags ?? [])],
    options: [...(GLOBAL_SPEC.options ?? []), ...(spec.options ?? [])],
    aliases: { ...GLOBAL_SPEC.aliases, ...(spec.aliases ?? {}) },
  };
}

/** Sortie JSON demandée ? (`-o json` ou `--json`) */
export function wantsJson(values) {
  return Boolean(values.json) || values.output === "json";
}
