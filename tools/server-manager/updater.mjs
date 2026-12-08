import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, copyFile, writeFile } from 'node:fs/promises';
import { ManagedServer, assertPortAvailable, run } from './process.mjs';
import { checkedPath, protectedFile, plainPath, exists, hash, writeJson, readJson, copyTree, replaceFile, inside } from './files.mjs';
import { GitHubReleases, DEFAULT_REPOSITORY } from './github-releases.mjs';
import { RELEASE_MANIFEST, newer, readPackage, validateManifest, zip } from './release-package.mjs';

export { DEFAULT_REPOSITORY };

export class Updater {
  constructor({ root, dataDir, server, repository = DEFAULT_REPOSITORY, log = console.log,
    installDependencies, probeCandidate, releases }) {
    Object.assign(this, { root, dataDir, server, repository, log });
    this.releases = releases || new GitHubReleases(repository);
    if (inside(dataDir, root) || inside(path.join(root, '.server-manager'), dataDir)
      || inside(path.join(root, 'node_modules'), dataDir)) throw new Error('Datakatalogen överlappar installationens arbetskatalog.');
    this.home = path.join(root, '.server-manager');
    this.stateFile = path.join(this.home, 'installed.json');
    this.journalFile = path.join(this.home, 'transaction.json');
    this.installDependencies = installDependencies || ((stage) => this.npmInstall(stage));
    this.probeCandidate = probeCandidate || ((stage, data) => this.probe(stage, data));
  }

  git(args, cwd = this.root) { return run('git', ['-c', 'core.autocrlf=false', ...args], { cwd }); }

  async pending() { return readJson(this.journalFile); }

  async requireIdle() {
    if (await this.pending()) throw new Error('En ofärdig uppdatering finns. Läs status och kör recover innan start eller ny uppdatering.');
  }

  async currentVersion() {
    const state = await readJson(this.stateFile);
    if (state) return state;
    const packaged = await readJson(await plainPath(this.root, RELEASE_MANIFEST));
    if (packaged) return validateManifest(packaged, this.root, this.dataDir);
    if (await exists(path.join(this.root, '.git'))) return { commit: (await this.git(['rev-parse', 'HEAD'])).trim() };
    return {};
  }

  async check() {
    const state = await this.currentVersion();
    const release = await this.releases.latest();
    const current = state.tag || `Git ${state.commit?.slice(0, 12) || 'okänd'}`;
    if (!release) return { current, latest: null, available: false, reason: 'Ingen publicerad stabil release finns.' };
    if (state.tag === release.tag_name && state.releaseId && state.releaseId !== release.id) {
      throw new Error('Installerad release-tagg har återpublicerats. Skapa ett nytt versionsnummer.');
    }
    const available = !state.tag || newer(release.tag_name, state.tag);
    return { current, latest: release.tag_name, available, release,
      reason: available ? 'Uppdatering tillgänglig' : state.tag === release.tag_name ? 'Aktuell' : 'Installerad version är nyare; ingen nedgradering.' };
  }

  async tree(directory, commit = 'HEAD') {
    const result = await this.git(['ls-tree', '-rz', commit], directory);
    const files = [];
    const seen = new Set();
    for (const entry of result.split('\0').filter(Boolean)) {
      const tab = entry.indexOf('\t');
      const name = entry.slice(tab + 1);
      checkedPath(this.root, name);
      if (protectedFile(name, this.root, this.dataDir)) continue;
      if (!/^100(644|755) blob [a-f0-9]+$/.test(entry.slice(0, tab))) throw new Error(`Länk eller submodule stöds inte: ${name}`);
      const key = name.toLowerCase();
      if (seen.has(key)) throw new Error(`Filnamn kolliderar på Windows: ${name}`);
      seen.add(key);
      files.push(name);
    }
    return files.sort();
  }

  async baseline() {
    const installed = await readJson(this.stateFile);
    if (installed) return installed;
    if (await exists(await plainPath(this.root, RELEASE_MANIFEST))) return readPackage(this.root, { dataDir: this.dataDir });
    if (!await exists(path.join(this.root, '.git'))) throw new Error('Installationen saknar release.json. Installera ett byggt releasepaket eller migrera från ett rent Git-checkout.');
    // On first use, HEAD is the baseline. Uncommitted tracked edits must not be
    // silently adopted and later overwritten. Ignored/user files remain local.
    const names = await this.tree(this.root);
    // Honor the installation's checkout filters (notably CRLF on Windows).
    const dirty = (await run('git', ['diff', '--name-only', '-z', 'HEAD'], { cwd: this.root })).split('\0').filter(Boolean)
      .filter((name) => !protectedFile(name, this.root, this.dataDir));
    if (dirty.length) throw new Error(`Lokala ändringar blockerar uppdateringen: ${dirty.slice(0, 8).join(', ')}`);
    const files = Object.create(null);
    for (const name of names) files[name] = await hash(await plainPath(this.root, name));
    return { commit: (await this.git(['rev-parse', 'HEAD'])).trim(), files };
  }

