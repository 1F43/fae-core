/** Publishes a verified package and creates the matching GitHub release. */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const root = realpathSync(join(import.meta.dirname, '..'));
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const { name, version } = manifest;
const repository = new URL(manifest.repository.url.replace(/^git\+/, ''));
const slug = repository.pathname.slice(1).replace(/\.git$/, '');
const registry = 'https://registry.npmjs.org';
const packagePath = name.replace('/', '%2f') + '/' + version;
const tag = 'v' + version;

if (repository.origin !== 'https://github.com' || !/^[\w.-]+\/[\w.-]+$/.test(slug))
  throw Error('Expected a GitHub package repository.');
if (!/^@[\w.-]+\/[\w.-]+$/.test(name) || !/^\d+\.\d+\.\d+$/.test(version))
  throw Error('Expected a scoped package and a stable release version.');

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const npm = (args, capture = false) => execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, {
  cwd: root, shell: process.platform === 'win32', encoding: 'utf8',
  stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
});

function credential() {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (token) return token;
  try {
    const result = execFileSync('git', ['credential', 'fill'], {
      cwd: root, encoding: 'utf8', timeout: 15000, stdio: ['pipe', 'pipe', 'ignore'],
      input: 'protocol=https\nhost=github.com\npath=' + slug + '.git\n\n',
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
    });
    const password = /^password=(.+)$/m.exec(result)?.[1].trim();
    if (password) return password;
  } catch {}
  throw Error('GitHub release access requires a Git credential or GH_TOKEN.');
}

const github = async (suffix, token, body) => {
  const response = await fetch('https://api.github.com/repos/' + slug + suffix, {
    method: body ? 'POST' : 'GET',
    headers: { accept: 'application/vnd.github+json', authorization: 'Bearer ' + token,
      'content-type': 'application/json', 'user-agent': 'component-release' },
    body: body && JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 404 && suffix === '/releases/tags/' + tag && !body) return null;
  if (!response.ok) throw Error('GitHub release request failed with HTTP ' + response.status + '.');
  return response.json();
};

async function publishedVersion() {
  const response = await fetch(registry + '/' + packagePath, {
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw Error('npm registry returned HTTP ' + response.status + '.');
  return response.json();
}

async function verifyArchive(integrity) {
  const deadline = Date.now() + 5 * 60_000;
  do {
    const published = await publishedVersion();
    if (published && published.dist?.integrity !== integrity)
      throw Error('The published version differs from this release archive.');
    if (published) {
      const tarball = new URL(published.dist.tarball);
      if (tarball.origin !== registry) throw Error('Unexpected package archive host.');
      const download = await fetch(tarball, {
        cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000),
      });
      if (download.ok) {
        const digest = createHash('sha512').update(Buffer.from(await download.arrayBuffer())).digest('base64');
        if ('sha512-' + digest !== integrity) throw Error('The public archive failed its integrity check.');
        return;
      }
      await download.body?.cancel();
      if (download.status !== 404 && download.status !== 429 && download.status < 500)
        throw Error('npm archive download failed with HTTP ' + download.status + '.');
    }
    await delay(5000);
  } while (Date.now() < deadline);
  throw Error('The public npm archive is still unavailable. Run the release command again after it becomes available.');
}

function tagTarget() {
  const refs = git('ls-remote', '--tags', repository.href, 'refs/tags/' + tag, 'refs/tags/' + tag + '^{}')
    .split(/\r?\n/).filter(Boolean).map(line => line.split(/\s+/));
  return (refs.find(([, ref]) => ref.endsWith('^{}')) ?? refs[0])?.[0];
}

const token = credential();
const repo = await github('', token);
if (repo.permissions?.push === false) throw Error('The GitHub credential has no write access to this repository.');
const commit = git('rev-parse', 'HEAD');
const upstream = git('ls-remote', '--exit-code', repository.href, 'refs/heads/' + repo.default_branch).split(/\s+/)[0];
if (commit !== upstream) throw Error('Push the release commit to the default branch before releasing.');
const taggedCommit = tagTarget();
if (taggedCommit && taggedCommit !== commit) throw Error(tag + ' points to a different commit.');

const existingRelease = await github('/releases/tags/' + tag, token);
const existingVersion = await publishedVersion();
if (existingRelease && (!taggedCommit || existingRelease.draft || existingRelease.prerelease))
  throw Error('The existing GitHub release requires manual review.');
if (existingRelease && existingVersion) {
  await verifyArchive(existingVersion.dist?.integrity);
  console.log(existingRelease.html_url);
} else {
  if (git('status', '--porcelain', '--untracked-files=all', '--', 'src', 'styles', 'scripts', 'test',
    'package.json', 'package-lock.json', 'tsconfig.json', 'README.md', 'LICENSE'))
    throw Error('Commit release inputs before building the archive.');

  const scratch = join(root, '.tmp');
  mkdirSync(scratch, { recursive: true });
  if (realpathSync(scratch) !== scratch) throw Error('Unexpected release staging directory.');
  const staging = mkdtempSync(join(scratch, 'release-'));
  try {
    npm(['test']);
    npm(['run', 'check:package']);
    const packed = JSON.parse(npm(['pack', '--ignore-scripts', '--silent', '--json',
      '--pack-destination', relative(root, staging)], true));
    const archive = Array.isArray(packed) ? packed[0] : packed[name];
    if (archive?.name !== name || archive.version !== version || basename(archive.filename) !== archive.filename)
      throw Error('Unexpected release archive.');
    if (!existingVersion) {
      npm(['publish', relative(root, join(staging, archive.filename)), '--registry=' + registry,
        '--access=public', '--tag=latest', '--ignore-scripts']);
    }
    await verifyArchive(archive.integrity);
    const release = existingRelease ?? await github('/releases', token, {
      tag_name: tag, target_commitish: commit, name: tag, draft: false, prerelease: false,
      body: 'Available on npm as [' + name + '](https://www.npmjs.com/package/' + name + '/v/' + version + ').',
    });
    if (tagTarget() !== commit) throw Error('The GitHub release tag did not match the release commit.');
    console.log(release.html_url);
  } finally {
    if (dirname(realpathSync(staging)) !== scratch) throw Error('Unexpected release staging directory.');
    rmSync(staging, { recursive: true, force: true });
  }
}
