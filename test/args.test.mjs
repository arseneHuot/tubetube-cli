import { test } from "node:test";
import assert from "node:assert/strict";
import { ArgError, parseArgs, wantsJson, withGlobals } from "../src/args.js";

const SPEC = withGlobals({
  options: ["title", "style", "scene-duration"],
  flags: ["wait", "dry-run"],
});

test("args : options avec espace et avec égal", () => {
  const a = parseArgs(["--title", "My song", "--style=Pixar"], SPEC);
  assert.equal(a.values.title, "My song");
  assert.equal(a.values.style, "Pixar");
});

test("args : un drapeau n'avale pas l'argument suivant", () => {
  const a = parseArgs(["--wait", "abc123"], SPEC);
  assert.equal(a.values.wait, true);
  assert.deepEqual(a.positionals, ["abc123"]);
});

test("args : option sans valeur = erreur explicite", () => {
  // Silencieusement ignoré, ça lancerait une vidéo avec de mauvais réglages
  // — donc des crédits dépensés pour rien.
  assert.throws(() => parseArgs(["--title"], SPEC), ArgError);
  assert.throws(() => parseArgs(["--title", "--wait"], SPEC), ArgError);
});

test("args : drapeau inconnu = erreur (faute de frappe attrapée)", () => {
  assert.throws(() => parseArgs(["--titel", "x"], SPEC), /Unknown option --titel/);
});

test("args : alias courts et sortie JSON", () => {
  assert.equal(wantsJson(parseArgs(["-o", "json"], SPEC).values), true);
  assert.equal(wantsJson(parseArgs(["--json"], SPEC).values), true);
  assert.equal(wantsJson(parseArgs(["-o", "text"], SPEC).values), false);
  assert.equal(parseArgs(["-h"], SPEC).values.help, true);
});

test("args : `--` passe le reste en positionnels", () => {
  const a = parseArgs(["--wait", "--", "--not-an-option"], SPEC);
  assert.deepEqual(a.positionals, ["--not-an-option"]);
});

test("args : les valeurs négatives restent des valeurs", () => {
  const a = parseArgs(["--scene-duration=-1"], SPEC);
  assert.equal(a.values["scene-duration"], "-1");
});
