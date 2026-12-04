/**
 * Rift Ascent — Steam pack script.
 *
 * Packs the Electron wrapper for Windows (x64) via electron-builder.
 * The game file is embedded into the app resources at PACKAGE time from the
 * SHARED build (extraResources) — a build artifact snapshot, not a second
 * source copy. The source of truth stays the shared file; re-run this after
 * a shared update to refresh the snapshot.
 *
 *   node pack.js demo   -> dist/Rift Ascent Demo-*-win-x64/ (free file)
 *   node pack.js full   -> dist/Rift Ascent-*-win-x64/      (full file)
 *
 * The edition is passed to the app at runtime through RIFT_STEAM_EDITION
 * baked into the packaged main process env is NOT how Electron works — the
 * packaged app instead reads steam.config.json > defaultEdition, which this
 * script rewrites per-edition into the packaged config (the source config in
 * this directory is left untouched). The same is done for
 * steamworks-config.js > edition (the Steamworks config's own per-build
 * field) — its source file is likewise left untouched.
 * NEVER package a steam_appid.txt (none exists here; do not add one).
 */
'use strict';

const { build, Platform, Arch } = require('electron-builder');
const fs = require('fs');
const path = require('path');

const edition = (process.argv[2] || 'demo').toLowerCase();
if (edition !== 'demo' && edition !== 'full') {
  console.error('usage: node pack.js <demo|full>');
  process.exit(1);
}

const root = __dirname;
const config = JSON.parse(fs.readFileSync(path.join(root, 'steam.config.json'), 'utf8'));
const editionCfg = config.editions[edition];
const gameFile = path.resolve(root, editionCfg.gameFile);
if (!fs.existsSync(gameFile)) {
  console.error(`game file not found for ${edition}: ${gameFile}`);
  process.exit(1);
}

// The packaged app must know its edition without an env var: the pack
// embeds a per-edition copy of the config (defaultEdition set) next to the
// app code. The source steam.config.json is NOT modified. The copies live in
// pack-tmp/ (gitignored) — NOT dotfiles, because electron-builder's file
// matcher silently skips dotfile `from` entries.
fs.mkdirSync(path.join(root, 'pack-tmp'), { recursive: true });
const packagedConfig = JSON.parse(JSON.stringify(config));
packagedConfig.defaultEdition = edition;
const packagedConfigPath = path.join(root, 'pack-tmp', 'steam.config.json');
fs.writeFileSync(packagedConfigPath, JSON.stringify(packagedConfig, null, 2) + '\n');

// Same for the Steamworks config: its `edition` field selects which App ID
// (fullAppId / demoAppId) is live. Exactly one `edition: '...',` line must
// exist in the source; anything else is a bug — fail loudly instead of
// shipping a build with the wrong edition.
const swConfigSrc = fs.readFileSync(path.join(root, 'steamworks-config.js'), 'utf8');
const swEditionMatches = swConfigSrc.match(/  edition: '(?:demo|full)',/g) || [];
if (swEditionMatches.length !== 1) {
  console.error(`steamworks-config.js has ${swEditionMatches.length} edition lines (expected 1); refusing to pack.`);
  fs.unlinkSync(packagedConfigPath);
  process.exit(1);
}
const packagedSwConfigPath = path.join(root, 'pack-tmp', 'steamworks-config.js');
fs.writeFileSync(
  packagedSwConfigPath,
  swConfigSrc.replace(/  edition: '(?:demo|full)',/, `  edition: '${edition}',`)
);

function cleanupTempFiles() {
  for (const p of [packagedConfigPath, packagedSwConfigPath]) {
    try { fs.unlinkSync(p); } catch (_e) {}
  }
  try { fs.rmdirSync(path.join(root, 'pack-tmp')); } catch (_e) {}
}

const appName = editionCfg.appName;

build({
  // Windows first. Explicit target: without it electron-builder builds for
  // the HOST platform (on this Linux VM it defaulted to linux and died in
  // snap-template extraction — tar cannot chown to uid 1000 here).
  targets: Platform.WINDOWS.createTarget('dir', Arch.x64),
  config: {
    appId: `com.garebear99.riftascent${edition === 'demo' ? '.demo' : ''}`,
    productName: appName,
    directories: { output: path.join(root, 'dist'), app: root },
    files: [
      'main.js',
      'preload.js',
      'package.json',
      // The per-edition configs: `from` MUST be a directory — copyFiles
      // does copyDir(from, to, {filter}), so a single-file `from` copies
      // nothing (verified in app-builder-lib's fileMatcher.js). The filter
      // selects the two rewritten configs; `to` defaults to the app dir,
      // so they land as steam.config.json / steamworks-config.js.
      { from: 'pack-tmp', filter: ['steam.config.json', 'steamworks-config.js'] },
      // Steamworks integration (Steamworks subagent). The per-edition
      // config is packaged AS steamworks-config.js (see the pack-tmp entry
      // above).
      'steamworks.js',
      'steamworks-ipc.js',
      'preload-steamworks.js',
      'steamworks-definitions.json',
      'steamworks-mapping.md',
      // NEVER include a steam_appid.txt (dev-only file; must not ship).
    ],
    extraResources: [
      // Build-time snapshot of the SHARED game file (see header comment).
      { from: gameFile, to: 'game/index.html' },
    ],
    asar: false,
    win: {
      // Unsigned dev/dir build: rcedit + code signing need Wine on Linux
      // (no wine on this VM) and a real certificate on the release machine.
      // The shipped Windows build signs on the release machine; this flag
      // only skips the sign-and-edit-executable step for local packaging.
      signAndEditExecutable: false,
      target: [{ target: 'dir', arch: ['x64'] }],
      artifactName: '${productName}-${version}-win-${arch}.${ext}',
    },
  },
})
  .then(() => {
    cleanupTempFiles();
    console.log(`[rift-steam] packed ${edition} -> ${path.join(root, 'dist')}`);
    console.log(`[rift-steam] game snapshot: ${gameFile} -> resources/game/index.html`);
  })
  .catch((err) => {
    cleanupTempFiles();
    console.error('[rift-steam] pack failed:', err && err.message);
    process.exit(1);
  });
