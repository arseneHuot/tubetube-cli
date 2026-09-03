import { readFile } from "node:fs/promises";
import { api, ApiError } from "../api.js";
import { wantsJson } from "../args.js";
import { c, json, out } from "../ui.js";
import { watch, download, resolveId } from "./videos.js";

/**
 * `tubetube create` — construit `params`, chiffre le coût, puis lance.
 *
 * Le CLI ne duplique AUCUNE règle de tarification ni de validation : il
 * demande le devis au serveur (/api/v1/quote) et affiche ce qu'il répond.
 * Les valeurs par défaut sont celles du schéma partagé, appliquées côté
 * serveur — ne pas les recopier ici évite qu'elles divergent.
 */
export async function create(values, positionals) {
  const asJson = wantsJson(values);

  const params = await buildParams(values, positionals);
  const title = values.title ?? deriveTitle(params.lyrics);

  // Devis d'abord, toujours : c'est ce qui permet à --dry-run d'exister et à
  // l'utilisateur de voir le coût avant de s'engager.
  const quote = await api.quote(params);

  if (values["dry-run"]) {
    if (asJson) return json({ title, params, quote });
    printQuote(title, quote);
    out(c.gray("\nDry run — nothing was launched. Remove --dry-run to create it."));
    return;
  }

  if (!asJson) printQuote(title, quote);
  if (!quote.affordable) {
    throw new Error(
      `Not enough credits: this video needs ${quote.credits} and you have ${quote.balance}. Top up at https://www.tubetube.io/credits`
    );
  }

  let created;
  try {
    created = await api.createVideo({
      title,
      description: values.description,
      tags: values.tags ? values.tags.split(",").map((t) => t.trim()).filter(Boolean) : [],
      params,
    });
  } catch (e) {
    if (e instanceof ApiError && e.code === "insufficient_credits")
      throw new Error(`Not enough credits: needs ${e.details?.needed}, balance ${e.details?.balance}.`);
    throw e;
  }

  const video = created.video;
  if (asJson && !values.wait) return json(created);
  if (!asJson) {
    out(`${c.green("✓")} Launched ${c.bold(title)} ${c.gray(video.id)}`);
    out(c.gray(`  ${video.url}`));
    out(c.gray(`  ${created.creditsReserved} credits reserved — unused ones are refunded.`));
  }

  if (!values.wait) {
    if (!asJson) out(c.gray(`  Follow it with: tubetube watch ${video.id.slice(0, 8)}`));
    return;
  }

  const final = await watch(values, [video.id]);
  if (final?.status === "completed" && values.download) {
    if (!asJson) out("");
    await download({ ...values, output_dir: values["output-dir"] }, [video.id]);
  }
}

/** Construit `params` à partir des drapeaux, d'un fichier, ou d'une vidéo existante. */
async function buildParams(values, positionals) {
  // 1) Base : fichier JSON complet, ou paramètres d'une vidéo existante.
  let base = {};
  if (values["params-file"]) {
    base = JSON.parse(await readFile(values["params-file"], "utf8"));
  } else if (values.from) {
    // Même tolérance que les commandes positionnelles : `tubetube list`
    // n'affiche que 8 caractères, on ne va pas exiger l'uuid complet ici.
    const source = await api.getVideo(await resolveId(values.from));
    base = { ...(source.params ?? {}) };
    // `sourceAudioPath` est CONSERVÉ : sur une recette bâtie autour d'un mp3
    // uploadé (audioSource upload / upload_cover), le retirer produirait une
    // recette invalide. Le fichier appartient au même compte, et le serveur
    // revérifie cette appartenance au lancement.
  }

  // 2) Texte : --lyrics, --lyrics-file, ou l'entrée standard (`cat song.txt | tubetube create`).
  let lyrics = values.lyrics ?? base.lyrics ?? null;
  if (values["lyrics-file"]) lyrics = await readFile(values["lyrics-file"], "utf8");
  if (!lyrics && !process.stdin.isTTY) lyrics = await readStdin();
  if (!lyrics?.trim())
    throw new Error(
      "No text provided. Use --lyrics, --lyrics-file <file>, --from <video-id>, or pipe it in."
    );

  const params = {
    ...base,
    contentType: values.type ?? base.contentType ?? "song",
    format: values.format ?? base.format ?? "16:9",
    lyrics: lyrics.trim(),
  };

  // 3) Style visuel : le schéma attend le PROMPT complet (imageStyle) et
  // garde le nom du preset (imagePreset). On résout le nom via l'API pour ne
  // pas embarquer une copie des styles dans le CLI.
  if (values["style-text"]) {
    params.imageStyle = values["style-text"];
    delete params.imagePreset;
  } else if (values.style) {
    const { styles } = await api.options();
    const wanted = values.style.toLowerCase();
    const match =
      styles.find((s) => s.name.toLowerCase() === wanted) ??
      styles.find((s) => s.name.toLowerCase().includes(wanted));
    if (!match)
      throw new Error(
        `Unknown style "${values.style}". Run \`tubetube styles\` to list them.`
      );
    params.imagePreset = match.name;
    params.imageStyle = match.prompt;
  }
  if (!params.imageStyle)
    throw new Error("No visual style. Pass --style \"Pixar-style 3D\" (see `tubetube styles`).");

  // 4) Réglages optionnels — seuls ceux fournis sont envoyés, le serveur
  // applique ses propres valeurs par défaut pour le reste.
  if (values.engine) params.videoEngine = values.engine;
  if (values["scene-duration"]) params.sceneDuration = Number(values["scene-duration"]);
  if (values.duration) params.targetDurationSec = Number(values.duration);
  if (values["audio-source"]) params.audioSource = values["audio-source"];
  if (!params.audioSource) params.audioSource = params.contentType === "song" ? "suno" : "elevenlabs_tts";
  if (values["music-style"]) params.musicStyle = values["music-style"];
  if (values.voice) params.voiceId = values.voice;
  if (values["image-model"]) params.imageProvider = values["image-model"];
  if (values.upscale) params.upscale = values.upscale;
  if (values.language) params.language = values.language;
  if (values["scene-instructions"]) params.sceneInstructions = values["scene-instructions"];
  if (values["no-sync"]) params.syncVisuals = false;
  if (values["bg-sound"]) params.backgroundSound = true;
  if (values.motion) params.motionStyle = values.motion;

  return params;
}

function readStdin() {
  return new Promise((resolve, reject) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      data += chunk;
    });
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", reject);
  });
}

/** Titre implicite : la première ligne non vide du texte, tronquée. */
function deriveTitle(lyrics) {
  const first = lyrics
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith("["));
  return (first ?? "Untitled video").slice(0, 80);
}

function printQuote(title, quote) {
  out(`${c.bold(title)}`);
  // « reserved » et non « cost » : le devis inclut une marge, et tout ce qui
  // n'est pas produit revient sur le solde à la fin du job.
  out(
    `  ${c.bold(String(quote.credits))} credits reserved ${c.gray(
      `· ~${quote.scenes} scenes · balance ${quote.balance.toLocaleString("en-US")}`
    )}`
  );
  const lines = quote.breakdown ?? [];
  if (lines.length === 0) return;
  const width = Math.min(46, Math.max(...lines.map((l) => l.label.length)));
  for (const line of lines)
    out(
      c.gray(
        `    ${line.label.padEnd(width)}  ${String(line.detail).padEnd(10)}  ${String(line.credits).padStart(6)}`
      )
    );
}
