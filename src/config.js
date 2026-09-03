import { chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/**
 * Configuration locale du CLI : ~/.tubetube/config.json, permissions 600.
 *
 * Les variables d'environnement PRIMENT sur le fichier — c'est ce qui permet
 * d'utiliser le CLI en CI (secret d'exécution) sans jamais écrire la clé sur
 * le disque du runner.
 */

export const CONFIG_DIR = join(homedir(), ".tubetube");
export const CONFIG_FILE = join(CONFIG_DIR, "config.json");
export const DEFAULT_API_URL = "https://www.tubetube.io";

export function readConfig() {
  try {
    return JSON.parse(readFileSync(CONFIG_FILE, "utf8"));
  } catch {
    return {};
  }
}

export function writeConfig(patch) {
  const next = { ...readConfig(), ...patch };
  mkdirSync(CONFIG_DIR, { recursive: true });
  writeFileSync(CONFIG_FILE, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  // writeFileSync ne réapplique pas le mode sur un fichier existant : sans ce
  // chmod, une clé écrite par une ancienne version resterait lisible par tous.
  chmodSync(CONFIG_FILE, 0o600);
  return next;
}

export function clearConfig() {
  try {
    rmSync(CONFIG_FILE);
  } catch {
    // déjà absent
  }
}

/** Clé d'API effective : variable d'environnement, sinon fichier. */
export function getApiKey() {
  return process.env.TUBETUBE_API_KEY || readConfig().apiKey || null;
}

/** Base d'URL de l'API — surchargée par TUBETUBE_API_URL (local, staging). */
export function getApiUrl() {
  return (process.env.TUBETUBE_API_URL || readConfig().apiUrl || DEFAULT_API_URL).replace(/\/+$/, "");
}
