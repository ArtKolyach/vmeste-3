const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

function launch(random = () => 0, nativeFullscreen = false) {
  const frames = new Map();
  let nextFrame = 0;
  let time = 0;
  let playerX = 180;
  let stairWidth = 0;
  let resizeStairs;
  const context = {
    fillRect(x, y, width) {
      if (this.fillStyle === "#2647a5") playerX = x + width / 2;
      if (this.fillStyle === "#8395aa") stairWidth = width;
    },
  };
  const elements = new Map(
    ["screen-title", "screen-description", "screen-skip", "ski-slope", "stairs", "ski-status", "stairs-hud", "stamina",
      "game-area", "game-menu", "game-title", "game-action", "enter-play-mode", "exit-play-mode", "dev-heading", "dev-actions",
      "screen-prev", "stage-select"]
      .map((id) => [id, {
        textContent: "",
        width: 360,
        height: 640,
        clientWidth: 360,
        clientHeight: 640,
        focus() {},
        setPointerCapture() {},
        classList: { toggle() {} },
        options: [],
        setAttribute(name, value) { this[name] = value; },
        append(option) { this.options.push(option); },
        getContext: () => context,
        addEventListener(type, callback) { this[type] = callback; },
      }]),
  );
  const document = {
    fullscreenElement: null,
    createElement: () => ({}),
    getElementById: (id) => elements.get(id),
    addEventListener(type, callback) { this[type] = callback; },
  };
  if (nativeFullscreen) {
    elements.get("game-area").requestFullscreen = async () => {
      document.fullscreenElement = elements.get("game-area");
      document.fullscreenchange();
    };
    document.exitFullscreen = async () => {
      document.fullscreenElement = null;
      document.fullscreenchange();
    };
  }
  const sandbox = {
    console,
    Math: Object.assign(Object.create(Math), { random }),
    document,
    ResizeObserver: class {
      constructor(callback) { resizeStairs = callback; }
      observe() {}
    },
    requestAnimationFrame(callback) {
      frames.set(++nextFrame, callback);
      return nextFrame;
    },
    cancelAnimationFrame(id) {
      frames.delete(id);
    },
  };
  for (const file of ["ski", "stairs", "index"]) {
    runInNewContext(readFileSync(`dist/${file}.js`, "utf8"), sandbox);
  }
  return {
    title: elements.get("screen-title"),
    button: elements.get("game-action"),
    skip: elements.get("screen-skip"),
    slope: elements.get("ski-slope"),
    stairs: elements.get("stairs"),
    stamina: elements.get("stamina"),
    status: elements.get("ski-status"),
    document,
    elements,
    resizeStairs(width, height) {
      const stairs = elements.get("stairs");
      stairs.clientWidth = width;
      stairs.clientHeight = height;
      resizeStairs();
      return stairWidth;
    },
    tick() {
      const callbacks = [...frames.values()];
      frames.clear();
      time += 16;
      callbacks.forEach((callback) => callback(time));
      return playerX;
    },
  };
}

test("development navigation lists every mini-game and can move back from an active game", () => {
  const game = launch();
  const previous = game.elements.get("screen-prev");
  const select = game.elements.get("stage-select");
  assert.equal(previous.disabled, true);
  assert.deepEqual(select.options.map((option) => option.textContent), [
    "Горнолыжный спуск", "Подъём по лестнице", "Мини-игра 3",
  ]);
  select.value = "2";
  select.change();
  assert.equal(game.title.textContent, "Подъём по лестнице");
  game.stairs.click();
  game.tick();
  previous.click();
  for (let i = 0; i < 15; i++) game.tick();
  assert.equal(game.title.textContent, "Горнолыжный спуск");
  assert.equal(game.status.textContent, "");
  assert.equal(select.value, "1");
  select.value = "3";
  select.change();
  assert.equal(game.title.textContent, "Мини-игра 3");
  previous.click();
  assert.equal(game.status.textContent, "0 / 572");
  assert.equal(select.value, "2");
});

