const miniGames = [
  {
    title: "Горнолыжный спуск",
    description: "Кликай по трассе или нажимай пробел, чтобы менять направление. Держись между столбиками и избегай других лыжников.",
    action: "Начать спуск",
  },
  {
    title: "Подъём по лестнице",
    description: `Поднимись на ${stairCount} ступени. Тап — прыжок, свайп — смена линии. Собирай жёлтые предметы, чтобы восстановить выносливость.`,
    action: "Прыгнуть",
  },
  { title: "Мини-игра 3", description: "Здесь появится третья мини-игра." },
];

const screens = [
  {
    title: "Вместе",
    description: `Пройди все этапы по порядку. Всего этапов: ${miniGames.length}.`,
    action: "Начать",
    forward: false,
  },
  ...miniGames.map((game) => ({ action: "Завершить этап", forward: game.action === undefined, ...game })),
  {
    title: "Финал",
    description: "",
    action: "Начать заново",
    forward: false,
  },
];

function mountGame() {
  const title = document.getElementById("screen-title");
  const description = document.getElementById("screen-description");
  const button = document.getElementById("game-action");
  const skip = document.getElementById("screen-skip");
  const previous = document.getElementById("screen-prev") as HTMLButtonElement | null;
  const stageSelect = document.getElementById("stage-select") as HTMLSelectElement | null;
  const slope = document.getElementById("ski-slope") as HTMLCanvasElement | null;
  const stairs = document.getElementById("stairs") as HTMLCanvasElement | null;
  const stairsHud = document.getElementById("stairs-hud");
  const stamina = document.getElementById("stamina") as HTMLProgressElement | null;
  const status = document.getElementById("ski-status");
  const gameArea = document.getElementById("game-area");
  const gameMenu = document.getElementById("game-menu");
  const gameTitle = document.getElementById("game-title");
  const enterPlay = document.getElementById("enter-play-mode");
  const exitPlay = document.getElementById("exit-play-mode");
  const devHeading = document.getElementById("dev-heading");
  const devActions = document.getElementById("dev-actions");
  if (!title || !description || !button || !skip || !previous || !stageSelect ||
      !slope || !stairs || !stairsHud || !stamina || !status ||
      !gameArea || !gameMenu || !gameTitle || !enterPlay || !exitPlay || !devHeading || !devActions) {
    throw new Error("Game screen is missing required elements");
  }

  let currentScreen = 0;
  let skiCompleted = false;
  let stairsResult: boolean | undefined;
  let playMode = false;
  const skiGame = createSkiGame(slope, status);
  const stairGame = createStairGame(stairs, status, stamina);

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
    gameMenu.hidden = button.hidden || (currentScreen === 2 && stairsResult === undefined);
  };

  const focusGame = () => {
    if (!gameMenu.hidden) button.focus();
    else if (currentScreen === 1) slope.focus();
    else if (currentScreen === 2) stairs.focus();
  };

  const setPlayMode = (enabled: boolean) => {
    if (playMode === enabled) return;
    playMode = enabled;
    devHeading.hidden = enabled;
    devActions.hidden = enabled;
    exitPlay.hidden = !enabled;
    gameArea.classList.toggle("play-mode", enabled);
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

  const renderScreen = () => {
    const screen = screens[currentScreen];
    title.textContent = screen.title;
    description.textContent = screen.description;
    setAction(screen.action, screen.forward);
    button.hidden = false;
    skip.hidden = currentScreen === 0 || currentScreen === screens.length - 1;
    previous.disabled = currentScreen === 0;
    stageSelect.value = currentScreen >= 1 && currentScreen <= miniGames.length ? String(currentScreen) : "";
    stairsHud.hidden = currentScreen !== 2;
    if (currentScreen === 2) {
      stairsResult = undefined;
      stairGame.start((won) => {
        stairsResult = won;
        setAction(won ? "Перейти к мини-игре 3" : "Повторить подъём", won);
        syncGameMenu();
        focusGame();
      });
    }
    syncGameMenu();
  };

  const goToScreen = (nextScreen: number) => {
    skiGame.stop();
    stairGame.stop();
    skiCompleted = false;
    slope.hidden = true;
    stairs.hidden = true;
    status.textContent = "";
    currentScreen = nextScreen;
    renderScreen();
    focusGame();
  };

  const advance = () => goToScreen((currentScreen + 1) % screens.length);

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
    if (currentScreen === 1 && !skiCompleted) {
      button.hidden = true;
      syncGameMenu();
      skiGame.start((won) => {
        skiCompleted = won;
        setAction(won ? "Перейти к мини-игре 2" : "Повторить спуск", won);
        button.hidden = false;
        syncGameMenu();
        focusGame();
      });
      return;
    }
    if (currentScreen === 2 && stairsResult !== true) {
      if (stairsResult === false) {
        renderScreen();
        focusGame();
      }
      return;
    }
    advance();
  };

  button.addEventListener("click", runScreenAction);

  renderScreen();
}

mountGame();
