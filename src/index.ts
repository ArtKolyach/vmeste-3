const miniGames = [
  {
    kind: "home",
    photo: "assets/home/episode-cover.png",
    title: "Теперь вместе",
    action: "Начать перестановку",
  },
  {
    kind: "pong",
    photo: "assets/pong/episode-cover.png",
    title: "Падла",
    action: "Начать матч",
  },
  {
    kind: "ski",
    photo: "assets/ski/episode-cover.png",
    title: "Ну что, поехали?",
    action: "Начать спуск",
  },
  {
    kind: "stairs",
    photo: "assets/stairs/episode-cover.png",
    title: "Каскад любвиии",
    action: "Прыгнуть",
  },
  { kind: "fridge", photo: "assets/fridge/episode-cover.png", title: "Понюхай-ка...", action: "Разобрать продукты" },
  { kind: "duel", photo: "assets/duel/episode-cover.png", title: "Кого ты там больше?!", action: "Начать дуэль" },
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
    action: "В меню",
  },
];

function createMusic() {
  if (typeof Audio === "undefined") return (_kind: string) => {};
  const player = new Audio();
  player.loop = true;
  player.volume = 0.42;
  const buttons = document.querySelectorAll<HTMLButtonElement>(".music-toggle");
  let enabled = true;
  let track = "";
  try { enabled = localStorage.getItem("vmeste-music") !== "off"; } catch { /* Session only. */ }

  function updateButtons() {
    const playing = enabled && !player.paused;
    buttons.forEach(button => {
      button.setAttribute("aria-pressed", String(playing));
      button.title = playing ? "Выключить музыку" : "Включить музыку";
    });
  }

  function sync() {
    if (!enabled || document.hidden) {
      player.pause();
    } else if (player.paused) {
      // Browsers may require a gesture before the first unmuted playback.
      void player.play().catch(updateButtons);
    }
    updateButtons();
  }

  buttons.forEach(button => button.addEventListener("click", () => {
    enabled = player.paused;
    try { localStorage.setItem("vmeste-music", enabled ? "on" : "off"); } catch { /* Session only. */ }
    sync();
  }));
  document.addEventListener("click", event => {
    if (!(event.target instanceof Element && event.target.closest(".music-toggle"))) sync();
  });
  document.addEventListener("visibilitychange", sync);
  player.addEventListener("pause", updateButtons);
  player.addEventListener("playing", updateButtons);

  return (kind: string) => {
    const next = kind === "intro" || kind === "final" ? "menu" : kind;
    if (next === track) return;
    track = next;
    player.src = `assets/music/${track}.ogg`;
    sync();
  };
}

