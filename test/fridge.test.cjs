const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync, existsSync } = require("node:fs");
const { runInNewContext } = require("node:vm");

function setup() {
  const draws = [];
  const labels = [];
  const filters = [];
  const ctx = { fillRect() {}, fillText(text) { labels.push(text); }, drawImage(img, ...args) { draws.push([img.src, ...args]); filters.push(this.filter); } };
  const handlers = {};
  const canvas = {
    hidden: true, style: {}, getContext: () => ctx,
    getBoundingClientRect: () => ({ left: 10, top: 20, width: 180, height: 320 }),
    addEventListener: (name, cb) => handlers[name] = cb,
    setPointerCapture() {}, hasPointerCapture: () => false,
  };
  const status = { textContent: "" };
  const sandbox = { Image: class { complete = true; naturalWidth = 96; } };
  runInNewContext(readFileSync("dist/fridge.js", "utf8"), sandbox);
  const game = sandbox.createFridgeGame(canvas, status);
  let wins = 0;
  game.start(() => wins++);
  function send(type, x, y, id = 1) {
    handlers[type]({ clientX: 10 + x / 2, clientY: 20 + y / 2, pointerId: id, button: 0, preventDefault() {} });
  }
  const tap = (x, y) => { send("pointerdown", x, y); send("pointerup", x, y); };
  const pos = i => [96 + i % 2 * 168, 178 + Math.floor(i / 2) * 134];
  const open = i => tap(...pos(i));
  const close = () => tap(180, 560);
  const drag = i => { send("pointerdown", ...pos(i)); send("pointermove", 180, 610); send("pointerup", 180, 610); };
  return { game, draws, labels, filters, ctx, status, send, tap, pos, open, close, drag, wins: () => wins };
}

test("fridge loads compact assets and opens inspection at 3x scale", () => {
  const t = setup();
  assert.equal(t.ctx.imageSmoothingEnabled, false);
  for (const [path] of t.draws) assert.ok(existsSync(path), path);
  assert.ok(t.draws.some(d => d[0].endsWith("fridge-interior.png")));
  assert.ok(t.draws.some(d => d[0].endsWith("trash-bin.png")));
  assert.equal(t.draws.filter(d => d[0].endsWith("hidden-foil.png")).length, 3);
  t.labels.length = 0;
  t.open(0);
  assert.ok(t.draws.some(d => d[0].endsWith("pate-open.png") && d[3] === 288 && d[4] === 288));
  assert.equal(t.status.textContent, "");
  assert.deepEqual(t.labels, []);
  assert.ok(t.filters.includes("blur(6px)"));
  assert.equal(t.filters.at(-1), "none");
  t.tap(220, 271); // Closes inspection without opening the underlying product.
  assert.match(t.status.textContent, /Нажми/);
  t.open(5);
  assert.ok(t.draws.at(-1)[0].endsWith("rice-open.png"));
  assert.equal(t.draws.at(-1)[3], 288);
});

test("only revealed spoiled foods can be discarded and all three complete the game", () => {
  const t = setup();
  t.drag(0); // Hidden food cannot be discarded.
  assert.equal(t.wins(), 0);
  t.open(2); t.close(); t.drag(2);
  assert.match(t.status.textContent, /годен/);
  t.open(2); // Good food remains on its shelf.
  assert.ok(t.draws.at(-1)[0].endsWith("ham-open.png"));
  assert.equal(t.draws.at(-1)[3], 288);
  t.close();
  for (const i of [0, 1, 4]) {
    t.open(i); t.close(); t.drag(i);
    assert.equal(t.wins(), 0);
  }
  t.drag(4);
  assert.equal(t.wins(), 0);
  t.open(3); t.close();
  assert.equal(t.wins(), 0);
  t.open(5);
  assert.equal(t.wins(), 0); // Let the player inspect the final food.
  t.close();
  assert.equal(t.wins(), 1);
  t.game.start(() => {});
  t.open(0);
  assert.ok(t.draws.at(-1)[0].endsWith("pate-open.png"));
  assert.equal(t.draws.at(-1)[3], 288);
});

test("pause and pointer cancellation prevent accidental disposal", () => {
  const t = setup();
  t.open(0); t.close();
  t.send("pointerdown", ...t.pos(0));
  t.send("pointermove", 180, 610);
  t.send("pointercancel", 180, 610);
  t.send("pointerup", 180, 610);
  t.open(0);
  assert.ok(t.draws.at(-1)[0].endsWith("pate-open.png"));
  assert.equal(t.draws.at(-1)[3], 288);
  t.close();
  t.game.setPaused(true);
  t.open(0);
  assert.match(t.status.textContent, /Нажми/);
  t.game.setPaused(false);
  t.open(0);
  assert.ok(t.draws.at(-1)[0].endsWith("pate-open.png"));
  assert.equal(t.draws.at(-1)[3], 288);
});
