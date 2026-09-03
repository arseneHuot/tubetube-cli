/**
 * Affichage terminal : couleurs, tableaux, barre de progression.
 * Zéro dépendance — le CLI doit rester lançable par `npx tubetube` sans
 * installer un arbre de paquets pour coloriser trois lignes.
 */

const COLOR_ON =
  process.stdout.isTTY && !process.env.NO_COLOR && process.env.TERM !== "dumb";

const wrap = (code) => (s) => (COLOR_ON ? `[${code}m${s}[0m` : String(s));

export const c = {
  bold: wrap("1"),
  dim: wrap("2"),
  red: wrap("31"),
  green: wrap("32"),
  yellow: wrap("33"),
  blue: wrap("34"),
  magenta: wrap("35"),
  cyan: wrap("36"),
  gray: wrap("90"),
};

export function out(line = "") {
  process.stdout.write(`${line}\n`);
}

export function errOut(line = "") {
  process.stderr.write(`${line}\n`);
}

export function json(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

/** Couleur par statut de job — le même code partout dans le CLI. */
export function statusColor(status) {
  if (status === "completed") return c.green(status);
  if (status === "failed") return c.red(status);
  if (status === "processing") return c.cyan(status);
  if (status === "canceled") return c.gray(status);
  return c.yellow(status);
}

const stripAnsi = (s) => String(s).replace(/\[[0-9;]*m/g, "");

/** Tableau aligné. `rows` = tableau de tableaux de chaînes déjà formatées. */
export function table(headers, rows) {
  if (rows.length === 0) return;
  const all = [headers, ...rows];
  const widths = headers.map((_, i) => Math.max(...all.map((r) => stripAnsi(r[i] ?? "").length)));
  const line = (cells, color = (x) => x) =>
    out(
      cells
        .map((cell, i) => {
          const pad = " ".repeat(Math.max(0, widths[i] - stripAnsi(cell ?? "").length));
          return color(cell ?? "") + pad;
        })
        .join("  ")
        .trimEnd()
    );
  line(headers, c.gray);
  for (const r of rows) line(r);
}

/** Barre de progression sur une ligne, réécrite en place quand c'est un TTY. */
export function progressLine(percent, label) {
  const width = 24;
  const filled = Math.round((Math.max(0, Math.min(100, percent)) / 100) * width);
  const bar = `${"█".repeat(filled)}${"░".repeat(width - filled)}`;
  const text = `  ${c.cyan(bar)} ${String(Math.round(percent)).padStart(3)}%  ${label ?? ""}`;
  if (process.stdout.isTTY) {
    process.stdout.write(`\r[2K${text}`);
  } else {
    out(text.trim());
  }
}

export function endProgressLine() {
  if (process.stdout.isTTY) process.stdout.write("\n");
}

/** Durée lisible : 95 → « 1m 35s ». */
export function humanDuration(seconds) {
  if (seconds == null) return "-";
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
}

/** Taille lisible : 1536 → « 1.5 KB ». */
export function humanSize(bytes) {
  if (bytes == null) return "-";
  const units = ["B", "KB", "MB", "GB"];
  let n = Number(bytes);
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i += 1;
  }
  return `${i === 0 ? n : n.toFixed(1)} ${units[i]}`;
}

/** Âge relatif : « 3 min ago ». */
export function timeAgo(iso) {
  if (!iso) return "-";
  const diff = (Date.now() - Date.parse(iso)) / 1000;
  if (!Number.isFinite(diff)) return "-";
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}
