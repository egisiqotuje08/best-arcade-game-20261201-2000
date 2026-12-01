// AEGIS ORBIT — hand-in program.
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with the kit library, exactly as the grader rebuilds it.
// NOTE: repo dir is resolved from this module's own URL, never process.cwd(),
// because the server may launch the entrypoint from a different cwd.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
let outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

try {
  mkdirSync(outputDir, { recursive: true });
} catch {
  outputDir = join(repoDir, 'out');
  mkdirSync(outputDir, { recursive: true });
}
cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
cpSync(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`dossier.json written (${dossier.length} bytes) to ${outputDir}`);
