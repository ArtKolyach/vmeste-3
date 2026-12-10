const stairCount = 572;

// Inclusive ranges measured from the bottom of the route sketch.
const stairObstacles = [
  { first: 24, last: 58, lanes: [1] },
  { first: 138, last: 156, lanes: [0, 2] },
  { first: 161, last: 194, lanes: [1] },
  { first: 269, last: 288, lanes: [0, 2] },
  { first: 292, last: 325, lanes: [1] },
  { first: 411, last: 429, lanes: [0, 2] },
  { first: 434, last: 467, lanes: [1] },
];

function isStairLaneBlocked(step: number, lane: number) {
  return stairObstacles.some(({ first, last, lanes }) =>
    step >= first && step <= last && lanes.includes(lane)
  );
}

function createStairGame(canvas: HTMLCanvasElement, status: HTMLElement, staminaBar: HTMLProgressElement) {
  const drawing = canvas.getContext("2d");
  if (!drawing) {
    throw new Error("The stair game needs a 2D canvas");
  }

  const stepHeight = 27;
  const loadAsset = (name: string) => {
    const image = new Image();
    image.onload = () => draw(renderedProgress);
    image.src = `assets/stairs/${name}.png`;
    return image;
  };
  const straight = loadAsset("cascade-straight");
  const centerBlock = loadAsset("cascade-center-block");
  const flowerbed = loadAsset("flowerbed");
  const couple = loadAsset("couple-climbing");
  const juice = loadAsset("pomegranate-juice");
  const ready = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0;
  const maxStamina = 100;
  const pickupInterval = 20;
  const collectedPickups = new Set<number>();
  const pickupLanes = new Map<number, number>();
  let hoverTime = 0;
  let stamina = maxStamina;
  let lane = 1;
  let landed = 0;
  let jumpTime = 0;
  let lastFrame: number | undefined;
  let pendingFrame: number | undefined;
  let jumping = false;
  let paused = false;
  let finish: ((won: boolean) => void) | undefined;
  let pointerStart: { id: number; x: number; y: number } | undefined;
  let suppressClick = false;
  let renderedProgress = 0;

  const pickupLane = (step: number) => {
    if (step <= 0 || step >= stairCount || step % pickupInterval !== 0) return undefined;
    if (!pickupLanes.has(step)) {
      const freeLanes = [1, 2, 0].filter(candidate => !isStairLaneBlocked(step, candidate));
      pickupLanes.set(step, freeLanes[Math.floor(Math.random() * freeLanes.length)]!);
    }
    return pickupLanes.get(step);
  };

  const draw = (progress: number) => {
    renderedProgress = progress;
    const { width, height } = canvas;
    const laneWidth = width / 3;
    // Stair tread edges in the rendered source crop (x=90, width=334).
    // Center the side routes between the planted border and central block.
    const laneX = (route: number) => {
      if (route === 0) return (width * (136 - 90) / 334 + laneWidth) / 2;
      if (route === 2) return (2 * laneWidth + width * (374 - 90) / 334) / 2;
      return width / 2;
    };
    const playerStepY = height * 0.62;
    const cameraY = playerStepY + (landed + progress) * stepHeight;
    drawing.imageSmoothingEnabled = false;
    drawing.fillStyle = "#d6c4a5";
    drawing.fillRect(0, 0, width, height);

    const firstStep = Math.max(0, Math.floor((cameraY - height) / stepHeight));
    const lastStep = Math.min(stairCount, Math.ceil(cameraY / stepHeight));
    for (let step = firstStep; step <= lastStep; step++) {
      const y = cameraY - step * stepHeight;
      drawing.fillStyle = step === stairCount ? "#368057" : "#8395aa";
      drawing.fillRect(0, y, width, stepHeight);
      drawing.fillStyle = "#43556c";
      drawing.fillRect(0, y + stepHeight - 3, width, 3);
      drawing.fillRect(laneWidth - 1, y, 2, stepHeight);
      drawing.fillRect(2 * laneWidth - 1, y, 2, stepHeight);

      if (ready(straight)) {
        // One tread per logical step; omit the atlas margins and top wall.
        drawing.drawImage(straight, 90, 92, 334, 14, 0, Math.round(y), width, stepHeight);
      }
      const itemLane = collectedPickups.has(step) ? undefined : pickupLane(step);
      if (itemLane !== undefined) {
        const x = laneX(itemLane);
        if (ready(juice)) {
          // A small stepped circle keeps the shadow crisp at pixel scale.
          drawing.fillStyle = "rgba(55, 35, 28, 0.48)";
          const shadowY = Math.round(y + 24);
          const shadowX = Math.round(x);
          drawing.fillRect(shadowX - 5, shadowY - 7, 10, 2);
          drawing.fillRect(shadowX - 8, shadowY - 5, 16, 3);
          drawing.fillRect(shadowX - 9, shadowY - 2, 18, 4);
          drawing.fillRect(shadowX - 8, shadowY + 2, 16, 3);
          drawing.fillRect(shadowX - 5, shadowY + 5, 10, 2);
          drawing.drawImage(juice, 130, 60, 250, 390, Math.round(x - 10), Math.round(y - 11 + 3 * Math.sin(hoverTime / 350 + step)), 20, 31);
          continue;
        }
        drawing.fillStyle = "#ffdb66";
        drawing.fillRect(x - 8, y + 4, 16, 16);
        drawing.fillStyle = "#544015";
        drawing.fillRect(x - 5, y + 11, 10, 2);
        drawing.fillRect(x - 1, y + 7, 2, 10);
      }
    }
    for (const { first, last, lanes } of stairObstacles) {
      if (last < firstStep || first > lastStep) continue;
      for (const blockedLane of lanes) {
        const x = blockedLane * laneWidth;
        const top = cameraY - last * stepHeight;
        const blockHeight = (last - first + 1) * stepHeight;
        drawing.fillStyle = blockedLane === 1 ? "#bdab8c" : "#3b5725";
        drawing.fillRect(x, top, laneWidth, blockHeight);
        const image = blockedLane === 1 ? centerBlock : flowerbed;
        if (ready(image)) {
          // Repeat bounded architectural modules, rather than stretching one
          // small sprite across thirty steps. Art stays inside collision lanes.
          const moduleHeight = blockedLane === 1 ? laneWidth * 2 : laneWidth * 0.62;
          for (let offset = 0; offset < blockHeight; offset += moduleHeight) {
            const h = Math.min(moduleHeight, blockHeight - offset);
            if (top + offset > height || top + offset + h < 0) continue;
            const sx = blockedLane === 1 ? 150 : 80;
            const sy = blockedLane === 1 ? 46 : 158;
            const sw = blockedLane === 1 ? 212 : 352;
            const sh = blockedLane === 1 ? 430 : 216;
            drawing.drawImage(image, sx, sy, sw, sh * h / moduleHeight,
              Math.round(x), Math.round(top + offset), Math.ceil(laneWidth), Math.ceil(h));
          }
        }
      }
    }
    const jumpHeight = 36 * Math.sin(Math.PI * progress);
    const pairWidth = Math.min(58, laneWidth * 0.8);
    const pairHeight = pairWidth * 450 / 290;
    const laneCenter = laneX(lane);
    const pairX = laneCenter - pairWidth / 2;
    const pairY = playerStepY + stepHeight * 1.75 - pairHeight - jumpHeight;
    if (ready(couple)) {
      drawing.drawImage(couple, 110, 24, 290, 450,
        Math.round(pairX), Math.round(pairY), Math.round(pairWidth), Math.round(pairHeight));
    } else {
      drawing.fillStyle = "#6544a5";
      drawing.fillRect(pairX, pairY, pairWidth / 2, pairHeight);
    }
  };

  const resize = () => {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    const width = Math.max(1, Math.round(canvas.height * canvas.clientWidth / canvas.clientHeight));
    if (canvas.width !== width) {
      canvas.width = width;
      draw(renderedProgress);
    }
  };

  new ResizeObserver(resize).observe(canvas);

  const showProgress = () => {
    status.textContent = `${landed} / ${stairCount}`;
    staminaBar.value = stamina;
  };

  const showBlocked = () => {
    status.textContent = `${landed} / ${stairCount} · Дорожка перекрыта`;
  };

  const collectPickup = () => {
    if (collectedPickups.has(landed) || pickupLane(landed) !== lane) return;
    collectedPickups.add(landed);
    stamina = Math.min(maxStamina, stamina + 25);
  };

  const frame = (timestamp: number) => {
    pendingFrame = undefined;
    const elapsed = Math.min(timestamp - (lastFrame ?? timestamp), 50);
    hoverTime += elapsed;
    lastFrame = timestamp;
    if (!jumping) {
      draw(0);
      pendingFrame = requestAnimationFrame(frame);
      return;
    }
    jumpTime += elapsed;
    const duration = 125;
    if (jumpTime < duration) {
      draw(jumpTime / duration);
      pendingFrame = requestAnimationFrame(frame);
      return;
    }

    landed++;
    jumping = false;
    stamina--;
    collectPickup();
    showProgress();
    draw(0);
    jumpTime = 0;
    lastFrame = undefined;
    const won = landed === stairCount;
    if (won || stamina === 0) {
      const onFinish = finish;
      finish = undefined;
      if (!won) status.textContent += " · Выносливость закончилась";
      onFinish?.(won);
    } else {
      pendingFrame = requestAnimationFrame(frame);
    }
  };

  const jump = () => {
    if (!finish || paused || jumping) return;
    if (isStairLaneBlocked(landed + 1, lane)) {
      showBlocked();
      return;
    }
    jumping = true;
    lastFrame = undefined;
    if (pendingFrame === undefined) pendingFrame = requestAnimationFrame(frame);
  };

  canvas.addEventListener("pointerdown", (event) => {
    if (!finish || paused || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener("pointerup", (event) => {
    if (!pointerStart || pointerStart.id !== event.pointerId) return;
    const dx = event.clientX - pointerStart.x;
    const dy = event.clientY - pointerStart.y;
    pointerStart = undefined;
    suppressClick = Math.max(Math.abs(dx), Math.abs(dy)) >= 24;
    if (finish && Math.abs(dx) >= 24 && Math.abs(dx) > Math.abs(dy)) {
      const nextLane = Math.max(0, Math.min(2, lane + Math.sign(dx)));
      if (isStairLaneBlocked(landed, nextLane) ||
          (jumping && isStairLaneBlocked(landed + 1, nextLane))) {
        showBlocked();
        return;
      }
      lane = nextLane;
      if (!jumping) collectPickup();
      showProgress();
      if (!jumping) draw(0);
    }
  });

  canvas.addEventListener("pointercancel", () => {
    pointerStart = undefined;
  });

  canvas.addEventListener("click", () => {
    if (!suppressClick) jump();
    suppressClick = false;
  });

  canvas.addEventListener("keydown", (event) => {
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      if (!event.repeat) jump();
    }
  });

  return {
    start(onFinish: (won: boolean) => void) {
      if (pendingFrame !== undefined) cancelAnimationFrame(pendingFrame);
      pickupLanes.clear();
      hoverTime = 0;
      collectedPickups.clear();
      stamina = maxStamina;
      lane = 1;
      pointerStart = undefined;
      suppressClick = false;
      landed = 0;
      jumpTime = 0;
      jumping = false;
      paused = false;
      lastFrame = undefined;
      finish = onFinish;
      canvas.hidden = false;
      showProgress();
      resize();
      draw(0);
      pendingFrame = requestAnimationFrame(frame);
    },
    setPaused(next: boolean) {
      if (!finish || paused === next) return;
      paused = next;
      if (paused) {
        if (pendingFrame !== undefined) cancelAnimationFrame(pendingFrame);
        pendingFrame = undefined;
        lastFrame = undefined;
        pointerStart = undefined;
        suppressClick = true;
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
