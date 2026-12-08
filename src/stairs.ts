const stairCount = 572;

function createStairGame(canvas: HTMLCanvasElement, status: HTMLElement) {
  const drawing = canvas.getContext("2d");
  if (!drawing) {
    throw new Error("The stair game needs a 2D canvas");
  }

  const stepWidth = 42;
  const stepHeight = 27;
  const playerSize = 20;
  let landed = 0;
  let target = 0;
  let jumpTime = 0;
  let lastFrame: number | undefined;
  let pendingFrame: number | undefined;
  let finish: (() => void) | undefined;

  const draw = (progress: number) => {
    const { width, height } = canvas;
    const position = landed + progress;
    const cameraX = width * 0.46 - position * stepWidth;
    const cameraY = height * 0.62 + position * stepHeight;
    drawing.fillStyle = "#edf3f9";
    drawing.fillRect(0, 0, width, height);

    const firstStep = Math.max(0, Math.floor(-cameraX / stepWidth));
    const lastStep = Math.min(stairCount, Math.floor((width - cameraX) / stepWidth));
    for (let step = firstStep; step <= lastStep; step++) {
      const x = cameraX + step * stepWidth;
      const y = cameraY - step * stepHeight;
      drawing.fillStyle = step === stairCount ? "#368057" : "#8395aa";
      drawing.fillRect(x, y, stepWidth, height - y);
      drawing.fillStyle = "#43556c";
      drawing.fillRect(x, y, stepWidth, 3);
    }
    const jumpHeight = 36 * Math.sin(Math.PI * progress);
    drawing.fillStyle = "#6544a5";
    drawing.fillRect(
      width * 0.46 + (stepWidth - playerSize) / 2,
      height * 0.62 - playerSize - jumpHeight,
      playerSize,
      playerSize,
    );
  };

  const showProgress = () => {
    status.textContent = `${landed} / ${stairCount}`;
  };

  const frame = (timestamp: number) => {
    pendingFrame = undefined;
    jumpTime += Math.min(timestamp - (lastFrame ?? timestamp), 50);
    lastFrame = timestamp;
    const duration = Math.max(48, 125 - (target - landed - 1) * 12);
    if (jumpTime < duration) {
      draw(jumpTime / duration);
      pendingFrame = requestAnimationFrame(frame);
      return;
    }

    landed++;
    showProgress();
    draw(0);
    jumpTime = 0;
    if (landed < target) {
      pendingFrame = requestAnimationFrame(frame);
      return;
    }
    lastFrame = undefined;
    if (landed === stairCount) {
      const onFinish = finish;
      finish = undefined;
      onFinish?.();
    }
  };

  const jump = () => {
    if (!finish || target === stairCount) return;
    const wasIdle = target === landed;
    target++;
    if (wasIdle) pendingFrame = requestAnimationFrame(frame);
  };

  canvas.addEventListener("click", jump);

  return {
    start(onFinish: () => void) {
      landed = 0;
      target = 0;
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
