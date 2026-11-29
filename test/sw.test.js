import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// sw.js shares CacheStorage with the owner's other PWAs on the letulip.github.io origin.
// Caches of those neighbours that sit there next to ours:
const NEIGHBOURS = ['ait-v0.1.0', 'physiognomy-v1.1.0', 'lexicon-legion-v0.4.0'];
const APP = 'https://letulip.github.io/tense-titans/';

// Loads sw.js into a sandbox with a fake origin-wide CacheStorage (cache name -> url -> response)
// and an always-online fetch. Returns the sandbox handles plus CACHE and ART_CACHE from sw.js.
function loadSw() {
  const stored = new Map();
  const listeners = {};
  const open = (name) => {
    if (!stored.has(name)) stored.set(name, new Map());
    const entries = stored.get(name);
    return { put: async (req, res) => { entries.set(req.url, res); } };
  };
  const context = vm.createContext({
    URL,
    location: { origin: new URL(APP).origin },
    self: {
      addEventListener: (type, fn) => { listeners[type] = fn; },
      clients: { claim: async () => {} },
    },
    caches: {
      keys: async () => [...stored.keys()],
      delete: async (name) => stored.delete(name),
      open: async (name) => open(name),
      match: async (req) => [...stored.values()].find((entries) => entries.has(req.url))?.get(req.url),
    },
    fetch: async () => ({ status: 200, clone() { return this; } }),
  });
  vm.runInContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), context);
  const get = (name) => vm.runInContext(name, context);
  return { stored, listeners, CACHE: get('CACHE'), ART_CACHE: get('ART_CACHE') };
}

// Puts empty caches with the given names into the sandbox, fires 'activate', returns what is left.
async function activate(sw, names) {
  for (const name of names) sw.stored.set(name, new Map());
  let activated;
  sw.listeners.activate({ waitUntil: (promise) => { activated = promise; } });
  await activated;
  return [...sw.stored.keys()].sort();
}

// Fires 'fetch' for an app path and waits for the response and the background cache write.
async function request(sw, path) {
  let response;
  sw.listeners.fetch({ request: { method: 'GET', url: APP + path }, respondWith: (promise) => { response = promise; } });
  await response;
  await new Promise((resolve) => setImmediate(resolve));
}

test('sw activate: deletes our own old caches, leaves the neighbours on the origin alone', async () => {
  const sw = loadSw();
  const left = await activate(sw, [sw.CACHE, 'tensetitans-v1.2.0', 'tensetitans-v1.8.25', ...NEIGHBOURS]);
  assert.deepEqual(left, [sw.CACHE, ...NEIGHBOURS].sort());
});

test('sw: cache names carry the app prefix that activate cleans by', () => {
  const sw = loadSw();
  assert.match(sw.CACHE, /^tensetitans-v\d+\.\d+\.\d+$/);
  assert.match(sw.ART_CACHE, /^tensetitans-art-v\d+$/);
});

test('sw activate: the mascot art cache outlives a release, an outdated art cache goes', async () => {
  const sw = loadSw();
  const left = await activate(sw, [sw.CACHE, 'tensetitans-v1.8.27', sw.ART_CACHE, 'tensetitans-art-v0']);
  assert.deepEqual(left, [sw.ART_CACHE, sw.CACHE].sort());
});

test('sw fetch: mascot art is cached in the art cache, app files in the release cache', async () => {
  const sw = loadSw();
  await request(sw, 'images/mascots/dragon/dragon1-fs8.webp');
  await request(sw, 'dist/app.min.js');
  assert.deepEqual([...sw.stored.get(sw.ART_CACHE).keys()], [APP + 'images/mascots/dragon/dragon1-fs8.webp']);
  assert.deepEqual([...sw.stored.get(sw.CACHE).keys()], [APP + 'dist/app.min.js']);
});
