#!/usr/bin/env node
import { run } from "../src/main.js";

run(process.argv.slice(2)).catch((err) => {
  // Filet de sécurité : une exception non prévue ne doit jamais afficher une
  // stack trace brute à un utilisateur qui voulait juste faire une vidéo.
  process.stderr.write(`tubetube: ${err?.message ?? err}\n`);
  process.exit(1);
});
