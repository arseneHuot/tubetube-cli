import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createInterface } from "node:readline/promises";
import { api } from "../api.js";
import { wantsJson } from "../args.js";
import {
  c,
  endProgressLine,
  humanDuration,
  humanSize,
  json,
  out,
  progressLine,
  statusColor,
  table,
  timeAgo,
} from "../ui.js";

const TERMINAL_STATUSES = new Set(["completed", "failed", "canceled"]);

export async function list(values) {
  const res = await api.listVideos({
    limit: values.limit,
    status: values.status,
    cursor: values.cursor,
  });
  if (wantsJson(values)) return json(res);
  if (res.videos.length === 0) {
    // Distinguer « aucune vidéo » de « aucune vidéo QUI CORRESPOND » : sinon on
    // annonce un compte vide à quelqu'un qui a simplement filtré trop fin.
    out(
      c.gray(
        values.status
          ? `No video with status "${values.status}". Try \`tubetube list\` without --status.`
          : 'No videos yet. Create one with `tubetube create --title "…" --lyrics-file song.txt`.'
      )
    );
    return;
  }
  table(
    ["ID", "STATUS", "TITLE", "FORMAT", "CREDITS", "CREATED"],
    res.videos.map((v) => [
      c.gray(v.id.slice(0, 8)),
      statusColor(v.status) + (v.status === "processing" ? c.gray(` ${v.progress}%`) : ""),
      v.title.length > 42 ? `${v.title.slice(0, 41)}…` : v.title,
      v.format ?? "-",
      String(v.credits.consumed || v.credits.estimated || 0),
      timeAgo(v.createdAt),
    ])
  );
  if (res.nextCursor) out(c.gray(`\nMore results: tubetube list --cursor ${res.nextCursor}`));
}

export async function get(values, positionals) {
  const id = requireId(positionals);
  const v = await api.getVideo(id);
  if (wantsJson(values)) return json(v);

  out(`${c.bold(v.title)}  ${statusColor(v.status)}`);
  out(c.gray(v.url));
  out("");
  out(`  type       ${v.contentType ?? "-"} · ${v.format ?? "-"}`);
  out(`  style      ${v.style ?? "-"}`);
  out(`  engine     ${v.engine ?? "-"}`);
  out(
    `  credits    ${v.credits.consumed || v.credits.held || v.credits.estimated} ${c.gray(
      `(estimated ${v.credits.estimated})`
    )}`
  );
  out(`  created    ${timeAgo(v.createdAt)}`);
  if (v.finishedAt) out(`  finished   ${timeAgo(v.finishedAt)}`);
  if (v.error) out(`  ${c.red("error")}      ${v.error.code}${v.error.message ? ` — ${v.error.message}` : ""}`);

  if (v.steps?.length) {
    out("");
    out(c.gray("  STEPS"));
    for (const s of v.steps) {
      const count = s.total ? c.gray(` ${s.current ?? 0}/${s.total}`) : "";
      out(`  ${stepIcon(s.status)} ${s.name}${count}${s.error ? c.red(` — ${s.error}`) : ""}`);
    }
  }
  if (v.assets?.length) {
    const videos = v.assets.filter((a) => a.kind.startsWith("final_video")).length;
    const images = v.assets.filter((a) => a.kind === "scene_image").length;
    const clips = v.assets.filter((a) => a.kind === "scene_video").length;
    out("");
    out(c.gray(`  ${v.assets.length} files — ${videos} final, ${clips} clips, ${images} images`));
    if (v.status === "completed") out(c.gray(`  Download with: tubetube download ${v.id.slice(0, 8)}`));
  }
}

function stepIcon(status) {
  if (status === "completed") return c.green("✓");
  if (status === "failed") return c.red("✗");
  if (status === "running") return c.cyan("●");
  if (status === "skipped") return c.gray("–");
  return c.gray("○");
}

/**
 * `tubetube watch <id>` — suit la génération jusqu'à son terme.
 * Sondage régulier plutôt que websocket : l'API publique n'expose pas de flux,
 * et une boucle de 5 s reste bien en deçà de toute limite raisonnable.
 */
