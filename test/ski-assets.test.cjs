const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

test('endless ski counts only downhill distance and continues past the normal finish until a crash', () => {
  let frame, result, distance;
  const drawing = {
    fillRect() {}, save() {}, restore() {}, translate() {}, scale() {},
    measureText: () => ({ width: 60 }),
    fillText(label) { distance = label; },
    drawImage(image) { assert.doesNotMatch(image.src, /finish\.png|buried-in-snow/); },
  };
  const sandbox = {
    Image: class { complete = true; naturalWidth = 100; naturalHeight = 120; },
    requestAnimationFrame(callback) { frame = callback; return 1; },
    cancelAnimationFrame() { frame = undefined; },
    Math: Object.assign(Object.create(Math), { random: () => 0 }),
  };
  runInNewContext(readFileSync('dist/ski.js', 'utf8'), sandbox);
  const canvas = { width: 360, height: 640, getContext: () => drawing,
    addEventListener(type, callback) { this[type] = callback; }, focus() {} };
  const game = sandbox.createSkiGame(canvas, {});
  const start = () => game.start(won => { result = won; }, true);
  start();
  for (let i = 0; i <= 40; i++) frame(i * 50);
  assert.equal(distance, '0 м');
  for (let i = 41; i <= 700; i++) {
    if (i % 10 === 0) canvas.click();
    frame(i * 50);
  }
  assert.equal(result, undefined);
  assert.ok(parseInt(distance) > 300);
  const beforePause = distance;
  game.setPaused(true);
  game.setPaused(false);
  frame(60000);
  assert.equal(distance, beforePause);
  for (let i = 1; i < 80 && result === undefined; i++) frame(60000 + i * 50);
  assert.equal(result, false);
  start();
  assert.equal(distance, '0 м');
});

test('ski resizes its world to the viewport while keeping sprite proportions and progress', () => {
  let resize, frame, girl, origin = 0;
  const drawing = {
    fillRect() {}, save() {}, restore() {}, scale() {},
    translate(x) { origin = x; },
    drawImage(image, x, y, width, height) {
      if (image.src.includes('girl/ski')) girl = { x: origin, width, height };
    },
  };
  const sandbox = {
    Image: class { complete = true; naturalWidth = 100; naturalHeight = 120; },
    ResizeObserver: class { constructor(callback) { resize = callback; } observe() {} },
    requestAnimationFrame(callback) { frame = callback; return 1; },
    cancelAnimationFrame() {},
  };
  runInNewContext(readFileSync('dist/ski.js', 'utf8'), sandbox);
  const canvas = { width: 360, height: 640, clientWidth: 390, clientHeight: 844,
    getContext: () => drawing, addEventListener() {}, focus() {} };
  const status = {};
  sandbox.createSkiGame(canvas, status).start(() => {});
  assert.equal(canvas.width, Math.round(640 * 390 / 844));
  assert.equal(girl.width, 48);
  assert.equal(girl.height, 57.6);
  frame(0);
  for (let i = 1; i <= 44; i++) frame(i * 50);
  const progress = status.textContent;
  const relativeX = girl.x / canvas.width;
  canvas.clientWidth = 600;
  canvas.clientHeight = 800;
  resize();
  assert.equal(canvas.width, 480);
  assert.ok(Math.abs(girl.x / canvas.width - relativeX) < 1e-10);
  assert.equal(girl.width, 48);
  assert.equal(girl.height, 57.6);
  assert.equal(status.textContent, progress);
});

