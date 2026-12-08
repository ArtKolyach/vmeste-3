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
    ["screen-title", "screen-description", "screen-action", "screen-skip", "ski-slope", "stairs", "ski-status", "stairs-hud", "stamina"]
      .map((id) => [id, {
        textContent: "",
        width: 360,
        height: 640,
        focus() {},
        setPointerCapture() {},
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
    stamina: elements.get("stamina"),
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
  game.button.click();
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
