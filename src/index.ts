const miniGames = [
  {
    title: "Горнолыжный спуск",
    description: "Кликай по трассе или нажимай пробел, чтобы менять направление. Держись между столбиками и избегай других лыжников.",
    action: "Начать спуск",
  },
  {
    title: "Подъём по лестнице",
    description: `Поднимись на ${stairCount} ступени. Касайся лестницы или нажимай кнопку «Прыгнуть».`,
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
  const status = document.getElementById("ski-status");
  if (!title || !description || !button || !skip || !slope || !stairs || !status) {
    throw new Error("Game screen is missing required elements");
  }

  let currentScreen = 0;
  let skiCompleted = false;
  let stairsCompleted = false;
  const skiGame = createSkiGame(slope, status);
  const stairGame = createStairGame(stairs, status);

  const renderScreen = () => {
    const screen = screens[currentScreen];
    title.textContent = screen.title;
    description.textContent = screen.description;
    button.textContent = screen.action;
    button.hidden = false;
    skip.hidden = currentScreen === 0 || currentScreen === screens.length - 1;
    if (currentScreen === 2) {
      stairsCompleted = false;
      stairGame.start(() => {
        stairsCompleted = true;
        button.textContent = "Перейти к мини-игре 3";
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
    if (currentScreen === 2 && !stairsCompleted) {
      stairGame.jump();
      return;
    }
    advance();
  });

  renderScreen();
}

mountGame();
