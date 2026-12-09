const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

test('ski scenery scrolls upward and covers the canvas throughout a tile cycle', () => {
  let frame;
  let translations = [];
  let gates = [];
  const drawing = {
    fillRect() {}, save() {}, restore() {}, scale() {},
    translate(x, y) { translations.push(y); },
    drawImage(image, x, y) { if (image.src.includes('start')) gates.push(y); },
  };
  const sandbox = {
    Image: class { complete = true; naturalWidth = 1254; naturalHeight = 1254; },
    requestAnimationFrame(callback) { frame = callback; return 1; },
    cancelAnimationFrame() {},
    Math: Object.assign(Object.create(Math), { random: () => 0 }),
  };
  runInNewContext(readFileSync('dist/ski.js', 'utf8'), sandbox);
  const canvas = { width: 360, height: 640, getContext: () => drawing,
    addEventListener(type, callback) { this[type] = callback; }, focus() {} };
  sandbox.createSkiGame(canvas, {}).start(() => {});
  const initialTile = translations[0];
  const initialGate = gates[0];
  frame(0);
  translations = []; gates = [];
  frame(50);
  assert.ok(translations[0] < initialTile, 'background must move upward');
  assert.ok(gates[0] < initialGate, 'start must move with background');
  for (let tick = 2; tick < 160; tick++) {
    if (tick % 10 === 0) canvas.click();
    translations = [];
    frame(tick * 50);
    // Undo vertical reflection to recover each tile's actual top edge.
    const tops = translations.map((y, i) => y - (i % 2 === 0 ? 347 : 0));
    assert.ok(Math.min(...tops) <= 0);
    assert.ok(Math.max(...tops) + 347 >= 640, 'no uncovered bottom edge');
  }
});

test('ski draws the slope and start, mirrors tiles, and skips unloaded images', () => {
  for (const loaded of [true, false]) {
    const images = [];
    const scales = [];
    const drawing = {
      fillRect() {}, save() {}, restore() {}, translate() {},
      scale(x, y) { scales.push(y); },
      drawImage(image) { images.push(image.src); },
    };
    const sandbox = {
      Image: class {
        complete = loaded;
        naturalWidth = loaded ? 1254 : 0;
        naturalHeight = loaded ? 1254 : 0;
      },
      requestAnimationFrame() { return 1; },
      cancelAnimationFrame() {},
    };
    runInNewContext(readFileSync('dist/ski.js', 'utf8'), sandbox);
    const canvas = { width: 360, height: 640, getContext: () => drawing,
      addEventListener() {}, focus() {} };
    sandbox.createSkiGame(canvas, {}).start(() => {});
    assert.equal(drawing.imageSmoothingEnabled, false);
    if (loaded) {
      assert.ok(images.includes('assets/ski/environment/slope.png'));
      assert.ok(images.includes('assets/ski/environment/start.png'));
      assert.ok(!images.includes('assets/ski/environment/finish.png'));
      assert.ok(scales.includes(-1) && scales.includes(1));
    } else {
      assert.equal(images.length, 0);
    }
  }
});
