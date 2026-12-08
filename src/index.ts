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
  },
  ...miniGames.map((game) => ({ action: "Завершить этап", ...game })),
  {
    title: "Финал",
    description: "",
    action: "Начать заново",
  },
];

function mountGame() {
  const title = document.getElementById("screen-title");
  const description = document.getElementById("screen-description");
  const button = document.getElementById("screen-action");
  const skip = document.getElementById("screen-skip");
  const slope = document.getElementById("ski-slope") as HTMLCanvasElement | null;
  const stairs = document.getElementById("stairs") as HTMLCanvasElement | null;
  const stairsHud = document.getElementById("stairs-hud");
  const stamina = document.getElementById("stamina") as HTMLProgressElement | null;
  const status = document.getElementById("ski-status");
  if (!title || !description || !button || !skip || !slope || !stairs || !stairsHud || !stamina || !status) {
    throw new Error("Game screen is missing required elements");
  }

  let currentScreen = 0;
  let skiCompleted = false;
  let stairsResult: boolean | undefined;
  const skiGame = createSkiGame(slope, status);
  const stairGame = createStairGame(stairs, status, stamina);

  const renderScreen = () => {
    const screen = screens[currentScreen];
    title.textContent = screen.title;
    description.textContent = screen.description;
    button.textContent = screen.action;
    button.hidden = false;
    skip.hidden = currentScreen === 0 || currentScreen === screens.length - 1;
    stairsHud.hidden = currentScreen !== 2;
    if (currentScreen === 2) {
      stairsResult = undefined;
      stairGame.start((won) => {
        stairsResult = won;
        button.textContent = won ? "Перейти к мини-игре 3" : "Повторить подъём";
      });
    }
  };

  const advance = () => {
    skiGame.stop();
    stairGame.stop();
    skiCompleted = false;
    slope.hidden = true;
    stairs.hidden = true;
    status.textContent = "";
    currentScreen = (currentScreen + 1) % screens.length;
    renderScreen();
    title.focus();
  };

  skip.addEventListener("click", advance);

  button.addEventListener("click", () => {
    if (currentScreen === 1 && !skiCompleted) {
      button.hidden = true;
      skiGame.start((won) => {
        skiCompleted = won;
        button.textContent = won ? "Перейти к мини-игре 2" : "Повторить спуск";
        button.hidden = false;
        button.focus();
      });
      return;
    }
    if (currentScreen === 2 && stairsResult !== true) {
      if (stairsResult === false) renderScreen();
      else stairGame.jump();
      return;
    }
    advance();
  });

  renderScreen();
}

mountGame();
