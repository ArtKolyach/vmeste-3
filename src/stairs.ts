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
  const playerSize = 20;
  const maxStamina = 100;
  const pickupInterval = 20;
  let stamina = maxStamina;
  let lane = 1;
  let landed = 0;
  let jumpTime = 0;
  let lastFrame: number | undefined;
  let pendingFrame: number | undefined;
  let finish: ((won: boolean) => void) | undefined;
  let pointerStart: { id: number; x: number; y: number } | undefined;
  let suppressClick = false;

  const pickupLane = (step: number) => {
    if (step <= 0 || step >= stairCount || step % pickupInterval !== 0) return undefined;
    return isStairLaneBlocked(step, 1) ? 2 : 1;
  };

  const draw = (progress: number) => {
    const { width, height } = canvas;
    const stairWidth = Math.round(width * 0.78);
    const stairLeft = (width - stairWidth) / 2;
    const laneWidth = stairWidth / 3;
    const playerStepY = height * 0.62;
    const cameraY = playerStepY + (landed + progress) * stepHeight;
    drawing.fillStyle = "#edf3f9";
    drawing.fillRect(0, 0, width, height);

    const firstStep = Math.max(0, Math.floor((cameraY - height) / stepHeight));
    const lastStep = Math.min(stairCount, Math.ceil(cameraY / stepHeight));
    for (let step = firstStep; step <= lastStep; step++) {
      const y = cameraY - step * stepHeight;
      drawing.fillStyle = step === stairCount ? "#368057" : "#8395aa";
      drawing.fillRect(stairLeft, y, stairWidth, stepHeight);
      drawing.fillStyle = "#43556c";
      drawing.fillRect(stairLeft, y + stepHeight - 3, stairWidth, 3);
      drawing.fillRect(stairLeft + laneWidth - 1, y, 2, stepHeight);
      drawing.fillRect(stairLeft + 2 * laneWidth - 1, y, 2, stepHeight);

      const itemLane = step > landed ? pickupLane(step) : undefined;
      if (itemLane !== undefined) {
        const x = stairLeft + (itemLane + 0.5) * laneWidth;
        drawing.fillStyle = "#ffdb66";
        drawing.fillRect(x - 8, y + 4, 16, 16);
        drawing.fillStyle = "#544015";
        drawing.fillRect(x - 5, y + 11, 10, 2);
        drawing.fillRect(x - 1, y + 7, 2, 10);
      }
    }
    drawing.fillStyle = "#151515";
    for (const { first, last, lanes } of stairObstacles) {
      if (last < firstStep || first > lastStep) continue;
      for (const blockedLane of lanes) {
        drawing.fillRect(
          stairLeft + blockedLane * laneWidth,
          cameraY - last * stepHeight,
          laneWidth,
          (last - first + 1) * stepHeight,
        );
      }
    }
    const jumpHeight = 36 * Math.sin(Math.PI * progress);
    drawing.fillStyle = "#6544a5";
    drawing.fillRect(
      stairLeft + (lane + 0.5) * laneWidth - playerSize / 2,
      playerStepY + stepHeight * 0.75 - playerSize - jumpHeight,
      playerSize,
      playerSize,
    );
  };

  const showProgress = () => {
    status.textContent = `${landed} / ${stairCount}`;
    staminaBar.value = stamina;
  };

  const showBlocked = () => {
    status.textContent = `${landed} / ${stairCount} · Дорожка перекрыта`;
  };

  const frame = (timestamp: number) => {
    pendingFrame = undefined;
    jumpTime += Math.min(timestamp - (lastFrame ?? timestamp), 50);
    lastFrame = timestamp;
    const duration = 125;
    if (jumpTime < duration) {
      draw(jumpTime / duration);
      pendingFrame = requestAnimationFrame(frame);
      return;
    }

    landed++;
    stamina--;
    if (pickupLane(landed) === lane) stamina = Math.min(maxStamina, stamina + 25);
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
    }
  };

  const jump = () => {
    if (!finish || pendingFrame !== undefined) return;
    if (isStairLaneBlocked(landed + 1, lane)) {
      showBlocked();
      return;
    }
    pendingFrame = requestAnimationFrame(frame);
  };

  canvas.addEventListener("pointerdown", (event) => {
    if (!finish || !event.isPrimary || event.button !== 0) return;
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
          (pendingFrame !== undefined && isStairLaneBlocked(landed + 1, nextLane))) {
        showBlocked();
        return;
      }
      lane = nextLane;
      showProgress();
      if (pendingFrame === undefined) draw(0);
    }
  });

  canvas.addEventListener("pointercancel", () => {
    pointerStart = undefined;
  });

  canvas.addEventListener("click", () => {
    if (!suppressClick) jump();
    suppressClick = false;
  });

  return {
    start(onFinish: (won: boolean) => void) {
      stamina = maxStamina;
      lane = 1;
      pointerStart = undefined;
      suppressClick = false;
      landed = 0;
      jumpTime = 0;
      lastFrame = undefined;
      finish = onFinish;
      canvas.hidden = false;
      showProgress();
      draw(0);
    },
    jump,
    stop() {
      if (pendingFrame !== undefined) cancelAnimationFrame(pendingFrame);
      pendingFrame = undefined;
      finish = undefined;
    },
  };
}
