// Builds the web app for the tests the way the live site is built (.github/workflows/preview.yml), twice: on its own, which
// is the sample yard, and talking to the stand-in server. A build is used again until something that goes into it changes.
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { APP, OUT, SERVER } = require('./places');

const FORM = { EXPO_PUBLIC_CONTACT_FORM: 'testform' };
const SETTINGS = {
  sample: FORM,
  live: {
    ...FORM,
    EXPO_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${SERVER}`,
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-key',
  },
};
const MADE_FROM = ['src', 'public', 'assets', 'app.json', 'package.json', 'package-lock.json', 'tsconfig.json'];

/** Different whenever anything that goes into a build is. */
function fingerprint(settings) {
  const hash = crypto.createHash('sha256').update(JSON.stringify(settings));
  const add = (file) => {
    if (fs.statSync(file).isDirectory()) for (const inside of fs.readdirSync(file).sort()) add(path.join(file, inside));
    else hash.update(path.relative(APP, file)).update(fs.readFileSync(file));
  };
  for (const file of MADE_FROM) add(path.join(APP, file));
  return hash.digest('hex');
}

/** Makes one build, unless there's one from the same things already. Says where it is, and whether it was made now. */
async function build(name) {
  const dir = path.join(OUT, name);
  const settings = SETTINGS[name];
  const note = path.join(OUT, `${name}.made-from`);
  const now = fingerprint(settings);
  if (fs.existsSync(dir) && fs.existsSync(note) && fs.readFileSync(note, 'utf8') === now) return { dir, made: false };

  fs.rmSync(note, { force: true });
  fs.mkdirSync(OUT, { recursive: true });
  // Only the settings above: not this computer's own, nor .env.local's. The tests must never reach the real server.
  const ours = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('EXPO_PUBLIC_')));
  const env = { ...ours, ...settings, EXPO_NO_DOTENV: '1', EXPO_NO_TELEMETRY: '1', CI: '1' };
  const expo = path.join(APP, 'node_modules/expo/bin/cli');
  const said = [];
  const code = await new Promise((done) => {
    const at = spawn(process.execPath, [expo, 'export', '--platform', 'web', '--output-dir', dir], { cwd: APP, env });
    for (const out of [at.stdout, at.stderr]) out.on('data', (text) => said.push(text));
    at.on('close', done);
  });
  if (code !== 0) throw new Error(`The app didn’t build:\n${Buffer.concat(said).toString().slice(-3000)}`);

  const scripts = path.join(dir, '_expo/static/js/web');
  const inside = fs
    .readdirSync(scripts)
    .some((f) => fs.readFileSync(path.join(scripts, f), 'utf8').includes(`127.0.0.1:${SERVER}`));
  if (inside !== (name === 'live')) throw new Error(`The ${name} build has the wrong server in it.`);
  fs.writeFileSync(note, now);
  return { dir, made: true };
}

module.exports = build;
