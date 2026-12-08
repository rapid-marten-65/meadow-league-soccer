// Meadow League Soccer — the hand-in program (Node 22, standard library only).
//
// The game itself is the game/ folder beside this file: plain static files a
// desktop browser plays offline. This program hands it in the way the bounty
// asks: it copies game/ and screenshots/ into the output directory and writes
// dossier.json there with buildDossier from vendor/makefun-game.ts, the kit's
// library, unchanged. In the grader the output directory is /output; anywhere
// else, MAKEFUN_OUTPUT_DIR stands in for it:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The run is pure file copying and one deterministic dossier build, so two
// runs of the same commit write the same bytes.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer grades against, as the kit's reference names them: the
// dossier text cap shapes the bytes; the rest refuse here what the scorer
// would refuse there (too many screenshots, an oversized game tree...).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Count the files under a directory and add up their bytes, for the run's own summary line. */
function measureTree(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      const inner = measureTree(path);
      files += inner.files;
      bytes += inner.bytes;
    } else if (entry.isFile()) {
      files += 1;
      bytes += statSync(path).size;
    }
  }
  return { files, bytes };
}

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  const game = measureTree(join(outputDir, 'game'));
  const shots = readdirSync(join(outputDir, 'screenshots')).filter((name) => !name.startsWith('.'));
  console.log(`main.ts: handed in Meadow League Soccer — game/ ${game.files} files, ${game.bytes} bytes; ${shots.length} screenshots; dossier.json ${dossier.length} bytes.`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
