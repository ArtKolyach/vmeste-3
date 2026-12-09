function createSkiGame(canvas: HTMLCanvasElement, status: HTMLElement) {
  const drawing = canvas.getContext("2d");
  if (!drawing) {
    throw new Error("The ski game needs a 2D canvas");
  }

  const slope = new Image();
  const startGate = new Image();
  const finishGate = new Image();
  slope.src = "assets/ski/environment/slope.png";
  startGate.src = "assets/ski/environment/start.png";
  finishGate.src = "assets/ski/environment/finish.png";
  const ready = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0;
  const speed = 115;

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
    drawing.imageSmoothingEnabled = false;
    drawing.fillStyle = "#f4f8fc";
    drawing.fillRect(0, 0, width, height);
    // Map the ropes at 5.3% / 94.7% to the collision boundaries.
    const slopeWidth = Math.round((rightEdge - leftEdge) / 0.894);
    const slopeX = Math.round((width - slopeWidth) / 2);
    const tileHeight = slopeWidth;
    const distance = Math.floor(elapsed * speed);
    if (ready(slope)) {
      const offset = distance % (2 * tileHeight);
      for (let tile = -1; tile <= Math.ceil(height / tileHeight) + 2; tile++) {
        const y = tile * tileHeight - offset;
        drawing.save();
        drawing.translate(slopeX, y + (Math.abs(tile) % 2 ? tileHeight : 0));
        drawing.scale(1, Math.abs(tile) % 2 ? -1 : 1);
        drawing.drawImage(slope, 0, 0, slopeWidth, tileHeight);
        drawing.restore();
      }
    }

    const drawGate = (image: HTMLImageElement, lineY: number, lineRatio: number) => {
      if (!ready(image)) return;
      // Gate pole centers are at approximately 7.2% and 92.8%.
      const gateWidth = Math.round((rightEdge - leftEdge) / 0.856);
      const gateHeight = Math.round(gateWidth * image.naturalHeight / image.naturalWidth);
      const y = Math.round(lineY - gateHeight * lineRatio);
      if (y > height || y + gateHeight < 0) return;
      drawing.drawImage(image, Math.round((width - gateWidth) / 2), y, gateWidth, gateHeight);
    };
    drawGate(startGate, playerY - distance, 0.87);
    drawGate(finishGate, playerY + (duration - elapsed) * speed, 0.90);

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