function mountGame() {
  const selectMusic = createMusic();
  const title = document.getElementById("screen-title");

  const button = document.getElementById("game-action");
  const retry = document.getElementById("game-retry");
  const replay = document.getElementById("game-replay");
  const endlessButton = document.getElementById("ski-endless")!;
  const skip = document.getElementById("screen-skip");
  const previous = document.getElementById("screen-prev") as HTMLButtonElement | null;
  const stageSelect = document.getElementById("stage-select") as HTMLSelectElement | null;
  const slope = document.getElementById("ski-slope") as HTMLCanvasElement | null;
  const stairs = document.getElementById("stairs") as HTMLCanvasElement | null;
  const pong = document.getElementById("pong") as HTMLCanvasElement | null;
  const home = document.getElementById("home") as HTMLCanvasElement | null;
  const fridge = document.getElementById("fridge") as HTMLCanvasElement | null;
  const duel = document.getElementById("duel") as HTMLCanvasElement | null;
  const orientationPause = document.getElementById("orientation-pause");
  const stairsHud = document.getElementById("stairs-hud");
  const stamina = document.getElementById("stamina") as HTMLProgressElement | null;
  const status = document.getElementById("ski-status");
  const gameArea = document.getElementById("game-area");
  const gameFrame = document.getElementById("game-frame");
  const gameMenu = document.getElementById("game-menu");
  const photo = document.getElementById("episode-photo") as HTMLImageElement;
  const gameTitle = document.getElementById("game-title");
  const winnerLabel = document.getElementById("winner-label")!;
  const enterPlay = document.getElementById("enter-play-mode");
  const exitPlay = document.getElementById("exit-play-mode");
  const devHeading = document.getElementById("dev-heading");
  const devActions = document.getElementById("dev-actions");
  if (!title || !button || !retry || !replay || !skip || !previous || !stageSelect ||
      !slope || !stairs || !pong || !home || !fridge || !duel || !orientationPause || !stairsHud || !stamina || !status ||
      !gameArea || !gameFrame || !gameMenu || !gameTitle || !enterPlay || !exitPlay || !devHeading || !devActions) {
    throw new Error("Game screen is missing required elements");
  }

  let currentScreen = 0;
  let skiCompleted = false;
  let endlessSki = false;
  let stairsResult: boolean | undefined;
  let pongCompleted = false;
  let playMode = false;
  let awaitingStart = false;
  let userPaused = false;
  let menuPage = true;
  const landing = document.getElementById("landing-menu")!;
  const episodes = document.getElementById("episode-list")!;
  const pauseMenu = document.getElementById("pause-menu")!;
  let completed: string[] = [];
  try { completed = JSON.parse(localStorage.getItem("vmeste-completed") || "[]"); if (!Array.isArray(completed)) completed = []; } catch { completed = []; }

  const skiGame = createSkiGame(slope, status);
  const stairGame = createStairGame(stairs, status, stamina);
  const pongGame = createPongGame(pong, status);
  const homeGame = createHomeGame(home, status);
  const fridgeGame = createFridgeGame(fridge, status);
  const duelGame = createDuelGame(duel, status);
  const mobile = matchMedia("(pointer: coarse)");
  const landscape = matchMedia("(pointer: coarse) and (orientation: landscape)");
  const orientation = screen.orientation as (ScreenOrientation & { lock?: (mode: "portrait") => Promise<void> }) | undefined;
  let lockPending = false;
  let hasOrientationLock = false;
  const wantsPortraitLock = () => playMode && mobile.matches;

  // Browser controls can shrink the visible viewport without resizing the layout.
  const viewport = window.visualViewport;
  const syncVisibleHeight = () => {
    if (viewport && viewport.scale === 1 && viewport.height > 0) {
      gameArea.style.setProperty("--visible-height", `${viewport.height}px`);
    } else {
      gameArea.style.removeProperty("--visible-height");
    }
  };
  viewport?.addEventListener("resize", syncVisibleHeight);
  window.addEventListener("resize", syncVisibleHeight);
  syncVisibleHeight();

  const releaseOrientationLock = () => {
    if (!hasOrientationLock) return;
    hasOrientationLock = false;
    orientation?.unlock();
  };

  const syncOrientationPause = () => {
    const paused = landscape.matches;
    const wasPaused = !orientationPause.hidden;
    orientationPause.hidden = !paused;
    gameFrame.inert = paused || userPaused;
    devHeading.inert = paused;
    devActions.inert = paused;
    skiGame.setPaused(paused || awaitingStart || userPaused || menuPage);
    stairGame.setPaused(paused || awaitingStart || userPaused || menuPage);
    pongGame.setPaused(paused || awaitingStart || userPaused || menuPage);
    homeGame.setPaused(paused || awaitingStart || userPaused || menuPage);
    fridgeGame.setPaused(paused || awaitingStart || userPaused || menuPage);
    duelGame.setPaused(paused || awaitingStart || userPaused || menuPage);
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
    gameMenu.hidden = menuPage || button.hidden;
    exitPlay.hidden = menuPage || screens[currentScreen].kind === "final";
    replay.hidden = button.hidden || retry.hidden || awaitingStart;
    endlessButton.hidden = screens[currentScreen].kind !== "ski" || !completed.includes("ski") ||
      !(awaitingStart || skiCompleted);
  };

  const gift = document.getElementById("gift")!;
  const certificate = document.getElementById("certificate") as HTMLDialogElement;
  gift.addEventListener("click", () => certificate.showModal());
  certificate.addEventListener("click", event => {
    if (event.target === certificate) certificate.close();
  });

  const focusGame = () => {
    const kind = screens[currentScreen].kind;
    const options = { preventScroll: true };
    if (kind === "final") gift.focus(options);
    else if (!gameMenu.hidden) button.focus(options);
    else if (kind === "ski") slope.focus(options);
    else if (kind === "stairs") stairs.focus(options);
    else if (kind === "pong") pong.focus(options);
    else if (kind === "home") home.focus(options);
    else if (kind === "fridge") fridge.focus(options);
    else if (kind === "duel") duel.focus(options);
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
        await gameArea.requestFullscreen({ navigationUI: "hide" });
        return;
      } catch {
        // Keep the game playable in browsers that disallow element fullscreen.
      }
    }
    setPlayMode(true);
  });

  const setPaused = (paused: boolean) => {
    userPaused = paused;
    pauseMenu.hidden = !paused;
    syncOrientationPause();
    if (paused) document.getElementById("resume-game")!.focus();
    else focusGame();
  };
  exitPlay.addEventListener("click", () => setPaused(true));
  document.getElementById("resume-game")!.addEventListener("click", () => setPaused(false));
  document.getElementById("restart-game")!.addEventListener("click", () => { setPaused(false); startAttempt(); });
  const returnToMenu = () => {
    if (userPaused) setPaused(false);
    menuPage = true;
    goToScreen(0);
    showMenu(false);
  };
  document.getElementById("menu-return")!.addEventListener("click", returnToMenu);
  const pauseFullscreenButton = document.getElementById("collapse-screen")!;
  pauseFullscreenButton.addEventListener("click", async () => {
    if (document.fullscreenElement === gameArea) await document.exitFullscreen();
    else enterPlay.click();
  });
  const fullscreenButton = document.getElementById("menu-fullscreen")!;
  const syncFullscreenButton = () => {
    const expanded = document.fullscreenElement === gameArea;
    for (const control of [fullscreenButton, pauseFullscreenButton]) {
      control.textContent = expanded ? "⊡" : "⛶";
      control.setAttribute("aria-label", expanded ? "Свернуть экран" : "На весь экран");
      control.setAttribute("title", expanded ? "Свернуть экран" : "На весь экран");
    }
  };
  fullscreenButton.addEventListener("click", async () => {
    if (document.fullscreenElement === gameArea) await document.exitFullscreen();
    else enterPlay.click();
  });
  document.addEventListener("fullscreenchange", () => {
    syncFullscreenButton();
    syncVisibleHeight();
    void syncOrientationLock();
  });
  syncFullscreenButton();
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !exitPlay.hidden) setPaused(!userPaused);
  });

  const duelTapGap = 450;
  let acceptTapAfter = 0;
  let pressedAction: PointerEvent | null = null;
  const resetDuelTaps = () => {
    pressedAction = null;
    acceptTapAfter = performance.now() + duelTapGap;
  };

  const finishAttempt = (won: boolean, retryLabel = "") => {
    if (screens[currentScreen].kind === "duel") resetDuelTaps();
    if (won && !completed.includes(screens[currentScreen].kind)) {
      completed.push(screens[currentScreen].kind);
      try { localStorage.setItem("vmeste-completed", JSON.stringify(completed)); } catch { /* Session progress remains available. */ }
    }
    const nextLabel = screens[currentScreen + 1].kind === "final"
      ? "Перейти к финалу"
      : `Перейти к мини-игре ${currentScreen + 1}`;
    setAction(won ? nextLabel : retryLabel, won);
    button.hidden = false;
    retry.hidden = !won;
    photo.hidden = !won;
    syncGameMenu();
    focusGame();
  };

  const finishMatch = (winner: number) => {
    // Both games index the boy at the top first and the girl at the bottom second.
    winnerLabel.textContent = winner === 1 ? "PLAYER 1 WIN" : "PLAYER 2 WIN";
    winnerLabel.dataset.character = winner === 1 ? "girl" : "boy";
    winnerLabel.hidden = false;
    finishAttempt(true);
  };

  const startAttempt = (stairStartStep = 0, preview = false) => {
    winnerLabel.hidden = true;
    photo.hidden = true;
    photo.src = miniGames[currentScreen - 1].photo;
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
      }, endlessSki);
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
      pongGame.start((winner) => {
        pongCompleted = true;
        finishMatch(winner);
      });
    } else if (kind === "home") {
      homeGame.start(() => finishAttempt(true));
    } else if (kind === "fridge") {
      fridgeGame.start(() => finishAttempt(true));
    } else if (kind === "duel") {
      duelGame.start(finishMatch);
    }
    if (preview) {
      setAction(kind === "ski" && completed.includes("ski") ? "Обычный спуск" : "START");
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
    landing.hidden = !menuPage;
    selectMusic(screen.kind);
    title.textContent = screen.title;

    setAction(screen.action);
    gameFrame.classList.toggle("final-screen", screen.kind === "final");
    if (screen.kind === "final") resetDuelTaps();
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
    winnerLabel.hidden = true;
    photo.hidden = true;
    skiGame.stop();
    stairGame.stop();
    pongGame.stop();
    homeGame.stop();
    fridgeGame.stop();
    duelGame.stop();
    skiCompleted = false;
    pongCompleted = false;
    slope.hidden = true;
    stairs.hidden = true;
    pong.hidden = true;
    home.hidden = true;
    fridge.hidden = true;
    duel.hidden = true;
    status.textContent = "";
    awaitingStart = false;
    button.classList.toggle("start-action", false);
    currentScreen = nextScreen;
    endlessSki = false;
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
    if (kind === "final") return returnToMenu();
    if ((kind === "ski" && !skiCompleted) ||
        (kind === "stairs" && stairsResult === false) ||
        (kind === "pong" && !pongCompleted)) startAttempt();
    else advance();
  };

  // Capture the launch click before canvas handlers can treat it as gameplay.
  gameFrame.addEventListener("click", (event) => {
    if (menuPage || userPaused || !awaitingStart || !orientationPause.hidden ||
        event.target === exitPlay || event.target === endlessButton) return;
    event.preventDefault();
    event.stopPropagation();
    runScreenAction();
  }, true);

  // A final jump can be followed by another Space before the photo develops.
  const developingPhoto = () => !photo.hidden && photo.getAnimations().length > 0;
  // A burst of duel taps can outlast the photo animation, even across screens.
  const duelResult = () => screens[currentScreen].kind === "final" ||
    (screens[currentScreen].kind === "duel" && !photo.hidden);
  gameMenu.addEventListener("pointerdown", event => {
    if (!duelResult()) return;
    pressedAction = event.timeStamp >= acceptTapAfter && !developingPhoto() ? event : null;
    acceptTapAfter = performance.now() + duelTapGap;
  });
  gameMenu.addEventListener("pointerup", () => {
    if (duelResult()) acceptTapAfter = performance.now() + duelTapGap;
  });
  gameMenu.addEventListener("pointercancel", resetDuelTaps);
  gameMenu.addEventListener("click", event => {
    if (!duelResult() || event.detail === 0) return;
    if (event.target !== pressedAction?.target ||
        (event instanceof PointerEvent && event.pointerId !== pressedAction?.pointerId)) {
      event.stopPropagation();
    }
    pressedAction = null;
  }, true);
  gameMenu.addEventListener("keydown", (event) => {
    if (!photo.hidden && (event.code === "Space" || event.key === "Enter") &&
        (event.repeat || developingPhoto())) event.preventDefault();
  });
  button.addEventListener("click", () => {
    if (!developingPhoto()) runScreenAction();
  });
  endlessButton.addEventListener("click", () => {
    if (endlessButton.hidden || developingPhoto()) return;
    endlessSki = true;
    startAttempt();
  });
  replay.addEventListener("click", () => {
    if (!replay.hidden && !developingPhoto()) startAttempt();
  });
  retry.addEventListener("click", () => {
    if (!retry.hidden) startAttempt();
  });

  const launch = (index: number) => {
    menuPage = false;
    landing.hidden = true;
    goToScreen(index);
  };
  const showMenu = (showEpisodes: boolean) => {
    landing.hidden = false;
    document.getElementById("main-options")!.hidden = showEpisodes;
    episodes.hidden = !showEpisodes;
    episodes.replaceChildren();
    if (showEpisodes) {
      miniGames.forEach((game, index) => {
        const card = document.createElement("button");
        card.className = "episode-card";
        const revealed = completed.includes(game.kind);
        if (revealed) {
          const img = document.createElement("img"); img.src = game.photo; img.alt = ""; card.append(img);
        } else {
          const mystery = document.createElement("span"); mystery.className = "episode-mystery"; mystery.textContent = "?"; card.append(mystery);
        }
        const label = document.createElement("span");
        label.textContent = revealed ? game.title : "???";
        card.append(label);
        let taps = 0, lastTap = 0;
        card.addEventListener("click", () => {
          const now = Date.now(); taps = now - lastTap < 700 ? taps + 1 : 1; lastTap = now;
          if (revealed || taps === 3) launch(index + 1);
        });
        const slot = document.createElement("div");
        slot.className = "episode-slot";
        slot.append(card);
        episodes.append(slot);
      });
      const back = document.createElement("button"); back.textContent = "Назад"; back.addEventListener("click", () => showMenu(false)); episodes.append(back);
    }
    landing.scrollTop = 0;
    document.getElementById(showEpisodes ? "episode-list" : "start-game")!.focus({ preventScroll: true });
  };
  document.getElementById("start-game")!.addEventListener("click", () => launch(1));
  document.getElementById("open-episodes")!.addEventListener("click", () => showMenu(true));
  setPlayMode(true);
  renderScreen();
  showMenu(false);
  syncOrientationPause();
}

mountGame();