export async function watch(values, positionals) {
  const id = requireId(positionals);
  const intervalMs = Math.max(2000, (Number(values.interval) || 5) * 1000);
  const asJson = wantsJson(values);
  let last = null;

  for (;;) {
    const v = await api.getVideo(id);
    last = v;
    if (asJson) {
      json({ id: v.id, status: v.status, progress: v.progress, step: v.step });
    } else {
      const running = v.steps?.find((s) => s.status === "running");
      const label = running
        ? `${running.name}${running.total ? ` ${running.current ?? 0}/${running.total}` : ""}`
        : (v.step ?? v.status);
      progressLine(v.progress, `${label}`);
    }
    if (TERMINAL_STATUSES.has(v.status)) break;
    await new Promise((r) => setTimeout(r, intervalMs));
  }

  if (!asJson) {
    endProgressLine();
    if (last.status === "completed") {
      out(`${c.green("✓")} ${c.bold(last.title)} is ready — ${last.credits.consumed} credits used.`);
      out(c.gray(`  ${last.url}`));
      out(c.gray(`  tubetube download ${last.id.slice(0, 8)}`));
    } else if (last.status === "failed") {
      out(`${c.red("✗")} Generation failed${last.error ? `: ${last.error.code}` : "."}`);
      if (last.error?.message) out(c.gray(`  ${last.error.message}`));
      out(c.gray("  Credits reserved but not produced are refunded automatically."));
    } else {
      out(`${c.yellow("•")} ${last.status}`);
    }
  }
  // Un statut d'échec doit faire échouer le script appelant (CI, Makefile).
  if (last.status === "failed") process.exitCode = 1;
  return last;
}

export async function download(values, positionals) {
  const id = requireId(positionals);
  const asset = values.all ? "all" : (values.asset ?? "video");
  const dir = resolve(values.output_dir ?? ".");
  const res = await api.downloads(id, asset);

  if (values["url-only"]) {
    if (wantsJson(values)) return json(res);
    for (const f of res.files) out(f.url);
    return;
  }

  await mkdir(dir, { recursive: true });
  const written = [];
  for (const f of res.files) {
    // La vidéo finale arrive sous le nom générique « video.mp4 » : deux
    // téléchargements dans le même dossier s'écraseraient. On la renomme avec
    // le titre ; les autres livrables gardent leur nom, qui porte déjà le
    // numéro de scène.
    const named =
      res.files.length === 1 && f.kind.startsWith("final_video")
        ? `${slug(res.title) || "video"}${extname(f.filename) || ".mp4"}`
        : f.filename;
    const target = join(dir, named);
    if (!wantsJson(values)) process.stdout.write(`  ${named} ${c.gray(`(${humanSize(f.sizeBytes)})`)} … `);
    const response = await fetch(f.url);
    if (!response.ok || !response.body) {
      if (!wantsJson(values)) out(c.red("failed"));
      continue;
    }
    await pipeline(Readable.fromWeb(response.body), createWriteStream(target));
    written.push(target);
    if (!wantsJson(values)) out(c.green("done"));
  }

  if (wantsJson(values)) return json({ files: written });
  out(`${c.green("✓")} ${written.length} file${written.length === 1 ? "" : "s"} saved to ${dir}`);
}

export async function remove(values, positionals) {
  const id = requireId(positionals);
  if (!values.yes) {
    if (!process.stdin.isTTY) throw new Error("Refusing to delete without confirmation. Pass --yes.");
    const v = await api.getVideo(id);
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(`Delete "${v.title}" permanently? [y/N] `);
    rl.close();
    if (answer.trim().toLowerCase() !== "y") {
      out("Cancelled.");
      return;
    }
  }
  const res = await api.deleteVideo(id);
  if (wantsJson(values)) return json(res);
  out(`${c.green("✓")} Deleted.`);
}

/** `tubetube assets <id>` — inventaire des livrables, sans télécharger. */
export async function assets(values, positionals) {
  const id = requireId(positionals);
  const v = await api.getVideo(id);
  if (wantsJson(values)) return json({ assets: v.assets ?? [] });
  if (!v.assets?.length) {
    out(c.gray("No files yet."));
    return;
  }
  table(
    ["KIND", "SCENE", "SIZE", "DURATION"],
    v.assets.map((a) => [
      a.kind,
      a.sceneIndex == null ? "-" : String(a.sceneIndex),
      humanSize(a.sizeBytes),
      humanDuration(a.durationSeconds),
    ])
  );
}

/** « Amina Tolé » → « amina-tole » : un nom de fichier sûr sur tout système. */
function slug(title) {
  return String(title ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/**
 * Les ids sont des UUID : accepter un préfixe évite d'avoir à les copier en
 * entier, puisque `tubetube list` n'en affiche que les 8 premiers caractères.
 */
function requireId(positionals) {
  const id = positionals[0];
  if (!id) throw new Error("Missing video id. Run `tubetube list` to see them.");
  return id;
}

export async function resolveId(prefix) {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}/i.test(prefix)) return prefix;
  const { videos } = await api.listVideos({ limit: 100 });
  const matches = videos.filter((v) => v.id.startsWith(prefix.toLowerCase()));
  if (matches.length === 1) return matches[0].id;
  if (matches.length > 1) throw new Error(`"${prefix}" matches ${matches.length} videos — use a longer id.`);
  throw new Error(`No video starting with "${prefix}" in your last 100 videos.`);
}
