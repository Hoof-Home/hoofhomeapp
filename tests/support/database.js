// A Postgres of the tests' own, with the app's real database rules in it (supabase/migrations). It lives in a temporary
// folder, can't be reached over any network, and is thrown away afterwards. Any other Postgres on this computer is left alone.
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { APP } = require('./places');

/** The folder with Postgres's programs in it, or undefined if this computer hasn't got it. Set PG_BIN if it's somewhere odd. */
function findPostgres() {
  const newest = (folder, name) => {
    if (!fs.existsSync(folder)) return [];
    const number = (f) => Number(f.match(/\d+/)?.[0] ?? 0);
    return fs
      .readdirSync(folder)
      .filter((f) => name.test(f))
      .sort((a, b) => number(b) - number(a))
      .map((f) => path.join(folder, f, 'bin'));
  };
  return [
    process.env.PG_BIN,
    ...(process.env.PATH ?? '').split(path.delimiter),
    ...newest('/usr/lib/postgresql', /^\d+$/), // Debian and Ubuntu
    ...newest('/opt/homebrew/opt', /^postgresql@\d+$/), // a Mac with Homebrew
    ...newest('/usr/local/opt', /^postgresql@\d+$/), // an older Mac with Homebrew
    ...newest('/Applications/Postgres.app/Contents/Versions', /^\d+$/),
  ].find((bin) => bin && ['initdb', 'pg_ctl', 'psql'].every((program) => fs.existsSync(path.join(bin, program))));
}

/** Starts it. `run` puts a file of SQL through it, and gives back whether it worked and what was said. */
function startDatabase(bin) {
  // Postgres is reached through a file in this folder, and those can't have a long address.
  const dir = fs.mkdtempSync(path.join(os.tmpdir().length < 60 ? os.tmpdir() : '/tmp', 'hoof-tests-'));
  const data = path.join(dir, 'data');
  // It won't run as root, which is who you are in most containers, so there it runs as the user it came with.
  let who = {};
  if (process.getuid?.() === 0) {
    const [uid, gid] = ['-u', '-g'].map((which) => Number(execFileSync('id', [which, 'postgres'])));
    who = { uid, gid };
    fs.chownSync(dir, uid, gid);
  }
  const program = (name, ...args) => execFileSync(path.join(bin, name), args, { ...who, cwd: dir, stdio: 'pipe' });
  const stop = () => {
    try {
      program('pg_ctl', 'stop', '-D', data, '-m', 'immediate');
    } catch {
      // It never started.
    }
    fs.rmSync(dir, { recursive: true, force: true });
  };
  const run = (file) => {
    const said = spawnSync(
      path.join(bin, 'psql'),
      ['-X', '-q', '-h', dir, '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-f', file],
      {
        encoding: 'utf8',
      },
    );
    return { worked: said.status === 0, said: said.stderr };
  };

  try {
    program('initdb', '-D', data, '-U', 'postgres', '--auth=trust', '--encoding=UTF8', '--no-locale', '--no-sync');
    // Nothing in it matters afterwards, so it needn't wait for the disk.
    const quick = ['fsync', 'synchronous_commit', 'full_page_writes'].map((setting) => `-c ${setting}=off`).join(' ');
    program('pg_ctl', 'start', '-w', '-D', data, '-l', path.join(dir, 'log'), '-o', `-k ${dir} -c listen_addresses= ${quick}`);
    const migrations = path.join(APP, 'supabase/migrations');
    const files = fs.readdirSync(migrations).filter((f) => f.endsWith('.sql'));
    const ours = (f) => path.join(__dirname, f);
    const all = [
      ours('supabase.sql'),
      ours('stripe.sql'),
      ours('loops.sql'),
      ...files.sort().map((f) => path.join(migrations, f)),
      ours('clock.sql'),
    ];
    for (const file of all) {
      const { worked, said } = run(file);
      if (!worked) throw new Error(`${path.relative(APP, file)} didn’t run:\n${said}`);
    }
  } catch (e) {
    stop();
    throw e;
  }
  return { config: { host: dir, user: 'postgres', database: 'postgres' }, run, stop };
}

module.exports = { findPostgres, startDatabase };
