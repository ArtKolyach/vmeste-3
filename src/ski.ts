function createSkiGame(canvas: HTMLCanvasElement, status: HTMLElement) {
  const drawing = canvas.getContext("2d");
  if (!drawing) {
    throw new Error("The ski game needs a 2D canvas");
  }

  const width = canvas.width;
  const height = canvas.height;
  const center = width / 2;
  const leftEdge = 25;
  const rightEdge = width - leftEdge;
  const playerY = Math.round(height * 0.68);
  const skierWidth = 16;
  const skierHeight = 24;
  const duration = 30;
  const spawnInterval = 1.7;
  const amplitude = 170;
  let phase = 0;
  let elapsed = 0;
  let nextSpawn = 1.3;
  let lastFrame: number | undefined;
  let pendingFrame: number | undefined;
  let paused = false;
  let finish: ((won: boolean) => void) | undefined;
  let opponents: { x: number; y: number }[] = [];

  const steer = () => {
    // The reflected phase keeps the same position and reverses lateral velocity.
    if (finish && !paused) phase = Math.PI - phase;
  };

  canvas.addEventListener("click", steer);
  canvas.addEventListener("keydown", (event) => {
    if (event.code === "Space" && finish) {
      event.preventDefault();
      if (!event.repeat) steer();
    }
  });

  const draw = (playerX: number) => {
    drawing.fillStyle = "#d8e7ed";
    drawing.fillRect(0, 0, width, height);
    drawing.fillStyle = "#f9fcff";
    drawing.fillRect(leftEdge, 0, rightEdge - leftEdge, height);

    drawing.fillStyle = "#687986";
    const postOffset = (elapsed * 115) % 42;
    for (let y = -postOffset; y < height; y += 42) {
      drawing.fillRect(leftEdge - 4, y, 4, 14);
      drawing.fillRect(rightEdge, y, 4, 14);
    }

    drawing.fillStyle = "#ad422f";
    for (const opponent of opponents) {
      drawing.fillRect(opponent.x - skierWidth / 2, opponent.y, skierWidth, skierHeight);
    }
    drawing.fillStyle = "#2647a5";
    drawing.fillRect(playerX - skierWidth / 2, playerY, skierWidth, skierHeight);
  };

  const endRun = (won: boolean, message: string) => {
    const onFinish = finish;
    finish = undefined;
    status.textContent = message;
    onFinish?.(won);
  };

  const frame = (timestamp: number) => {
    pendingFrame = undefined;
    const seconds = Math.min((timestamp - (lastFrame ?? timestamp)) / 1000, 0.05);
    lastFrame = timestamp;
    elapsed += seconds;
    phase += seconds * 0.95;
    const playerX = center + amplitude * Math.sin(phase);

    for (const opponent of opponents) opponent.y += seconds * 210;
    opponents = opponents.filter((opponent) => opponent.y < height);
    if (elapsed >= nextSpawn) {
      const margin = skierWidth / 2 + 7;
      opponents.push({
        x: leftEdge + margin + Math.random() * (rightEdge - leftEdge - 2 * margin),
        y: -skierHeight,
      });
      nextSpawn += spawnInterval;
    }

    draw(playerX);
    if (playerX - skierWidth / 2 < leftEdge || playerX + skierWidth / 2 > rightEdge) {
      endRun(false, "Падение! Ты выехал за границы трассы.");
      return;
    }
    if (opponents.some(({ x, y }) =>
      Math.abs(x - playerX) < skierWidth && Math.abs(y - playerY) < skierHeight
    )) {
      endRun(false, "Столкновение с лыжником!");
      return;
    }
    if (elapsed >= duration) {
      endRun(true, "Спуск пройден!");
      return;
    }
    status.textContent = `До финиша: ${Math.ceil(duration - elapsed)} с`;
    pendingFrame = requestAnimationFrame(frame);
  };

  return {
    start(onFinish: (won: boolean) => void) {
      phase = 0;
      elapsed = 0;
      nextSpawn = 1.3;
      lastFrame = undefined;
      paused = false;
      opponents = [];
      finish = onFinish;
      canvas.hidden = false;
      status.textContent = `До финиша: ${duration} с`;
      draw(center);
      canvas.focus();
      pendingFrame = requestAnimationFrame(frame);
    },
    setPaused(next: boolean) {
      if (!finish || paused === next) return;
      paused = next;
      if (paused) {
        if (pendingFrame !== undefined) cancelAnimationFrame(pendingFrame);
        pendingFrame = undefined;
        lastFrame = undefined;
      } else {
        pendingFrame = requestAnimationFrame(frame);
      }
    },
    stop() {
      if (pendingFrame !== undefined) cancelAnimationFrame(pendingFrame);
      pendingFrame = undefined;
      finish = undefined;
    },
  };
}
