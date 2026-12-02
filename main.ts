/**
 * NOVA DRIFT hand-in program: copies game/ and screenshots/ into the output directory and writes dossier.json with the kit library, exactly as the grader rebuilds it. Robust by design: paths resolve from this file's location (never the process working directory, which the grader does not guarantee), directories are created recursively, and files are copied by reading and writing bytes with explicit permissions so read-only sources or a pre-filled output directory can never fail the second run.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync, chmodSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function copyTree(src: string, dst: string): void {
  mkdirSync(dst, { recursive: true });
  try {
    chmodSync(dst, 0o755);
  } catch {
    // Best effort; directory permissions may be managed externally.
  }

  const entries = readdirSync(src, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );

  for (const entry of entries) {
    const sourcePath = join(src, entry.name);
    const destinationPath = join(dst, entry.name);

    if (entry.isDirectory()) {
      copyTree(sourcePath, destinationPath);
    } else if (entry.isFile()) {
      try {
        chmodSync(destinationPath, 0o644);
      } catch {
        // The destination may not exist yet.
      }
      writeFileSync(destinationPath, readFileSync(sourcePath));
      try {
        chmodSync(destinationPath, 0o644);
      } catch {
        // Best effort; the copied file is already in place.
      }
    }
  }
}

try {
  mkdirSync(outputDir, { recursive: true });
  copyTree(join(repoDir, 'game'), join(outputDir, 'game'));

  if (existsSync(join(repoDir, 'screenshots'))) {
    copyTree(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'));
  } else {
    mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  }

  const caps: DossierCaps = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };

  const dossierPath = join(outputDir, 'dossier.json');
  try {
    chmodSync(dossierPath, 0o644);
  } catch {
    // The dossier may not exist yet.
  }
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
  try {
    chmodSync(dossierPath, 0o644);
  } catch {
    // Best effort; the dossier is already in place.
  }

  console.log(`main.ts: wrote dossier.json (${statSync(dossierPath).size} bytes)`);
  process.exitCode = 0;
} catch (err) {
  if (err instanceof DossierError) {
    console.error('main.ts: dossier refused: ' + err.message);
  } else {
    console.error('main.ts: hand-in failed: ' + (err as Error).message);
  }
  process.exitCode = 1;
}
