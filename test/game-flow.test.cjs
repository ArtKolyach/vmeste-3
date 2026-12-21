const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

function launch(random = () => 0, nativeFullscreen = false, mobileOrientation = null) {
  const frames = new Map();
  let nextFrame = 0;
  let time = 0;
  let playerX = 180;
  let stairWidth = 0;
  const projectileDraws = [];
  let topPaddleX = 180;
  let bottomPaddleX = 180;
  let pongBallY = 320;
  const characterPoses = new Map();
  let resizeStairs;
  let imageOriginX = 0;
  let imageOriginY = 0;
  const context = {
    save() {},
    restore() {},
    translate(x, y) { imageOriginX = x; imageOriginY = y; },
    rotate() {},
    scale() {},
    strokeRect() {},
    setLineDash() {},
    fillText() {},
    beginPath() {},
    arc() {},
    fill() {},
    stroke() {},
    drawImage(image, x, y, width) {
      if (image.src.endsWith("/tumbling-dogs.png")) projectileDraws.push({ x: imageOriginX, y: imageOriginY + y, width });
      if (image.src.includes("girl/ski/")) playerX = imageOriginX;
      const character = image.src.match(/characters\/(boy|girl)\/default\/pong-(idle|hit)-overhead/);
      if (character) {
        characterPoses.set(character[1], character[2]);
        if (character[1] === "boy") topPaddleX = imageOriginX;
        else bottomPaddleX = imageOriginX;
      }
      if (image.src.endsWith("/padel-ball.png")) pongBallY = y + width / 2;
    },
    fillRect(x, y, width) {
      if (this.fillStyle === "#543e36") projectileDraws.push({ x, y, width });
      if (this.fillStyle === "#2647a5") playerX = x + width / 2;
      if (this.fillStyle === "#8395aa") stairWidth = width;
      if (this.fillStyle === "#713e77") topPaddleX = x + width / 2;
      if (this.fillStyle === "#fc7109") bottomPaddleX = x + width / 2;
      if (this.fillStyle === "#fff") pongBallY = y + width / 2;
    },
  };
  const elements = new Map(
    ["pong-score-top", "stairs-jump-540", "screen-title", "screen-description", "screen-skip", "ski-slope", "stairs", "ski-status", "stairs-hud", "stamina",
      "game-area", "game-menu", "game-title", "game-action", "enter-play-mode", "exit-play-mode", "dev-heading", "dev-actions",
      "screen-prev", "stage-select", "pong", "home", "fridge", "orientation-pause", "game-frame", "game-retry", "game-replay"]
      .map((id) => [id, {
        textContent: "",
        style: {},
        width: 360,
        height: 640,
        clientWidth: 360,
        clientHeight: 640,
        focus() {},
        setPointerCapture() {},
        hasPointerCapture() { return false; },
        getBoundingClientRect() { return { top: 0, left: 0, width: 360, height: 640 }; },
        classList: { toggle() {} },
        options: [],
        setAttribute(name, value) { this[name] = value; },
        append(...items) {
          this.options.push(...items);
          this.textContent += items.map((item) => typeof item === "string" ? item : item.textContent ?? "").join("");
        },
        getContext: () => context,
        addEventListener(type, callback) { this[type] = callback; },
      }]),
  );
  const document = {
    baseURI: "http://localhost/",
    fullscreenElement: null,
    createElement: () => ({ style: {} }),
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
  const landscape = {
    matches: false,
    addEventListener(type, callback) { this[type] = callback; },
  };
  const sandbox = {
    console,
    URL,
    Image: class { complete = true; naturalWidth = 1280; naturalHeight = 1280; },
    Math: Object.assign(Object.create(Math), { random }),
    document,
    matchMedia(query) {
      if (query.includes("orientation")) return landscape;
      return { matches: mobileOrientation !== null };
    },
    screen: { orientation: mobileOrientation },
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
  for (const file of ["ski", "stairs", "pong", "home", "fridge", "index"]) {
    runInNewContext(readFileSync(`dist/${file}.js`, "utf8"), sandbox);
  }
  return {
    title: elements.get("screen-title"),
    button: elements.get("game-action"),
    retry: elements.get("game-retry"),
    skip: elements.get("screen-skip"),
    slope: elements.get("ski-slope"),
    stairs: elements.get("stairs"),
    stamina: elements.get("stamina"),
    projectileDraws,
    status: elements.get("ski-status"),
    pong: elements.get("pong"),
    paddlePositions: () => [topPaddleX, bottomPaddleX],
    pongBallY: () => pongBallY,
    characterPose: (character) => characterPoses.get(character),
    document,
    elements,
    rotate(turned) {
      landscape.matches = turned;
      landscape.change?.();
    },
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

function selectStage(game, stage) {
  const select = game.elements.get("stage-select");
  select.value = String(stage);
  select.change();
}

test("the introduction requests portrait lock in fullscreen and releases it on exit", async () => {
  const calls = [];
  const game = launch(() => 0, true, {
    async lock(mode) { calls.push(mode); },
    unlock() { calls.push("unlock"); },
  });
  await game.elements.get("enter-play-mode").click();
  await new Promise(setImmediate);
  assert.deepEqual(calls, ["portrait"]);
  await game.document.exitFullscreen();
  assert.deepEqual(calls, ["portrait", "unlock"]);
});

test("Pong pauses in landscape if the browser rejects portrait lock and resumes the same rally", async () => {
  const game = launch(() => 0, true, { async lock() { throw new Error("Unsupported"); } });
  const message = game.elements.get("orientation-pause");
  selectStage(game, 2);
  await game.elements.get("enter-play-mode").click();
  game.button.click();
  for (let i = 0; i < 60; i++) game.tick();
  const ballY = game.pongBallY();
  const score = game.status.textContent;
  game.rotate(true);
  for (let i = 0; i < 200; i++) game.tick();
  assert.equal(message.hidden, false);
  assert.equal(game.pongBallY(), ballY);
  assert.equal(game.status.textContent, score);
  game.rotate(false);
  assert.equal(message.hidden, true);
  for (let i = 0; i < 5; i++) game.tick();
  assert.ok(game.pongBallY() > ballY);
});

test("landscape pauses skiing and an in-flight stair jump until portrait returns", () => {
  const game = launch(() => 0, false, {});
  const message = game.elements.get("orientation-pause");
  game.rotate(true);
  assert.equal(message.hidden, false);
  assert.equal(game.elements.get("game-frame").inert, true);
  game.rotate(false);
  assert.equal(message.hidden, true);
  selectStage(game, 3);
  game.button.click();
  game.tick();
  const skiX = game.tick();
  game.rotate(true);
  for (let i = 0; i < 150; i++) assert.equal(game.tick(), skiX);
  assert.equal(message.hidden, false);
  assert.match(game.status.textContent, /старт/);
  game.rotate(false);
  game.tick();
  for (let i = 0; i < 125; i++) game.tick();
  assert.ok(game.tick() > skiX);
  selectStage(game, 4);
  game.button.click();
  game.stairs.click();
  for (let i = 0; i < 4; i++) game.tick();
  game.rotate(true);
  for (let i = 0; i < 150; i++) game.tick();
  assert.equal(game.status.textContent, "0 / 572");
  assert.equal(game.stamina.value, 100);
  game.rotate(false);
  for (let i = 0; i < 12; i++) game.tick();
  assert.equal(message.hidden, true);
  assert.equal(game.status.textContent, "1 / 572");
  assert.equal(game.stamina.value, 99);
});
test("development navigation lists every mini-game and can move back from an active game", () => {
  const game = launch();
  const previous = game.elements.get("screen-prev");
  const select = game.elements.get("stage-select");
  assert.equal(previous.disabled, true);
  assert.deepEqual(select.options.map((option) => option.textContent), [
    "Теперь вместе", "Падла", "Ну что, поехали?", "Каскад любвиии", "Понюхай-ка...", "Кого ты там @#$% больше?!",
  ]);
  selectStage(game, 5);
  assert.equal(game.title.textContent, "Понюхай-ка...");
  previous.click();
  assert.equal(game.title.textContent, "Каскад любвиии");
  game.stairs.click();
  game.tick();
  previous.click();
  for (let i = 0; i < 15; i++) game.tick();
  assert.equal(game.title.textContent, "Ну что, поехали?");
  assert.equal(game.button.textContent, "START");
  assert.equal(game.slope.hidden, false);
  assert.equal(select.value, "3");
  previous.click();
  assert.equal(game.title.textContent, "Падла");
  assert.equal(select.value, "2");
  selectStage(game, 4);
  game.skip.click();
  previous.click();
  assert.equal(game.status.textContent, "0 / 572");
  assert.equal(select.value, "4");
});

test("fullscreen hides development controls and exit preserves the active stage", async () => {
  const game = launch(() => 0, true);
  const get = (id) => game.elements.get(id);
  selectStage(game, 4);
  game.button.click();
  await get("enter-play-mode").click();
  assert.equal(get("dev-heading").hidden, true);
  assert.equal(get("dev-actions").hidden, true);
  assert.equal(get("game-menu").hidden, true);
  game.stairs.click();
  for (let i = 0; i < 10; i++) game.tick();
  await game.document.exitFullscreen();
  assert.equal(get("dev-actions").hidden, false);
  assert.equal(game.status.textContent, "1 / 572");
  assert.equal(game.title.textContent, "Каскад любвиии");
});

test("fullscreen fallback keeps start and retry inside the game area", async () => {
  const game = launch();
  const get = (id) => game.elements.get(id);
  selectStage(game, 3);
  await get("enter-play-mode").click();
  assert.equal(get("dev-actions").hidden, true);
  assert.equal(get("game-action").textContent, "START");
  get("game-action").click();
  assert.equal(get("game-menu").hidden, true);
  for (let i = 0; i < 280; i++) game.tick();
  assert.equal(get("game-action").textContent, "Повторить спуск");
  await get("exit-play-mode").click();
  assert.equal(get("dev-actions").hidden, false);
  assert.equal(game.button.textContent, "Повторить спуск");
});
test("leaving the slope falls and offers a fresh attempt", () => {
  const game = launch();
  selectStage(game, 3);
  game.button.click();
  for (let i = 0; i < 240; i++) game.tick();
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
  assert.equal(game.title.textContent, "Теперь вместе");
  game.skip.click();
  assert.equal(game.title.textContent, "Падла");
  game.button.click();
  game.tick();
  game.skip.click();
  assert.equal(game.title.textContent, "Ну что, поехали?");
  game.button.click();
  for (let i = 0; i < 240; i++) game.tick();
  assert.match(game.status.textContent, /границ/);
  game.skip.click();
  assert.equal(game.title.textContent, "Каскад любвиии");
  assert.equal(game.button.textContent, "START");
  game.button.click();
  assert.equal(game.button.hidden, true);
  assert.equal(game.retry.hidden, false);
  game.stairs.click();
  game.tick();
  game.skip.click();
  assert.equal(game.title.textContent, "Понюхай-ка...");
  game.skip.click();
  assert.equal(game.title.textContent, "Кого ты там @#$% больше?!");
  game.skip.click();
  assert.equal(game.title.textContent, "Финал");
  assert.equal(game.skip.hidden, true);
  for (let i = 0; i < 200; i++) game.tick();
  assert.equal(game.status.textContent, "");
});

test("two fingers move separate paddles and reaching five points unlocks skiing", () => {
  const game = launch();
  selectStage(game, 2);
  game.button.click();
  game.pong.pointerdown({ pointerId: 1, button: 0, clientX: 80, clientY: 100 });
  game.pong.pointerdown({ pointerId: 2, button: 0, clientX: 275, clientY: 500 });
  game.pong.pointermove({ pointerId: 1, clientX: 105, clientY: 510 });
  game.tick();
  assert.deepEqual(game.paddlePositions(), [105, 275]);
  game.pong.pointerup({ pointerId: 1 });
  game.pong.pointerup({ pointerId: 2 });
  for (let i = 0; i < 4000; i++) game.tick();
  assert.equal(game.status.textContent, "");
  assert.equal(game.button["aria-label"], "Перейти к мини-игре 3");
  assert.equal(game.retry.hidden, false);
  game.retry.click();
  assert.equal(game.status.textContent, "");
  assert.equal(game.button.hidden, true);
  for (let i = 0; i < 4000; i++) game.tick();
  assert.equal(game.button["aria-label"], "Перейти к мини-игре 3");
  game.button.click();
  assert.equal(game.title.textContent, "Ну что, поехали?");
});

test("Pong shows both scores for one second and resumes after another half second", () => {
  const game = launch();
  selectStage(game, 2);
  game.button.click();
  assert.equal(game.status.textContent, "");
  for (let i = 0; i < 500 && !game.status.textContent; i++) game.tick();
  assert.match(game.status.textContent, /^(1 : 0|0 : 1)$/);
  const score = game.status.textContent;
  const upper = game.elements.get("pong-score-top");
  assert.equal(upper.textContent, score);
  const stoppedY = game.pongBallY();
  for (let i = 0; i < 30; i++) game.tick();
  assert.equal(game.status.textContent, score);
  for (let i = 0; i < 33; i++) game.tick();
  assert.equal(game.status.textContent, "");
  assert.equal(upper.textContent, "");
  for (let i = 0; i < 30; i++) game.tick();
  assert.equal(game.pongBallY(), stoppedY);
  for (let i = 0; i < 4; i++) game.tick();
  assert.notEqual(game.pongBallY(), stoppedY);
  assert.notEqual(game.pongBallY(), 320);
});

test("Pong retains held fingers and accepts replacement touches between rounds", () => {
  const game = launch();
  selectStage(game, 2);
  game.button.click();
  game.pong.pointerdown({ pointerId: 1, button: 0, clientX: 80, clientY: 100 });
  game.pong.pointerdown({ pointerId: 2, button: 0, clientX: 80, clientY: 500 });
  for (let i = 0; i < 500 && !game.status.textContent; i++) game.tick();
  assert.ok(game.status.textContent);
  game.pong.pointermove({ pointerId: 1, clientX: 110, clientY: 100 });
  game.pong.pointermove({ pointerId: 2, clientX: 220, clientY: 500 });
  game.tick();
  assert.deepEqual(game.paddlePositions(), [110, 220]);
  game.pong.pointerup({ pointerId: 2 });
  game.pong.pointerdown({ pointerId: 3, button: 0, clientX: 240, clientY: 500 });
  for (let i = 0; i < 100; i++) game.tick();
  game.pong.pointermove({ pointerId: 1, clientX: 130, clientY: 100 });
  game.pong.pointermove({ pointerId: 3, clientX: 260, clientY: 500 });
  game.tick();
  assert.deepEqual(game.paddlePositions(), [130, 260]);
});

test("a paddle returns the ball without awarding a point", () => {
  const game = launch();
  selectStage(game, 2);
  game.button.click();
  game.pong.pointerdown({ pointerId: 1, button: 0, clientX: 310, clientY: 500 });
  // Sample before contact with the paddle, now 18px closer to the center.
  for (let i = 0; i < 90; i++) game.tick();
  const approachingY = game.pongBallY();
  assert.ok(approachingY > 500 && approachingY < 558);
  for (let i = 0; i < 30; i++) game.tick();
  assert.ok(game.pongBallY() < approachingY);
  assert.equal(game.status.textContent, "");
});

test("Pong briefly shows a strike only for the player returning the ball", () => {
  const game = launch();
  selectStage(game, 2);
  game.button.click();
  game.pong.pointerdown({ pointerId: 1, button: 0, clientX: 310, clientY: 500 });
  assert.equal(game.characterPose("girl"), "idle");
  let struck = false;
  for (let i = 0; i < 120; i++) {
    game.tick();
    if (game.characterPose("girl") === "hit") { struck = true; break; }
  }
  assert.ok(struck, "returning the ball triggers a strike");
  assert.equal(game.characterPose("boy"), "idle");
  for (let i = 0; i < 20; i++) game.tick();
  assert.equal(game.characterPose("girl"), "idle");
});

test("a faster skier hitting the player ends the run", () => {
  const game = launch(() => 0.5);
  selectStage(game, 3);
  game.button.click();
  let movingRight = true;
  for (let i = 0; i < 380; i++) {
    const x = game.tick();
    if (movingRight ? x >= 182 : x <= 178) {
      game.slope.click();
      movingRight = !movingRight;
    }
  }
  assert.match(game.status.textContent, /Столкновение/);
});

function finishSki() {
  const game = launch();
  selectStage(game, 3);
  game.button.click();
  let movingRight = true;
  for (let i = 0; i < 2200; i++) {
    const x = game.tick();
    if (movingRight ? x >= 235 : x <= 125) {
      game.slope.click();
      movingRight = !movingRight;
    }
  }
  assert.equal(game.button.textContent, "→");
  assert.equal(game.button["aria-label"], "Перейти к мини-игре 4");
  return game;
}

function reachStairs() {
  const game = finishSki();
  game.button.click();
  game.button.click(); // START on the visible stair preview.
  return game;
}

test("replaying a finished descent starts a fresh attempt on the same stage", () => {
  const game = finishSki();
  assert.equal(game.elements.get("game-replay").hidden, false);
  game.elements.get("game-replay").click();
  assert.equal(game.elements.get("game-replay").hidden, true);
  assert.equal(game.title.textContent, "Ну что, поехали?");
  assert.equal(game.retry.hidden, false);
  game.retry.click();
  assert.equal(game.title.textContent, "Ну что, поехали?");
  assert.equal(game.button.hidden, true);
  assert.match(game.status.textContent, /старт/);
  assert.equal(game.tick(), 180);
});

test("repeating the stairs cancels an in-flight jump and restores stamina", () => {
  const game = reachStairs();
  jumpSteps(game, 1);
  game.stairs.click();
  game.tick();
  assert.equal(game.retry.hidden, false);
  game.retry.click();
  for (let i = 0; i < 15; i++) game.tick();
  assert.equal(game.status.textContent, "0 / 572");
  assert.equal(game.stamina.value, 100);
});

test("finishing the descent unlocks the stairs", () => {
  const game = reachStairs();
  assert.equal(game.title.textContent, "Каскад любвиии");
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

test("every game shows a frozen start scene until START is pressed", () => {
  const game = launch();
  for (const [stage, canvas] of [[1, game.elements.get("home")], [2, game.pong], [3, game.slope], [4, game.stairs], [5, game.elements.get("fridge")], [6, game.elements.get("duel")]]) {
    selectStage(game, stage);
    assert.equal(canvas.hidden, false);
    assert.equal(game.button.textContent, "START");
    assert.equal(game.button.hidden, false);
    const status = game.status.textContent;
    for (let i = 0; i < 500; i++) game.tick();
    assert.equal(game.status.textContent, status);
    game.button.click();
    assert.equal(game.button.hidden, true);
  }
});

test("a click anywhere in the game frame starts without jumping", () => {
  const game = launch();
  selectStage(game, 4);
  let stopped = false;
  game.elements.get("game-frame").click({
    target: game.stairs,
    preventDefault() {},
    stopPropagation() { stopped = true; },
  });
  assert.equal(stopped, true);
  assert.equal(game.button.hidden, true);
  for (let i = 0; i < 20; i++) game.tick();
  assert.equal(game.status.textContent, "0 / 572");
  jumpSteps(game, 1);
  assert.equal(game.status.textContent, "1 / 572");
});

test("admin shortcut starts stairs at step 540 with full stamina", () => {
  const game = launch();
  game.elements.get("stairs-jump-540").click();
  assert.equal(game.status.textContent, "540 / 572");
  assert.equal(game.stamina.value, 100);
  jumpSteps(game, 1);
  assert.equal(game.status.textContent, "541 / 572");
  game.elements.get("stairs-jump-540").click();
  assert.equal(game.status.textContent, "540 / 572");
  assert.equal(game.stamina.value, 100);
});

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
  jumpSteps(game, 19);
  swipe(game, 1);
  swipe(game, 1); // Avoid the deterministic projectile on the left lane.
  jumpSteps(game, 35);
  assert.equal(game.stamina.value, 26);
  swipe(game, -1);
  jumpSteps(game, 6);
  assert.equal(game.stamina.value, 45);
});

test("moving sideways collects juice on the current step only once", () => {
  const game = reachStairs();
  swipe(game, -1);
  jumpSteps(game, 20);
  assert.equal(game.stamina.value, 80);
  swipe(game, 1);
  assert.equal(game.stamina.value, 100);
  assert.equal(game.status.textContent, "20 / 572");
  jumpSteps(game, 3);
  swipe(game, -1);
  jumpSteps(game, 37);
  swipe(game, 1);
  assert.equal(game.stamina.value, 85);
  swipe(game, -1);
  swipe(game, 1);
  assert.equal(game.stamina.value, 85);
});

test("projectiles wait for entry and deal 25 stamina on a wide section", () => {
  const game = reachStairs();
  swipe(game, -1);
  for (let i = 0; i < 400; i++) game.tick();
  assert.equal(game.stamina.value, 100);
  jumpSteps(game, 1);
  for (let i = 0; i < 250; i++) game.tick();
  assert.equal(game.projectileDraws.length, 0); // No spawn during the first four seconds.
  for (let i = 0; i < 280; i++) game.tick();
  assert.ok(game.projectileDraws.length > 0);
  assert.ok(game.projectileDraws[0].y < -14, "first projectile is entirely above the screen");
  assert.equal(game.stamina.value, 74);
  const drawsAfterHit = game.projectileDraws.length;
  for (let i = 0; i < 10; i++) game.tick();
  assert.equal(game.stamina.value, 74); // The same rock cannot hit twice.
  assert.equal(game.projectileDraws.length, drawsAfterHit + 10);
});

test("projectiles stay disabled near a narrowing and inside blocked sections", () => {
  const game = reachStairs();
  swipe(game, -1);
  jumpSteps(game, 12);
  for (let i = 0; i < 600; i++) game.tick();
  assert.equal(game.stamina.value, 88);
  jumpSteps(game, 12);
  for (let i = 0; i < 600; i++) game.tick();
  assert.equal(game.stamina.value, 76);
});

test("a spawned dog rolls past the narrowing until it leaves the screen", () => {
  const game = reachStairs();
  swipe(game, 1);
  jumpSteps(game, 11);
  for (let i = 0; i < 265; i++) game.tick();
  assert.ok(game.projectileDraws.at(-1).y > -40);

  const drawsBeforeNarrowing = game.projectileDraws.length;
  jumpSteps(game, 13);
  assert.equal(game.status.textContent, "24 / 572");
  game.tick();
  assert.ok(game.projectileDraws.length > drawsBeforeNarrowing);
  const drawsInsideNarrowing = game.projectileDraws.length;
  game.tick();
  assert.equal(game.projectileDraws.length, drawsInsideNarrowing + 1);
  assert.ok(game.projectileDraws.at(-1).y < game.stairs.height);

  for (let i = 0; i < 600; i++) game.tick();
  assert.ok(game.projectileDraws.at(-1).y >= game.stairs.height - 1);
  const drawsAfterExit = game.projectileDraws.length;
  for (let i = 0; i < 350; i++) game.tick();
  assert.equal(game.projectileDraws.length, drawsAfterExit);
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

test("572 taps produce 572 jumps and unlock the fridge on landing", () => {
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
  assert.equal(game.button["aria-label"], "Перейти к мини-игре 5");
  assert.equal(game.retry.hidden, false);
  game.button.click();
  assert.equal(game.title.textContent, "Понюхай-ка...");
  assert.equal(game.stairs.hidden, true);
  assert.equal(game.button.textContent, "START");
  assert.equal(game.elements.get("fridge").hidden, false);
});

test("rearranging the room and dragging all four shop items unlocks Pong", () => {
  const game = launch();
  game.button.click();
  assert.equal(game.title.textContent, "Теперь вместе");
  const home = game.elements.get("home");
  home.getBoundingClientRect = () => ({ top: 10, left: 20, width: 270, height: 500 });
  const pointer = (x, y) => ({ pointerId: 1, button: 0, clientX: 20 + x * 0.75, clientY: 20 + y * 0.75 });
  const drag = (x, y, endX, endY) => {
    home.pointerdown(pointer(x, y));
    home.pointermove(pointer(endX, endY));
    home.pointerup(pointer(endX, endY));
  };
  assert.equal(home.hidden, false);
  drag(32, 164, 124, 69);
  assert.match(game.status.textContent, /0 \/ 8/);
  game.button.click();
  home.pointerdown(pointer(32, 164));
  home.pointermove(pointer(124, 69));
  home.pointercancel(pointer(124, 69));
  home.pointerup(pointer(124, 69));
  drag(57, 575, 51, 125); // The old dresser blocks the desk.
  assert.match(game.status.textContent, /0 \/ 8/);
  drag(32, 164, 124, 69);
  drag(295, 267, 198, 242);
  drag(29, 259, 329, 245);
  drag(257, 272, 254, 245);
  drag(57, 575, 51, 125);
  drag(139, 575, 103, 131);
  drag(221, 575, 35, 246);
  assert.match(game.status.textContent, /7 \/ 8/);
  assert.equal(game.button.hidden, true);
  drag(303, 575, 252, 328);
  assert.equal(game.button["aria-label"], "Перейти к мини-игре 2");
  game.button.click();
  assert.equal(game.title.textContent, "Падла");
  assert.equal(home.hidden, true);
  selectStage(game, 1);
  game.button.click();
  drag(32, 164, 124, 69);
  game.retry.click();
  assert.match(game.status.textContent, /0 \/ 8/);
  drag(32, 164, 124, 69);
  assert.match(game.status.textContent, /1 \/ 8/);
});
