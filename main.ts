// Floodlight Derby hand-in program (Node 22, standard library only).
//
// The game itself is the static site under game/ — index.html plus ES modules,
// no build step, no network. This program copies game/ and screenshots/ from
// beside itself into the output directory (/output in the grader, or
// MAKEFUN_OUTPUT_DIR when run locally) and writes dossier.json there with the
// vendored make.fun library, which is the summary the judge reads.
//
// Local check:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it locally:
//   node serve.ts   then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces, passed through so a local run refuses exactly
// what the grader would refuse instead of handing in a doomed entry.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryIntoOutput(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  const shots = join(repoRoot, 'screenshots');
  if (existsSync(shots)) {
    cpSync(shots, join(outputDir, 'screenshots'), { recursive: true });
  }
}

function writeDossier(): void {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
}

try {
  copyEntryIntoOutput();
  writeDossier();
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`main.ts: entry refused before hand-in: ${error.message}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
