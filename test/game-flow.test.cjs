const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

function launch(random = () => 0) {
  const frames = new Map();
  let nextFrame = 0;
  let time = 0;
  let playerX = 180;
  const context = {
    fillRect(x, y, width) {
      if (this.fillStyle === "#2647a5") playerX = x + width / 2;
    },
  };
  const elements = new Map(
    ["screen-title", "screen-description", "screen-action", "screen-skip", "ski-slope", "stairs", "ski-status"]
      .map((id) => [id, {
        textContent: "",
        width: 360,
        height: 640,
        focus() {},
        getContext: () => context,
        addEventListener(type, callback) { this[type] = callback; },
      }]),
  );
  const sandbox = {
    console,
    Math: Object.assign(Object.create(Math), { random }),
    document: { getElementById: (id) => elements.get(id) },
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
    button: elements.get("screen-action"),
    skip: elements.get("screen-skip"),
    slope: elements.get("ski-slope"),
    stairs: elements.get("stairs"),
    status: elements.get("ski-status"),
    tick() {
      const callbacks = [...frames.values()];
      frames.clear();
      time += 16;
      callbacks.forEach((callback) => callback(time));
      return playerX;
    },
  };
}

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
  assert.equal(game.button.textContent, "Завершить этап");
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
  assert.equal(game.button.textContent, "Перейти к мини-игре 2");
  game.button.click();
  return game;
}

test("finishing the descent unlocks the second mini-game", () => {
  const game = reachStairs();
  assert.equal(game.title.textContent, "Подъём по лестнице");
  assert.equal(game.slope.hidden, true);
  assert.equal(game.stairs.hidden, false);
});

test("572 taps produce 572 jumps and unlock the third game on landing", () => {
  const game = reachStairs();
  for (let i = 0; i < 571; i++) game.stairs.click();
  for (let i = 0; i < 3500; i++) game.tick();
  assert.equal(game.status.textContent, "571 / 572");
  assert.equal(game.button.textContent, "Прыгнуть");
  game.button.click();
  assert.equal(game.button.textContent, "Прыгнуть");
  for (let i = 0; i < 15; i++) game.tick();
  assert.equal(game.status.textContent, "572 / 572");
  assert.equal(game.button.textContent, "Перейти к мини-игре 3");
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
