import { createInterface } from "node:readline/promises";
import { api, ApiError } from "../api.js";
import { clearConfig, getApiKey, getApiUrl, readConfig, writeConfig, CONFIG_FILE } from "../config.js";
import { wantsJson } from "../args.js";
import { c, json, out } from "../ui.js";

/**
 * `tubetube login` — enregistre une clé d'API.
 *
 * Pas d'OAuth ici : le site n'expose pas de flux d'appareil, et une clé
 * copiée-collée depuis la page Account est à la fois plus simple à révoquer et
 * utilisable telle quelle en CI. La clé est VÉRIFIÉE avant d'être écrite, pour
 * qu'un copier-coller tronqué échoue tout de suite plutôt qu'à la première
 * commande utile.
 */
export async function login(values) {
  let key = values.key ?? null;
  if (!key) {
    if (!process.stdin.isTTY)
      throw new Error("No terminal available. Pass the key with --key, or set TUBETUBE_API_KEY.");
    out(`Create a key at ${c.cyan(`${getApiUrl()}/settings#api-keys`)}`);
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    key = (await rl.question("Paste your API key: ")).trim();
    rl.close();
  }
  if (!key) throw new Error("No key provided.");

  let me;
  try {
    me = await api.me(key);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401)
      throw new Error("That key was rejected. Copy it again from the Account page.");
    throw e;
  }

  writeConfig({ apiKey: key });
  if (wantsJson(values)) return json({ loggedIn: true, email: me.email, plan: me.plan });
  out(`${c.green("✓")} Logged in as ${c.bold(me.email ?? "your account")} (${me.planName ?? me.plan} plan)`);
  out(c.gray(`  Key stored in ${CONFIG_FILE} (readable by you only).`));
}

export async function logout(values) {
  clearConfig();
  if (wantsJson(values)) return json({ loggedOut: true });
  out(`${c.green("✓")} Logged out. The key is still active — revoke it on the Account page if it leaked.`);
}

export async function whoami(values) {
  const me = await api.me();
  if (wantsJson(values)) return json(me);
  out(`${c.bold(me.email ?? "-")}`);
  out(`  plan     ${me.planName ?? me.plan}`);
  out(`  credits  ${c.bold(me.credits.toLocaleString("en-US"))}`);
  out(
    `  exports  ${me.watermarkFreeDownloads ? c.green("watermark-free") : c.yellow("watermarked (free plan)")}`
  );
  const source = process.env.TUBETUBE_API_KEY ? "TUBETUBE_API_KEY" : CONFIG_FILE;
  out(c.gray(`  key from ${source}`));
}

/** `tubetube credits` — le solde seul, pratique dans un script. */
export async function credits(values) {
  const me = await api.me();
  if (wantsJson(values)) return json({ credits: me.credits, plan: me.plan });
  out(`${c.bold(me.credits.toLocaleString("en-US"))} credits`);
}

/** État de la configuration locale, sans jamais réafficher le secret. */
export function configPath() {
  const cfg = readConfig();
  return {
    file: CONFIG_FILE,
    apiUrl: getApiUrl(),
    hasKey: Boolean(getApiKey()),
    keyFromEnv: Boolean(process.env.TUBETUBE_API_KEY),
    savedKeys: cfg.apiKey ? 1 : 0,
  };
}
