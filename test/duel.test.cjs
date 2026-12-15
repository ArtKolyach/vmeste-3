const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

function setup() {
  const handlers = {}, frames = new Map();
  let id = 0, finished = 0;
  const ctx = new Proxy({}, { get: (target, key) => target[key] ?? (() => {}), set: (target, key, value) => (target[key] = value, true) });
  const canvas = { hidden: true, getContext: () => ctx, addEventListener: (name, fn) => handlers[name] = fn,
    getBoundingClientRect: () => ({ left: 20, top: 20, width: 360, height: 1280 }) };
  const status = {};
  const scope = { Image: class {}, requestAnimationFrame: fn => (frames.set(++id, fn), id), cancelAnimationFrame: id => frames.delete(id) };
  runInNewContext(readFileSync('dist/duel.js', 'utf8'), scope);
  const game = scope.createDuelGame(canvas, status);
  game.start(() => finished++);
  return { game, canvas, status, handlers, frames, finished: () => finished,
    tap: (y, button = 0) => handlers.pointerdown({ clientX: 180, clientY: y, button }) };
}

test('independent counters, first to 100 wins once, restart resets', () => {
  const s = setup();
  for (let n = 0; n < 99; n++) { s.tap(30); s.tap(700); }
  assert.equal(s.finished(), 0);
  assert.match(s.status.textContent, /99.*99/);
  s.tap(700);
  assert.equal(s.finished(), 1);
  assert.match(s.status.textContent, /Девочка побеждает! 99 : 100/);
  s.tap(30); s.tap(700);
  assert.equal(s.finished(), 1);
  s.game.start(() => {}); s.tap(30);
  assert.match(s.status.textContent, /Мальчик: 1 · Девочка: 0/);
});

test('pause, hidden canvas, stop, secondary mouse and keyboard repeat cannot score', () => {
  const s = setup();
  const initial = s.status.textContent;
  s.game.setPaused(true); s.tap(30);
  assert.equal(s.status.textContent, initial);
  s.game.setPaused(false);
  s.tap(30, 2);
  s.handlers.keydown({ code: 'KeyA', repeat: true, preventDefault() {} });
  assert.equal(s.status.textContent, initial);
  s.handlers.keydown({ code: 'KeyA', repeat: false, preventDefault() {} });
  assert.match(s.status.textContent, /Мальчик: 1/);
  assert.equal(s.frames.size, 1);
  s.game.setPaused(true); assert.equal(s.frames.size, 0);
  s.game.setPaused(false); assert.equal(s.frames.size, 1);
  s.canvas.hidden = true; s.tap(700);
  s.canvas.hidden = false; s.game.stop(); s.tap(700);
  assert.match(s.status.textContent, /Девочка: 0/);
  assert.equal(s.frames.size, 0);
});
