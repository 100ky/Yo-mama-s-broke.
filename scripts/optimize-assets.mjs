import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';

const rawTracksDir = path.resolve('raw/tracks');
const rawCarsDir = path.resolve('raw/cars');
const outTracksDir = path.resolve('public/models/tracks');
const outCarsDir = path.resolve('public/models/cars');

function listGlbFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => file.toLowerCase().endsWith('.glb'))
    .map((file) => path.join(dir, file));
}

function optimizeFile(inputPath, outputPath, args) {
  mkdirSync(path.dirname(outputPath), { recursive: true });
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const result = spawnSync(
    command,
    ['@gltf-transform/cli', 'optimize', inputPath, outputPath, ...args],
    { stdio: 'inherit' },
  );
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const trackFiles = listGlbFiles(rawTracksDir);
const carFiles = listGlbFiles(rawCarsDir);

if (trackFiles.length === 0 && carFiles.length === 0) {
  console.log(
    'Nenalezeny žádné .glb soubory v raw/tracks/ ani raw/cars/. Vlož modely a spusť příkaz znovu.',
  );
  process.exit(0);
}

for (const file of trackFiles) {
  const outFile = path.join(outTracksDir, path.basename(file));
  console.log(`Optimalizuji trať: ${file} -> ${outFile}`);
  optimizeFile(file, outFile, [
    '--compress',
    'meshopt',
    '--meshopt-level',
    'high',
    '--texture-compress',
    'webp',
    '--texture-size',
    '1024',
  ]);
}

for (const file of carFiles) {
  const outFile = path.join(outCarsDir, path.basename(file));
  console.log(`Optimalizuji auto (zachovávám uzly): ${file} -> ${outFile}`);
  optimizeFile(file, outFile, [
    '--compress',
    'meshopt',
    '--flatten',
    'false',
    '--join',
    'false',
    '--texture-compress',
    'webp',
    '--texture-size',
    '512',
  ]);
}
