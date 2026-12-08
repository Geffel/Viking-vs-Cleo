import { createWriteStream } from 'node:fs';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { hash } from './files.mjs';
import { RELEASE_ASSET, CHECKSUM_ASSET, version } from './release-package.mjs';

export const DEFAULT_REPOSITORY = 'https://github.com/Geffel/Viking-vs-Cleo';
const MAX_DOWNLOAD = 2 * 1024 ** 3;

export class GitHubReleases {
  constructor(repository = DEFAULT_REPOSITORY, { request = fetch, token = process.env.VVC_GITHUB_TOKEN } = {}) {
    const match = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)?(?:\.git)?\/?$/.exec(repository);
    if (!match?.[2]) throw new Error('repository måste vara en HTTPS-adress till ett GitHub-repository utan inbäddade lösenord.');
    this.api = `https://api.github.com/repos/${match[1]}/${match[2]}`;
    this.request = request;
    this.token = token;
  }

  async response(url, accept = 'application/vnd.github+json') {
    const signal = AbortSignal.timeout(accept === 'application/octet-stream' ? 600000 : 30000);
    for (let redirects = 0; redirects < 6; redirects++) {
      const target = new URL(url);
      if (target.protocol !== 'https:' || target.username || target.password
        || !['api.github.com', 'github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(target.hostname)) {
        throw new Error('GitHub returnerade en otillåten hämtningsadress.');
      }
      const headers = { Accept: accept, 'User-Agent': 'Viking-vs-Cleo-Server-Manager', 'X-GitHub-Api-Version': '2026-03-10' };
      // Private asset downloads redirect to signed storage URLs. Never forward
      // the repository token to storage hosts (or log signed URLs/tokens).
      if (target.origin === 'https://api.github.com' && this.token) headers.Authorization = `Bearer ${this.token}`;
      const response = await this.request(url, { headers, redirect: 'manual', signal });
      if (![301, 302, 303, 307, 308].includes(response.status)) return response;
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location) throw new Error('GitHub-redirect saknar adress.');
      url = new URL(location, url).href;
    }
    throw new Error('För många omdirigeringar från GitHub.');
  }

  async requireOk(response) {
    if (response.ok) return response;
    await response.body?.cancel();
    if ([403, 429].includes(response.status)) throw new Error('GitHub nekade åtkomst eller API-gränsen nåddes. Kontrollera token och försök senare.');
    throw new Error(`GitHub svarade HTTP ${response.status}. Kontrollera repository och VVC_GITHUB_TOKEN för privat åtkomst.`);
  }

  async latest() {
    const response = await this.response(`${this.api}/releases/latest`);
    if (response.status === 404) {
      await response.body?.cancel();
      // GitHub also returns 404 for inaccessible private repositories. Do not
      // misreport an authentication failure as an up-to-date installation.
      const repository = await this.requireOk(await this.response(this.api));
      await repository.body?.cancel();
      return null;
    }
    const release = await (await this.requireOk(response)).json();
    if (release.draft || release.prerelease) return null;
    if (!Number.isSafeInteger(release.id) || release.id <= 0 || !release.published_at) throw new Error('Ogiltigt release-svar från GitHub.');
    version(release.tag_name);
    return release;
  }

  asset(release, name) {
    const matches = release.assets?.filter((item) => item.name === name) || [];
    if (matches.length !== 1 || matches[0].state !== 'uploaded' || !Number.isSafeInteger(matches[0].id) || matches[0].id <= 0) {
      throw new Error(`Release ${release.tag_name} saknar färdig bilaga ${name}. Bygg paketet med release:build.`);
    }
    return matches[0];
  }

  async assertForward(current, next) {
    if (current === next) return;
    if (![current, next].every((sha) => /^[a-f0-9]{40,64}$/.test(sha))) throw new Error('Ogiltig commit vid övergång till releases.');
    const compared = await (await this.requireOk(await this.response(`${this.api}/compare/${current}...${next}`))).json();
    if (compared.status !== 'ahead' || compared.merge_base_commit?.sha !== current) {
      throw new Error('Releasen är inte en fortsättning på installerad Git-commit. Använd en separat releaseinstallation för versionsbytet.');
    }
  }

  async download(release, destination) {
    const asset = this.asset(release, RELEASE_ASSET);
    const checksum = this.asset(release, CHECKSUM_ASSET);
    if (!Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > MAX_DOWNLOAD
      || !Number.isSafeInteger(checksum.size) || checksum.size <= 0 || checksum.size > 1024) throw new Error('Ogiltig storlek på releasebilagan.');
    const checksumResponse = await this.requireOk(await this.response(`${this.api}/releases/assets/${checksum.id}`, 'application/octet-stream'));
    let checksumText = '';
    for await (const chunk of checksumResponse.body) {
      checksumText += Buffer.from(chunk).toString('utf8');
      if (checksumText.length > 1024) throw new Error('Checksummefilen är för stor.');
    }
    const match = /^([a-f0-9]{64})  vvc-server-windows\.zip\r?\n?$/.exec(checksumText);
    if (!match) throw new Error('Ogiltig checksummefil för releasepaketet.');
    if (asset.digest && asset.digest !== `sha256:${match[1]}`) throw new Error('GitHubs checksumma skiljer sig från releasebilagan.');
    const response = await this.requireOk(await this.response(`${this.api}/releases/assets/${asset.id}`, 'application/octet-stream'));
    let size = 0;
    const limit = new Transform({ transform(chunk, encoding, callback) {
      size += chunk.length;
      callback(size > asset.size ? new Error('Releasepaketet överstiger angiven storlek.') : null, chunk);
    } });
    await pipeline(Readable.fromWeb(response.body), limit, createWriteStream(destination, { flags: 'wx' }));
    if (size !== asset.size || await hash(destination) !== match[1]) throw new Error('Releasepaketets storlek eller SHA-256 stämmer inte.');
  }
}