test("fullscreen hides development controls and exit preserves the active stage", async () => {
  const game = launch(() => 0, true);
  const get = (id) => game.elements.get(id);
  game.button.click();
  game.skip.click();
  await get("enter-play-mode").click();
  assert.equal(get("dev-heading").hidden, true);
  assert.equal(get("dev-actions").hidden, true);
  assert.equal(get("game-menu").hidden, true);
  game.stairs.click();
  for (let i = 0; i < 10; i++) game.tick();
  await game.document.exitFullscreen();
  assert.equal(get("dev-actions").hidden, false);
  assert.equal(game.status.textContent, "1 / 572");
  assert.equal(game.title.textContent, "Подъём по лестнице");
});

test("fullscreen fallback keeps start and retry inside the game area", async () => {
  const game = launch();
  const get = (id) => game.elements.get(id);
  await get("enter-play-mode").click();
  assert.equal(get("dev-actions").hidden, true);
  assert.equal(get("game-action").textContent, "Начать");
  get("game-action").click();
  assert.equal(get("game-action").textContent, "Начать спуск");
  get("game-action").click();
  assert.equal(get("game-menu").hidden, true);
  for (let i = 0; i < 140; i++) game.tick();
  assert.equal(get("game-action").textContent, "Повторить спуск");
  await get("exit-play-mode").click();
  assert.equal(get("dev-actions").hidden, false);
  assert.equal(game.button.textContent, "Повторить спуск");
});
test("leaving the slope falls and offers a fresh attempt", () => {
  const game = launch();
  game.button.click();
  game.button.click();
  for (let i = 0; i < 100; i++) game.tick();
  assert.match(game.status.textContent, /границ/);
  assert.equal(game.button.textContent, "Повторить спуск");
  game.button.click();
  assert.equal(game.button.hidden, true);
  assert.equal(game.tick(), 180);
});

test("skipping active stages cancels animations and reaches the final screen", () => {
  const game = launch();
  assert.equal(game.skip.hidden, true);
  game.button.click();
  assert.equal(game.skip.hidden, false);
  game.button.click();
  game.tick();
  game.skip.click();
  assert.equal(game.title.textContent, "Подъём по лестнице");
  assert.equal(game.button.hidden, false);
  game.stairs.click();
  game.tick();
  game.skip.click();
  assert.equal(game.title.textContent, "Мини-игра 3");
  for (let i = 0; i < 100; i++) game.tick();
  assert.equal(game.status.textContent, "");
  assert.equal(game.button.textContent, "→");
  assert.equal(game.button["aria-label"], "Завершить этап");
  game.skip.click();
  assert.equal(game.title.textContent, "Финал");
  assert.equal(game.skip.hidden, true);
});

test("a faster skier hitting the player ends the run", () => {
  const game = launch(() => 0.5);
  game.button.click();
  game.button.click();
  let movingRight = true;
  for (let i = 0; i < 240; i++) {
    const x = game.tick();
    if (movingRight ? x >= 182 : x <= 178) {
      game.slope.click();
      movingRight = !movingRight;
    }
  }
  assert.match(game.status.textContent, /Столкновение/);
});

function reachStairs() {
  const game = launch();
  game.button.click();
  game.button.click();
  let movingRight = true;
  for (let i = 0; i < 2000; i++) {
    const x = game.tick();
    if (movingRight ? x >= 235 : x <= 125) {
      game.slope.click();
      movingRight = !movingRight;
    }
  }
  assert.equal(game.button.textContent, "→");
  assert.equal(game.button["aria-label"], "Перейти к мини-игре 2");
  game.button.click();
  return game;
}

test("finishing the descent unlocks the second mini-game", () => {
  const game = reachStairs();
  assert.equal(game.title.textContent, "Подъём по лестнице");
  assert.equal(game.slope.hidden, true);
  assert.equal(game.stairs.hidden, false);
});

test("stairs redraw across the available width while preserving the current step", () => {
  const game = reachStairs();
  jumpSteps(game, 1);
  assert.equal(game.resizeStairs(390, 800), 312);
  assert.equal(game.stairs.width, 312);
  assert.equal(game.status.textContent, "1 / 572");
  assert.equal(game.elements.get("game-menu").hidden, true);
});