  async validateLocal(state, nextFiles) {
    for (const [name, expected] of Object.entries(state.files)) {
      if (protectedFile(name, this.root, this.dataDir)) throw new Error(`Skyddad fil i installationsmanifest: ${name}`);
      const file = await plainPath(this.root, name);
      if (!await exists(file) || await hash(file) !== expected) throw new Error(`Lokalt ändrad eller saknad fil blockerar patch: ${name}`);
    }
    const oldNames = new Map(Object.keys(state.files).map((name) => [name.toLowerCase(), name]));
    for (const name of Object.keys(nextFiles)) {
      const oldName = oldNames.get(name.toLowerCase());
      if (oldName && oldName !== name) throw new Error(`Ändring av enbart stora/små bokstäver måste hanteras manuellt: ${name}`);
      const file = await plainPath(this.root, name);
      if (!Object.hasOwn(state.files, name) && await exists(file)) throw new Error(`Ny fil skulle skriva över en lokal fil: ${name}`);
    }
  }

  async prepare() {
    await this.requireIdle();
    await plainPath(this.root, '.server-manager');
    const remote = await this.check();
    if (!remote.available) return null;
    const state = await this.baseline();
    await mkdir(this.home, { recursive: true });
    const stage = path.join(this.home, `stage-${randomUUID()}`);
    const archive = `${stage}.zip`;
    this.log(`Hämtar release ${remote.latest} till separat katalog och verifierar SHA-256...`);
    await this.releases.download(remote.release, archive);
    await zip('Expand', archive, stage);
    const next = await readPackage(stage, { exact: true });
    if (next.tag !== remote.latest) throw new Error('Paketets version stämmer inte med GitHub-releasen.');
    if (!state.tag) await this.releases.assertForward(state.commit, next.commit);
    // Apply the installation's custom data-directory protection too.
    validateManifest(await readJson(path.join(stage, RELEASE_MANIFEST)), this.root, this.dataDir);
    next.releaseId = remote.release.id;
    const { files } = next;
    const pkg = JSON.parse(await readFile(path.join(stage, 'package.json'), 'utf8'));
    if (pkg.engines?.node !== process.versions.node) throw new Error(`Uppdateringen kräver Node ${pkg.engines?.node}; manager kör ${process.versions.node}. Uppgradera runtime manuellt.`);
    await this.validateLocal(state, files);
    this.log('Installerar låsta produktionsberoenden och provar kandidaten med tom testdata...');
    await this.installDependencies(stage);
    await this.probeCandidate(stage, path.join(this.home, `probe-empty-${randomUUID()}`));
    return { stage, state, next };
  }

  async npmInstall(stage) {
    const npm = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
    if (!await exists(npm)) throw new Error('npm saknas bredvid Node. Starta via ServerManager.ps1.');
    await run(process.execPath, [npm, 'ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'],
      { cwd: stage, log: this.log, timeoutMs: 600000 });
    await writeFile(path.join(stage, 'node_modules', '.vvc-package-lock.sha256'), `${await hash(path.join(stage, 'package-lock.json'))}\n`);
  }

  async probe(stage, dataDir) {
    const candidate = new ManagedServer({ root: stage, dataDir, port: 0, host: '127.0.0.1', log: this.log,
      env: { VVC_BOOTSTRAP_ADMIN: '', GAME_TIME_SCALE: '1' } });
    try {
      const ready = await candidate.start();
      const response = await fetch(`http://127.0.0.1:${ready.port}/`, { signal: AbortSignal.timeout(10000) });
      await response.arrayBuffer();
      if (!response.ok) throw new Error(`Startkontrollen fick HTTP ${response.status}.`);
    } finally { await candidate.stop(); }
  }

  async backupData(destination) {
    // dataDir may live outside the install, but the backup always belongs to
    // this transaction. copyTree refuses junctions and verifies every file.
    if (await exists(this.dataDir)) await copyTree(this.dataDir, destination);
    else await mkdir(destination, { recursive: true });
  }