test('buried boy enters before crossing finish and racers use sprites', () => {
  let frame, playerX = 180, originX = 0, won, buried;
  let racerSeen = false;
  let order = [], racerNearExit = false;
  const drawing = {
    fillRect() {}, save() {}, restore() {}, scale() {},
    translate(x) { originX = x; },
    drawImage(image, x, y, width, height) {
      if (image.src.includes('girl/ski')) playerX = originX;
      if (image.src.includes('buried')) buried = { y, width, height };
      order.push(image.src.endsWith('finish.png')
        ? image.src + (y === 0 ? '#upper' : '#lower') : image.src);
      if (image.src.includes('red-racer')) {
        racerSeen = true;
        if (y > 630 && y < 640) racerNearExit = true;
      }
    },
  };
  const sandbox = {
    Image: class { complete = true; naturalWidth = 100; naturalHeight = 120; },
    requestAnimationFrame(callback) { frame = callback; return 1; }, cancelAnimationFrame() {},
    Math: Object.assign(Object.create(Math), { random: () => 0 }),
  };
  runInNewContext(readFileSync('dist/ski.js', 'utf8'), sandbox);
  const canvas = { width: 360, height: 640, getContext: () => drawing,
    addEventListener(type, callback) { this[type] = callback; }, focus() {} };
  sandbox.createSkiGame(canvas, {}).start(value => { won = value; });
  let right = true, beforeFinish = false;
  for (let tick = 0; tick < 650 && won === undefined; tick++) {
    order = [];
    frame(tick * 50);
    for (const gate of ['start.png', 'finish.png#upper']) {
      const gateIndex = order.findIndex(src => src.endsWith(gate));
      if (gateIndex >= 0) {
        assert.ok(order.slice(gateIndex + 1).every(src => !src.includes('characters/')),
          'gates must cover character sprites');
      }
    }
    const lower = order.findIndex(src => src.endsWith('finish.png#lower'));
    if (lower >= 0) {
      const upper = order.findIndex(src => src.endsWith('finish.png#upper'));
      const character = order.findIndex(src => src.includes('girl/ski'));
      assert.ok(lower < character && character < upper, 'finish layers surround characters');
    }
    if (buried && won === undefined) beforeFinish = true;
    if (right ? playerX > 220 : playerX < 140) { canvas.click(); right = !right; }
  }
  assert.equal(won, true);
  assert.ok(beforeFinish, 'buried boy must be visible before crossing');
  assert.ok(racerSeen, 'opponents must use the red racer sprite');
  assert.ok(racerNearExit, 'racer stays visible until its top leaves the screen');
  assert.ok(Math.abs(buried.width / buried.height - 100 / 120) < 1e-10);
});

test('girl preserves image proportions and mirrors with movement direction', () => {
  let frame, girl, originX = 0, flip = 1;
  const drawing = {
    fillRect() {}, save() {}, restore() {},
    translate(x) { originX = x; },
    scale(x) { flip = x; },
    drawImage(image, x, y, width, height) {
      if (image.src.includes('girl/ski')) girl = { width, height, flip, x: originX };
    },
  };
  const sandbox = {
    Image: class { complete = true; naturalWidth = 1132; naturalHeight = 1390; },
    requestAnimationFrame(callback) { frame = callback; return 1; },
    cancelAnimationFrame() {},
  };
  runInNewContext(readFileSync('dist/ski.js', 'utf8'), sandbox);
  const canvas = { width: 360, height: 640, getContext: () => drawing,
    addEventListener(type, callback) { this[type] = callback; }, focus() {} };
  const game = sandbox.createSkiGame(canvas, {});
  game.start(() => {});
  assert.ok(girl, 'girl sprite replaces the rectangle');
  assert.ok(Math.abs(girl.width / girl.height - 1132 / 1390) < 1e-10);
  frame(0);
  for (let tick = 1; tick <= 42; tick++) frame(tick * 50);
  assert.equal(girl.flip, 1);
  const rightX = girl.x;
  canvas.click();
  frame(2150);
  assert.equal(girl.flip, -1);
  assert.ok(girl.x < rightX);
  game.start(() => {});
  assert.equal(girl.flip, 1, 'retry restores initial facing');
});

test('ski scenery scrolls upward and covers the canvas throughout a tile cycle', () => {
  let frame;
  let translations = [];
  let gates = [];
  let boys = [];
  const drawing = {
    fillRect() {}, save() {}, restore() {}, scale() {},
    translate(x, y) { translations.push(y); },
    drawImage(image, x, y) {
      if (image.src.includes('start')) gates.push(y);
      if (image.src.includes('uncontrolled')) boys.push({ x, y });
    },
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
  assert.equal(boys.length, 1, 'boy stands beside girl at start');
  const standingBoy = boys[0];
  const standingTile = translations[0];
  const standingGate = gates[0];
  frame(0);
  for (let tick = 1; tick <= 39; tick++) {
    translations = []; gates = [];
    frame(tick * 50);
    if (tick === 1) {
      assert.equal(boys.at(-1).x, standingBoy.x, 'boy travels straight');
      assert.ok(boys.at(-1).y > standingBoy.y, 'boy leaves downward');
    }
    assert.equal(translations[0], standingTile, 'slope waits for the girl');
    assert.equal(gates[0], standingGate, 'start remains stationary during departure');
  }
  frame(2000);
  const initialTile = translations[0];
  const initialGate = gates[0];
  translations = []; gates = [];
  frame(2050);
  assert.ok(translations[0] < initialTile, 'background must move upward');
  assert.ok(gates[0] < initialGate, 'start must move with background');
  for (let tick = 2; tick < 160; tick++) {
    if (tick % 10 === 0) canvas.click();
    translations = [];
    boys = [];
    frame(2000 + tick * 50);
    assert.equal(boys.length, 0, 'boy stays off the course after departure');
    // Undo vertical reflection to recover each tile's actual top edge.
    const tops = translations.slice(0, -1).map((y, i) => y - (i % 2 === 0 ? 347 : 0));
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