function swipe(game, direction) {
  game.stairs.pointerdown({ isPrimary: true, button: 0, pointerId: 1, clientX: 100, clientY: 100 });
  game.stairs.pointerup({ pointerId: 1, clientX: 100 + direction * 60, clientY: 102 });
  game.stairs.click();
}

function jumpSteps(game, steps) {
  for (let i = 0; i < steps; i++) {
    game.stairs.click();
    for (let frame = 0; frame < 10; frame++) game.tick();
  }
}

test("taps during a stair jump are discarded instead of queued", () => {
  const game = reachStairs();
  game.stairs.click();
  game.stairs.click();
  for (let i = 0; i < 4; i++) game.tick();
  game.stairs.click();
  game.stairs.click();
  for (let i = 0; i < 60; i++) game.tick();
  assert.equal(game.status.textContent, "1 / 572");
  assert.equal(game.stamina.value, 99);
  jumpSteps(game, 1);
  assert.equal(game.status.textContent, "2 / 572");
});

test("swipes change lanes without jumping, and pickups restore up to 25 stamina", () => {
  const game = reachStairs();
  assert.equal(game.stamina.value, 100);
  jumpSteps(game, 20);
  assert.equal(game.stamina.value, 100);
  jumpSteps(game, 3);
  swipe(game, -1);
  for (let i = 0; i < 15; i++) game.tick();
  assert.equal(game.status.textContent, "23 / 572");
  jumpSteps(game, 17);
  assert.equal(game.stamina.value, 80);
  jumpSteps(game, 54);
  assert.equal(game.stamina.value, 26);
  swipe(game, 1);
  jumpSteps(game, 6);
  assert.equal(game.stamina.value, 45);
});

test("running out of stamina prevents more jumps and allows restarting", () => {
  const game = reachStairs();
  swipe(game, -1);
  jumpSteps(game, 300);
  assert.equal(game.stamina.value, 0);
  assert.equal(game.button.textContent, "Повторить подъём");
  game.button.click();
  assert.equal(game.stamina.value, 100);
  assert.equal(game.status.textContent, "0 / 572");
});

test("central blocks and paired side gates stop movement into a blocked lane", () => {
  const game = reachStairs();
  jumpSteps(game, 24);
  assert.match(game.status.textContent, /^23 \/ 572.*перекрыта/);
  swipe(game, 1);
  jumpSteps(game, 1);
  swipe(game, -1);
  assert.match(game.status.textContent, /^24 \/ 572.*перекрыта/);
  jumpSteps(game, 114);
  assert.match(game.status.textContent, /^137 \/ 572.*перекрыта/);
  swipe(game, -1);
  jumpSteps(game, 1);
  assert.equal(game.status.textContent, "138 / 572");
});

test("572 taps produce 572 jumps and unlock the third game on landing", () => {
  const game = reachStairs();
  let current = 0;
  for (const [start, end] of [[24, 58], [161, 194], [292, 325], [434, 467]]) {
    jumpSteps(game, start - 1 - current);
    swipe(game, 1);
    jumpSteps(game, end - start + 2);
    swipe(game, -1);
    current = end + 1;
  }
  jumpSteps(game, 571 - current);
  assert.equal(game.status.textContent, "571 / 572");
  assert.equal(game.elements.get("game-menu").hidden, true);
  game.stairs.click();
  assert.equal(game.elements.get("game-menu").hidden, true);
  for (let i = 0; i < 15; i++) game.tick();
  assert.equal(game.status.textContent, "572 / 572");
  assert.equal(game.button.textContent, "→");
  assert.equal(game.button["aria-label"], "Перейти к мини-игре 3");
  game.button.click();
  assert.equal(game.title.textContent, "Мини-игра 3");
  assert.equal(game.stairs.hidden, true);
  game.button.click();
  assert.equal(game.title.textContent, "Финал");
  game.button.click();
  game.button.click();
  assert.equal(game.button.textContent, "Начать спуск");
  assert.equal(game.slope.hidden, true);
});
