function createSkiGame(canvas: HTMLCanvasElement, status: HTMLElement) {
  const drawing = canvas.getContext("2d");
  if (!drawing) {
    throw new Error("The ski game needs a 2D canvas");
  }

  const buriedBoy = new Image();
  buriedBoy.src = "assets/characters/boy/ski/buried-in-snow.png";
  const racer = new Image();
  racer.src = "assets/characters/ski/red-racer.png";
  const girl = new Image();
  girl.src = "assets/characters/girl/ski/confident-front-overhead.png";
  const boy = new Image();
  boy.src = "assets/characters/boy/ski/uncontrolled-front-overhead.png";
  const departureDelay = 2;
  let departureElapsed = 0;
  const slope = new Image();
  const startGate = new Image();
  const finishGate = new Image();
  slope.src = "assets/ski/environment/slope.png";
  startGate.src = "assets/ski/environment/start.png";
  finishGate.src = "assets/ski/environment/finish.png";
  const ready = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0;
  const speed = 115;

  let width = canvas.width;
  const height = canvas.height;
  let center = width / 2;
  let leftEdge = width * 25 / 360;
  let rightEdge = width - leftEdge;
  const playerY = Math.round(height * 0.68);
  const skierWidth = 16;
  const skierHeight = 24;
  const duration = 30;
  const metersPerSecond = 10;
  let endless = false;
  const spawnInterval = 1.7;
  let amplitude = width * 170 / 360;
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
    if (finish && !paused && departureElapsed >= departureDelay) phase = Math.PI - phase;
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

    const drawGate = (image: HTMLImageElement, lineY: number, lineRatio: number,
      layer: "whole" | "lower" | "upper" = "whole") => {
      if (!ready(image)) return;
      // Gate pole centers are at approximately 7.2% and 92.8%.
      const gateWidth = Math.round((rightEdge - leftEdge) / 0.856);
      const gateHeight = Math.round(gateWidth * image.naturalHeight / image.naturalWidth);
      const y = Math.round(lineY - gateHeight * lineRatio);
      if (y > height || y + gateHeight < 0) return;
      const x = Math.round((width - gateWidth) / 2);
      if (layer === "whole") {
        drawing.drawImage(image, x, y, gateWidth, gateHeight);
      } else {
        // The banner ends above 35% of the source; share one exact cut
        // between both layers so there is no gap or overlap.
        const sourceCut = Math.round(image.naturalHeight * 0.35);
        const targetCut = Math.round(gateHeight * sourceCut / image.naturalHeight);
        const sourceY = layer === "upper" ? 0 : sourceCut;
        const sourceHeight = layer === "upper" ? sourceCut : image.naturalHeight - sourceCut;
        const targetY = layer === "upper" ? y : y + targetCut;
        const targetHeight = layer === "upper" ? targetCut : gateHeight - targetCut;
        drawing.drawImage(image, 0, sourceY, image.naturalWidth, sourceHeight,
          x, targetY, gateWidth, targetHeight);
      }
    };

    if (!endless) drawGate(finishGate, playerY + (duration - elapsed) * speed, 0.90, "lower");

    drawing.fillStyle = "#ad422f";
    for (const opponent of opponents) {
      if (ready(racer)) {
        const racerWidth = 40;
        const racerHeight = racerWidth * racer.naturalHeight / racer.naturalWidth;
        drawing.drawImage(racer, opponent.x - racerWidth / 2,
          opponent.y + skierHeight - racerHeight, racerWidth, racerHeight);
      } else {
        drawing.fillRect(opponent.x - skierWidth / 2, opponent.y, skierWidth, skierHeight);
      }
    }
    // The buried boy is anchored beyond the finish, entering with the scenery.
    if (!endless && ready(buriedBoy)) {
      const buriedWidth = 64;
      const buriedHeight = buriedWidth * buriedBoy.naturalHeight / buriedBoy.naturalWidth;
      const buriedY = playerY + (duration - elapsed) * speed + 40 - buriedHeight;
      if (buriedY < height && buriedY + buriedHeight > 0) {
        drawing.drawImage(buriedBoy, center + 28, Math.round(buriedY), buriedWidth, buriedHeight);
      }
    }
    if (ready(boy) && departureElapsed < departureDelay) {
      const boyWidth = 48;
      const boyHeight = Math.round(boyWidth * boy.naturalHeight / boy.naturalWidth);
      const boyY = playerY - boyHeight + skierHeight + departureElapsed * 180;
      if (boyY < height) {
        drawing.drawImage(boy, center + 28, Math.round(boyY), boyWidth, boyHeight);
      }
    }
    if (ready(girl)) {
      const girlWidth = 48;
      const girlHeight = girlWidth * girl.naturalHeight / girl.naturalWidth;
      // The original sprite points right; velocity is the derivative of sin(phase).
      const facing = Math.cos(phase) < 0 ? -1 : 1;
      drawing.save();
      drawing.translate(playerX, playerY + skierHeight - girlHeight);
      drawing.scale(facing, 1);
      drawing.drawImage(girl, -girlWidth / 2, 0, girlWidth, girlHeight);
      drawing.restore();
    } else {
      drawing.fillStyle = "#2647a5";
      drawing.fillRect(playerX - skierWidth / 2, playerY, skierWidth, skierHeight);
    }
    // Gate banners are overhead: every character passes underneath.
    drawGate(startGate, playerY - distance, 0.87);
    if (endless) {
      const label = distanceLabel();
      drawing.save();
      drawing.font = '14px "GamePixel", monospace';
      drawing.fillStyle = "#30233e";
      drawing.fillRect(10, 12, Math.ceil(drawing.measureText(label).width) + 20, 34);
      drawing.fillStyle = "#fff3dc";
      drawing.fillText(label, 20, 36);
      drawing.restore();
    } else {
      drawGate(finishGate, playerY + (duration - elapsed) * speed, 0.90, "upper");
    }
  };

  const distanceLabel = () => `${Math.floor(elapsed * metersPerSecond)} м`;
  const progressLabel = () => endless ? distanceLabel() : `До финиша: ${Math.ceil(duration - elapsed)} с`;

  const resize = () => {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    const nextWidth = Math.max(1, Math.round(height * canvas.clientWidth / canvas.clientHeight));
    if (nextWidth === width) return;
    const ratio = nextWidth / width;
    for (const opponent of opponents) opponent.x *= ratio;
    width = nextWidth;
    canvas.width = width;
    center = width / 2;
    leftEdge = width * 25 / 360;
    rightEdge = width - leftEdge;
    amplitude = width * 170 / 360;
    draw(departureElapsed < departureDelay ? center : center + amplitude * Math.sin(phase));
  };
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(resize).observe(canvas);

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
    if (departureElapsed < departureDelay) {
      departureElapsed = Math.min(departureDelay, departureElapsed + seconds);
      draw(center);
      status.textContent = departureElapsed < departureDelay
        ? `Мальчик стартовал! Твой старт через ${Math.ceil(departureDelay - departureElapsed)} с`
        : progressLabel();
      pendingFrame = requestAnimationFrame(frame);
      return;
    }
    elapsed += seconds;
    phase += seconds * 0.95;
    const playerX = center + amplitude * Math.sin(phase);

    for (const opponent of opponents) opponent.y += seconds * 210;
    const racerHeight = ready(racer) ? 40 * racer.naturalHeight / racer.naturalWidth : skierHeight;
    opponents = opponents.filter((opponent) => opponent.y + skierHeight - racerHeight < height);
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
    if (!endless && elapsed >= duration) {
      endRun(true, "Спуск пройден!");
      return;
    }
    status.textContent = progressLabel();
    pendingFrame = requestAnimationFrame(frame);
  };

  [buriedBoy, racer, girl, boy, slope, startGate, finishGate].forEach(image => {
    image.onload = () => { if (paused && elapsed === 0) draw(center); };
  });

  return {
    start(onFinish: (won: boolean) => void, endlessMode = false) {
      endless = endlessMode;
      phase = 0;
      departureElapsed = 0;
      elapsed = 0;
      nextSpawn = 1.3;
      lastFrame = undefined;
      paused = false;
      opponents = [];
      finish = onFinish;
      canvas.hidden = false;
      resize();
      status.textContent = "Мальчик стартует первым. Твой старт через 2 с";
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
