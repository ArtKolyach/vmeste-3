const miniGames = [
  {
    kind: "home",
    title: "Перестановка",
    action: "Начать перестановку",
  },
  {
    kind: "pong",
    title: "Понг",
    action: "Начать матч",
  },
  {
    kind: "ski",
    title: "Горнолыжный спуск",
    action: "Начать спуск",
  },
  { kind: "fridge", title: "Холодильник", action: "Разобрать продукты" },
  {
    kind: "stairs",
    title: "Подъём по лестнице",
    action: "Прыгнуть",
  },
];

const screens = [
  {
    kind: "intro",
    title: "Вместе",
    action: "Начать",
  },
  ...miniGames,
  {
    kind: "final",
    title: "Финал",
    action: "Начать заново",
  },
];

function mountGame() {
  const title = document.getElementById("screen-title");

  const button = document.getElementById("game-action");
  const retry = document.getElementById("game-retry");
  const replay = document.getElementById("game-replay");
  const skip = document.getElementById("screen-skip");
  const previous = document.getElementById("screen-prev") as HTMLButtonElement | null;
  const stageSelect = document.getElementById("stage-select") as HTMLSelectElement | null;
  const slope = document.getElementById("ski-slope") as HTMLCanvasElement | null;
  const stairs = document.getElementById("stairs") as HTMLCanvasElement | null;
  const pong = document.getElementById("pong") as HTMLCanvasElement | null;
  const home = document.getElementById("home") as HTMLCanvasElement | null;
  const fridge = document.getElementById("fridge") as HTMLCanvasElement | null;
  const orientationPause = document.getElementById("orientation-pause");
  const stairsHud = document.getElementById("stairs-hud");
  const stamina = document.getElementById("stamina") as HTMLProgressElement | null;
  const status = document.getElementById("ski-status");
  const gameArea = document.getElementById("game-area");
  const gameFrame = document.getElementById("game-frame");
  const gameMenu = document.getElementById("game-menu");
  const gameTitle = document.getElementById("game-title");
  const enterPlay = document.getElementById("enter-play-mode");
  const exitPlay = document.getElementById("exit-play-mode");
  const devHeading = document.getElementById("dev-heading");
  const devActions = document.getElementById("dev-actions");
  if (!title || !button || !retry || !replay || !skip || !previous || !stageSelect ||
      !slope || !stairs || !pong || !home || !fridge || !orientationPause || !stairsHud || !stamina || !status ||
      !gameArea || !gameFrame || !gameMenu || !gameTitle || !enterPlay || !exitPlay || !devHeading || !devActions) {
    throw new Error("Game screen is missing required elements");
  }

  let currentScreen = 0;
  let skiCompleted = false;
  let stairsResult: boolean | undefined;
  let pongCompleted = false;
  let playMode = false;
  let awaitingStart = false;
  const skiGame = createSkiGame(slope, status);
  const stairGame = createStairGame(stairs, status, stamina);
  const pongGame = createPongGame(pong, status);
  const homeGame = createHomeGame(home, status);
  const fridgeGame = createFridgeGame(fridge, status);
  const mobile = matchMedia("(pointer: coarse)");
  const landscape = matchMedia("(pointer: coarse) and (orientation: landscape)");
  const orientation = screen.orientation as (ScreenOrientation & { lock?: (mode: "portrait") => Promise<void> }) | undefined;
  let lockPending = false;
  let hasOrientationLock = false;
  const wantsPortraitLock = () => playMode && mobile.matches;

  const releaseOrientationLock = () => {
    if (!hasOrientationLock) return;
    hasOrientationLock = false;
    orientation?.unlock();
  };

  const syncOrientationPause = () => {
    const paused = landscape.matches;
    const wasPaused = !orientationPause.hidden;
    orientationPause.hidden = !paused;
    gameFrame.inert = paused;
    devHeading.inert = paused;
    devActions.inert = paused;
    skiGame.setPaused(paused || awaitingStart);
    stairGame.setPaused(paused || awaitingStart);
    pongGame.setPaused(paused || awaitingStart);
    homeGame.setPaused(paused || awaitingStart);
    fridgeGame.setPaused(paused || awaitingStart);
    if (paused && !wasPaused) orientationPause.focus();
    if (!paused && wasPaused) focusGame();
  };

  const syncOrientationLock = async () => {
    if (!wantsPortraitLock()) {
      releaseOrientationLock();
      return;
    }
    if (!orientation?.lock || lockPending || hasOrientationLock) return;
    lockPending = true;
    try {
      await orientation.lock("portrait");
      hasOrientationLock = true;
      if (!wantsPortraitLock()) releaseOrientationLock();
    } catch {
      // The landscape media query handles browsers that deny the lock.
    } finally {
      lockPending = false;
    }
  };

  landscape.addEventListener("change", syncOrientationPause);

  miniGames.forEach((game, index) => {
    const option = document.createElement("option");
    option.value = String(index + 1);
    option.textContent = game.title;
    stageSelect.append(option);
  });

  const setAction = (label: string, forward = false) => {
    button.textContent = forward ? "→" : label;
    button.setAttribute("aria-label", label);
  };

  const syncGameMenu = () => {
    gameTitle.textContent = screens[currentScreen].title;
    gameMenu.hidden = button.hidden;
    replay.hidden = button.hidden || retry.hidden || awaitingStart;
  };

  const focusGame = () => {
    const kind = screens[currentScreen].kind;
    if (!gameMenu.hidden) button.focus();
    else if (kind === "ski") slope.focus();
    else if (kind === "stairs") stairs.focus();
    else if (kind === "pong") pong.focus();
    else if (kind === "home") home.focus();
    else if (kind === "fridge") fridge.focus();
  };

  const setPlayMode = (enabled: boolean) => {
    if (playMode === enabled) return;
    playMode = enabled;
    devHeading.hidden = enabled;
    devActions.hidden = enabled;
    exitPlay.hidden = !enabled;
    gameArea.classList.toggle("play-mode", enabled);
    void syncOrientationLock();
    syncGameMenu();
    if (enabled) focusGame();
    else enterPlay.focus();
  };

  enterPlay.addEventListener("click", async () => {
    if (typeof gameArea.requestFullscreen === "function") {
      try {
        await gameArea.requestFullscreen();
        return;
      } catch {
        // Keep the game playable in browsers that disallow element fullscreen.
      }
    }
    setPlayMode(true);
  });

  exitPlay.addEventListener("click", async () => {
    if (document.fullscreenElement === gameArea) {
      await document.exitFullscreen();
    } else {
      setPlayMode(false);
    }
  });

  document.addEventListener("fullscreenchange", () => {
    setPlayMode(document.fullscreenElement === gameArea);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && playMode && !document.fullscreenElement) setPlayMode(false);
  });

  const finishAttempt = (won: boolean, retryLabel = "") => {
    const nextLabel = screens[currentScreen + 1].kind === "final"
      ? "Перейти к финалу"
      : `Перейти к мини-игре ${currentScreen + 1}`;
    setAction(won ? nextLabel : retryLabel, won);
    button.hidden = false;
    retry.hidden = !won;
    syncGameMenu();
    focusGame();
  };

  const startAttempt = (stairStartStep = 0, preview = false) => {
    awaitingStart = preview;
    const kind = screens[currentScreen].kind;
    retry.hidden = false;
    button.hidden = true;
    if (kind === "ski") {
      skiGame.stop();
      skiCompleted = false;
      skiGame.start((won) => {
        skiCompleted = won;
        finishAttempt(won, "Повторить спуск");
      });
    } else if (kind === "stairs") {
      stairGame.stop();
      stairsResult = undefined;
      stairGame.start((won) => {
        stairsResult = won;
        finishAttempt(won, "Повторить подъём");
      }, stairStartStep);
    } else if (kind === "pong") {
      pongGame.stop();
      pongCompleted = false;
      pongGame.start(() => {
        pongCompleted = true;
        finishAttempt(true);
      });
    } else if (kind === "home") {
      homeGame.start(() => finishAttempt(true));
    } else if (kind === "fridge") {
      fridgeGame.start(() => finishAttempt(true));
    }
    if (preview) {
      setAction("START");
      button.hidden = false;
      retry.hidden = true;
    }
    button.classList.toggle("start-action", preview);
    syncGameMenu();
    syncOrientationPause();
    focusGame();
  };

  const renderScreen = () => {
    const screen = screens[currentScreen];
    title.textContent = screen.title;

    setAction(screen.action);
    button.hidden = false;
    retry.hidden = true;
    skip.hidden = currentScreen === 0 || currentScreen === screens.length - 1;
    previous.disabled = currentScreen === 0;
    stageSelect.value = currentScreen >= 1 && currentScreen <= miniGames.length ? String(currentScreen) : "";
    stairsHud.hidden = screen.kind !== "stairs";
    if (miniGames.some(game => game.kind === screen.kind)) {
      startAttempt(0, true);
      return;
    }
    syncGameMenu();
  };

  const goToScreen = (nextScreen: number) => {
    skiGame.stop();
    stairGame.stop();
    pongGame.stop();
    homeGame.stop();
    fridgeGame.stop();
    skiCompleted = false;
    pongCompleted = false;
    slope.hidden = true;
    stairs.hidden = true;
    pong.hidden = true;
    home.hidden = true;
    fridge.hidden = true;
    status.textContent = "";
    awaitingStart = false;
    button.classList.toggle("start-action", false);
    currentScreen = nextScreen;
    renderScreen();
    focusGame();
  };

  const advance = () => goToScreen((currentScreen + 1) % screens.length);

  document.getElementById("stairs-jump-540")?.addEventListener("click", () => {
    if (playMode) return;
    const stairScreen = screens.findIndex(screen => screen.kind === "stairs");
    goToScreen(stairScreen);
    startAttempt(540);
  });

  skip.addEventListener("click", advance);
  previous.addEventListener("click", () => {
    if (!playMode && currentScreen > 0) goToScreen(currentScreen - 1);
  });
  stageSelect.addEventListener("change", () => {
    const nextScreen = Number(stageSelect.value);
    if (!playMode && nextScreen >= 1 && nextScreen <= miniGames.length && nextScreen !== currentScreen) {
      goToScreen(nextScreen);
    }
  });

  const runScreenAction = () => {
    if (button.hidden) return;
    if (awaitingStart) {
      awaitingStart = false;
      button.hidden = true;
      retry.hidden = false;
      button.classList.toggle("start-action", false);
      syncGameMenu();
      syncOrientationPause();
      focusGame();
      return;
    }
    const kind = screens[currentScreen].kind;
    if ((kind === "ski" && !skiCompleted) ||
        (kind === "stairs" && stairsResult === false) ||
        (kind === "pong" && !pongCompleted)) startAttempt();
    else advance();
  };

  // Capture the launch click before canvas handlers can treat it as gameplay.
  gameFrame.addEventListener("click", (event) => {
    if (!awaitingStart || !orientationPause.hidden || event.target === exitPlay) return;
    event.preventDefault();
    event.stopPropagation();
    runScreenAction();
  }, true);

  button.addEventListener("click", runScreenAction);
  replay.addEventListener("click", () => {
    if (!replay.hidden) startAttempt();
  });
  retry.addEventListener("click", () => {
    if (!retry.hidden) startAttempt();
  });

  renderScreen();
  syncOrientationPause();
}

mountGame();
