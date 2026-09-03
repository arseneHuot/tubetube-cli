import { api } from "../api.js";
import { wantsJson } from "../args.js";
import { c, json, out, table } from "../ui.js";

/** `tubetube styles` — styles visuels acceptés par --style. */
export async function styles(values) {
  const { styles: list } = await api.options();
  if (wantsJson(values)) return json(list);
  const shown = values.all ? list : list.filter((s) => s.featured || s.custom);
  table(
    ["STYLE", "", "PROMPT"],
    shown.map((s) => [
      s.name,
      s.custom ? c.magenta("custom") : s.featured ? c.gray("featured") : "",
      c.gray(s.prompt.length > 60 ? `${s.prompt.slice(0, 59)}…` : s.prompt),
    ])
  );
  if (!values.all && shown.length < list.length)
    out(c.gray(`\n${list.length - shown.length} more — tubetube styles --all`));
}

/** `tubetube engines` — moteurs vidéo et durées de scène possibles. */
export async function engines(values) {
  const { engines: list } = await api.options();
  if (wantsJson(values)) return json(list);
  table(
    ["ENGINE", "NAME", "SCENE DURATIONS"],
    list.map((e) => [e.id, e.name, c.gray(e.sceneDurations.join(", ") + " s")])
  );
}

/** `tubetube options` — tout le référentiel, surtout utile en `-o json`. */
export async function options(values) {
  const data = await api.options();
  if (wantsJson(values)) return json(data);
  out(c.bold("Content types") + `  ${data.contentTypes.join(", ")}`);
  out(c.bold("Formats") + `        ${data.formats.join(", ")}`);
  out(c.bold("Audio sources") + `  ${data.audioSources.join(", ")}`);
  out(c.bold("Image models") + `   ${data.imageModels.map((m) => m.id).join(", ")}`);
  out(c.bold("Engines") + `        ${data.engines.length} — tubetube engines`);
  out(c.bold("Styles") + `         ${data.styles.length} — tubetube styles`);
}