  async apply(prepared) {
    if (!prepared) return { updated: false };
    await this.requireIdle();
    const { stage, state, next } = prepared;
    await this.validateLocal(state, next.files);
    const wasRunning = this.server.running;
    const options = this.server.options || {};
    const backup = path.join(this.home, `backup-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`);
    const changes = [...new Set([...Object.keys(state.files), ...Object.keys(next.files)])]
      .filter((name) => state.files[name] !== next.files[name]);
    const transaction = { version: 1, phase: 'stopping', stage, backup, dataDir: this.dataDir, state, next, changes,
      hadModules: await exists(path.join(this.root, 'node_modules')), wasRunning, options };
    // Persist intent before shutdown so a failed flush blocks future automatic
    // attempts too, including after a manager restart.
    await writeJson(this.journalFile, transaction);
    if (wasRunning) await this.server.stop();
    await assertPortAvailable(this.server.port, this.server.host);
    transaction.phase = 'preparing';
    await writeJson(this.journalFile, transaction);
    try {
      this.log('Servern är stoppad. Säkerhetskopierar och verifierar hela datakatalogen...');
      await this.backupData(path.join(backup, 'data'));
      const probeData = path.join(this.home, `probe-existing-${randomUUID()}`);
      await copyTree(path.join(backup, 'data'), probeData);
      this.log('Provar den nya servern mot en kopia av befintlig data...');
      await this.probeCandidate(stage, probeData);
      await this.validateLocal(state, next.files);
      for (const name of changes) {
        if (!Object.hasOwn(state.files, name)) continue;
        const target = checkedPath(path.join(backup, 'code'), name);
        await mkdir(path.dirname(target), { recursive: true });
        await copyFile(await plainPath(this.root, name), target);
        if (await hash(target) !== state.files[name]) throw new Error(`Kodbackup kunde inte verifieras: ${name}`);
      }
      transaction.phase = 'applying';
      await writeJson(this.journalFile, transaction);
      for (const name of changes) {
        const target = await plainPath(this.root, name);
        if (Object.hasOwn(next.files, name)) {
          const source = await plainPath(stage, name);
          if (await hash(source) !== next.files[name]) throw new Error(`Kandidatfilen ändrades efter kontroll: ${name}`);
          await replaceFile(source, target);
        } else await rm(target); // Exact managed file only; no recursive sync/delete.
      }
      if (transaction.hadModules) await rename(path.join(this.root, 'node_modules'), path.join(backup, 'node_modules'));
      await rename(path.join(stage, 'node_modules'), path.join(this.root, 'node_modules'));
      // The next process may migrate SQLite. Once activation begins, never
      // restore old data automatically or silently start an older schema.
      transaction.phase = 'activating';
      await writeJson(this.journalFile, transaction);
      if (wasRunning) await this.server.start(options);
      await writeJson(this.stateFile, next);
      await writeJson(path.join(backup, 'transaction.json'), { ...transaction, phase: 'complete' });
      await rm(this.journalFile);
      this.log(`Uppdaterad till ${next.tag}. Backup: ${backup}`);
      return { updated: true, backup, tag: next.tag, commit: next.commit };
    } catch (error) {
      if (transaction.phase === 'activating') {
        if (this.server.running) {
          try { await this.server.stop(); } catch (stopError) { this.log(stopError.message); }
        }
        this.log(`Starten/aktiveringen misslyckades. Servern startas inte om automatiskt. Backup: ${backup}`);
      } else {
        await this.restore(transaction);
        if (wasRunning) await this.server.start(options);
      }
      throw error;
    }
  }

  async restore(transaction) {
    if (this.server.running) throw new Error('Stoppa servern innan återställning.');
    await assertPortAvailable(this.server.port, this.server.host);
    if (['stopping', 'preparing'].includes(transaction.phase)) {
      await rm(this.journalFile);
      return;
    }
    const { backup, changes, state } = transaction;
    // Verify paths and all backups before the first restore write.
    if (!inside(this.home, backup) || path.dirname(backup) !== this.home) throw new Error('Ogiltig backupkatalog.');
    for (const name of changes) {
      if (protectedFile(name, this.root, this.dataDir)) throw new Error(`Skyddad fil i transaktionen: ${name}`);
      await plainPath(this.root, name);
      if (Object.hasOwn(state.files, name) && await hash(await plainPath(path.join(backup, 'code'), name)) !== state.files[name]) {
        throw new Error(`Backupen är skadad: ${name}`);
      }
    }
    for (const name of changes) {
      const target = await plainPath(this.root, name);
      if (Object.hasOwn(state.files, name)) await replaceFile(checkedPath(path.join(backup, 'code'), name), target);
      else await rm(target, { force: true });
    }
    const oldModules = path.join(backup, 'node_modules');
    const modules = path.join(this.root, 'node_modules');
    if (await exists(oldModules)) {
      if (await exists(modules)) await rename(modules, path.join(backup, `failed-modules-${randomUUID()}`));
      await rename(oldModules, modules);
    } else if (!transaction.hadModules && await exists(modules)) {
      await rename(modules, path.join(backup, `failed-modules-${randomUUID()}`));
    }
    await writeJson(this.stateFile, state);
    await rm(this.journalFile);
    this.log('Tidigare kod och beroenden är återställda. Datakatalogen har bevarats.');
  }

  async recover() {
    const transaction = await this.pending();
    if (!transaction) return this.log('Ingen ofärdig uppdatering finns.');
    if (transaction.phase === 'activating') {
      throw new Error(`Aktivering påbörjades och databasen kan ha migrerats. Manuell kontroll krävs. Data och kodbackup finns i ${transaction.backup}. Se docs/operations/SERVER_MANAGER.md.`);
    }
    await this.restore(transaction);
  }
}
