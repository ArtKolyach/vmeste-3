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
  const terraceFloor = loadAsset("cascade-terrace-floor");
  const summit = loadAsset("cascade-summit-overhead");
  const flowerbed = loadAsset("flowerbed");
  const couple = loadAsset("couple-climbing");
  const juice = loadAsset("pomegranate-juice");
  const tumblingDogs = loadAsset("tumbling-dogs");
  const ready = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0;
  const maxStamina = 100;
  const pickupInterval = 20;
  const collectedPickups = new Set<number>();
  const pickupLanes = new Map<number, number>();
  let hoverTime = 0;
  let projectileClock = 0;
  let hitFlashRemaining = 0;
  let projectiles: { lane: number; step: number; hit: boolean }[] = [];
  const projectileSpawnPadding = 48;
  const projectileMargin = 12;
  const projectileInterval = () => {
    const section = stairObstacles.filter(block => block.lanes.length === 1 && block.last < landed).length;
    return Math.max(1800, 5000 - section * 800);
  };
  const projectileSize = 48;
  const projectileBounce = 12;
  const projectileTopExtent = Math.ceil(projectileSize / Math.SQRT2) + projectileBounce;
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
    drawing.fillStyle = "#8fc9ed";
    drawing.fillRect(0, 0, width, height);

    const summitY = Math.round(cameraY - stairCount * stepHeight);
    if (summitY > 0 && ready(summit)) {
      // Cover the entire summit reveal at the final camera position.
      // Keep a fixed scale throughout the approach and preserve aspect ratio.
      const scale = Math.max(width / summit.naturalWidth,
        Math.ceil(playerStepY) / summit.naturalHeight);
      const sceneWidth = Math.ceil(summit.naturalWidth * scale);
      const sceneHeight = Math.ceil(summit.naturalHeight * scale);
      drawing.drawImage(summit, Math.round((width - sceneWidth) / 2),
        summitY - sceneHeight, sceneWidth, sceneHeight);
    }

    // The lower landing starts immediately below step zero and scrolls
    // with the route.
    const landingY = Math.round(cameraY + stepHeight);
    if (landingY < height) {
      drawing.fillStyle = "#d6c4a5";
      drawing.fillRect(0, landingY, width, height - landingY);
      if (ready(terraceFloor)) {
        const tileSize = Math.max(1, Math.round(laneWidth));
        for (let y = landingY; y < height; y += tileSize) {
          for (let x = 0; x < width; x += tileSize) {
            drawing.drawImage(terraceFloor, x, y, tileSize, tileSize);
          }
        }
      }
    }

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
        if (blockedLane === 1) {
          if (ready(terraceFloor)) {
            for (let offset = 0; offset < blockHeight; offset += laneWidth) {
              const h = Math.min(laneWidth, blockHeight - offset);
              if (top + offset > height || top + offset + h < 0) continue;
              drawing.drawImage(terraceFloor, 0, 0, terraceFloor.naturalWidth,
                terraceFloor.naturalHeight * h / laneWidth,
                Math.round(x), Math.round(top + offset), Math.ceil(laneWidth), Math.ceil(h));
            }
          }
          const fountainHeight = Math.min(blockHeight, laneWidth * 2);
          const fountainY = top + blockHeight - fountainHeight;
          if (ready(centerBlock) && fountainY < height && fountainY + fountainHeight > 0) {
            drawing.drawImage(centerBlock, 150, 46, 212, 430,
              Math.round(x), Math.round(fountainY), Math.ceil(laneWidth), Math.round(fountainHeight));
          }
          // Continuous pixel-stone edging joins the terrace to the fountain
          // and separates the entire central block from both stair flights.
          const edge = Math.max(2, Math.round(laneWidth * 4 / 212));
          const left = Math.round(x);
          const right = Math.round(x + laneWidth);
          const blockTop = Math.round(top);
          const borderHeight = Math.ceil(blockHeight);
          drawing.fillStyle = "#554332";
          drawing.fillRect(left, blockTop, edge, borderHeight);
          drawing.fillRect(right - edge, blockTop, edge, borderHeight);
          drawing.fillStyle = "#f2d4ae";
          drawing.fillRect(left + edge, blockTop, edge * 2, borderHeight);
          drawing.fillRect(right - edge * 3, blockTop, edge * 2, borderHeight);
          drawing.fillStyle = "#ae8865";
          drawing.fillRect(left + edge * 3, blockTop, edge, borderHeight);
          drawing.fillRect(right - edge * 4, blockTop, edge, borderHeight);
          // Close only the uphill end, without adding seams between floor tiles.
          drawing.fillStyle = "#554332";
          drawing.fillRect(left, blockTop, right - left, edge);
          drawing.fillStyle = "#f2d4ae";
          drawing.fillRect(left + edge, blockTop + edge, right - left - edge * 2, edge * 2);
          drawing.fillStyle = "#ae8865";
          drawing.fillRect(left + edge, blockTop + edge * 3, right - left - edge * 2, edge);
          // Inset shadows sit inside the coping: discrete bands preserve
          // the pixel-art style and make the terrace read as recessed.
          const inset = edge * 4;
          const innerLeft = left + inset;
          const innerRight = right - inset;
          const innerTop = blockTop + inset;
          const innerBottom = blockTop + borderHeight;
          const shades = ["rgba(48, 31, 24, 0.32)", "rgba(48, 31, 24, 0.18)", "rgba(48, 31, 24, 0.08)"];
          const innerHeight = innerBottom - innerTop;
          const rowHeight = edge * 2;
          for (let row = 0; row < innerHeight; row += rowHeight) {
            const rowY = innerTop + row;
            const h = Math.min(rowHeight, innerHeight - row);
            if (rowY > height || rowY + h < 0) continue;
            // Local block height, not screen position: narrow at the entrance,
            // progressively deeper toward the uphill end.
            const uphill = 1 - row / innerHeight;
            const thickness = edge * (1 + Math.floor(uphill * 3));
            for (let band = 0; band < shades.length; band++) {
              const offset = band * thickness;
              drawing.fillStyle = shades[band]!;
              // Top and side shadows share bands without double-dark corners.
              if (row < edge * 4 * shades.length) {
                const topBand = Math.floor(row / (edge * 4));
                if (band > topBand) continue;
                if (band === topBand) {
                  drawing.fillRect(innerLeft + offset, rowY,
                    innerRight - innerLeft - offset * 2, h);
                  continue;
                }
              }
              drawing.fillRect(innerLeft + offset, rowY, thickness, h);
              drawing.fillRect(innerRight - offset - thickness, rowY, thickness, h);
            }
          }
          continue;
        }
        const image = flowerbed;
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
    for (const projectile of projectiles) {
      const px = Math.round(laneX(projectile.lane));
      const py = Math.round(cameraY - projectile.step * stepHeight);
      // The ground position keeps moving downhill while the sprite bounces
      // above it. One hop spans two steps.
      const bouncePosition = projectile.step / 2;
      const bouncePhase = bouncePosition - Math.floor(bouncePosition);
      const bounce = Math.sin(Math.PI * bouncePhase);
      const bounceHeight = Math.round(projectileBounce * bounce);
      const shadowWidth = Math.round(22 - 6 * bounce);
      const shadowX = Math.round(px - shadowWidth / 2);
      const shadowY = py + 13;
      drawing.fillStyle = `rgba(48, 31, 24, ${0.36 - 0.14 * bounce})`;
      drawing.fillRect(shadowX + 3, shadowY - 3, shadowWidth - 6, 2);
      drawing.fillRect(shadowX, shadowY - 1, shadowWidth, 4);
      drawing.fillRect(shadowX + 3, shadowY + 3, shadowWidth - 6, 2);
      if (ready(tumblingDogs)) {
        drawing.save();
        drawing.translate(px, py - bounceHeight);
        drawing.rotate(hoverTime / 240);
        drawing.drawImage(tumblingDogs, -projectileSize / 2, -projectileSize / 2,
          projectileSize, projectileSize);
        drawing.restore();
      } else {
        drawing.fillStyle = "#543e36";
        drawing.fillRect(px - 7, py - 5, 14, 10);
        drawing.fillRect(px - 5, py - 7, 10, 14);
        drawing.fillStyle = "#aa8770";
        drawing.fillRect(px - 4, py - 4, 8, 7);
        drawing.fillStyle = "#e2c3a0";
        drawing.fillRect(px - 3, py - 4, 4, 3);
      }
    }
    const jumpHeight = 18 * Math.sin(Math.PI * progress);
    const pairWidth = Math.min(58, laneWidth * 0.8);
    const pairHeight = pairWidth * 450 / 290;
    const laneCenter = laneX(lane);
    const pairX = laneCenter - pairWidth / 2;
    const pairY = playerStepY + stepHeight * 1.75 - pairHeight - jumpHeight;
    drawing.save();
    if (hitFlashRemaining > 0 && Math.floor(hitFlashRemaining / 90) % 2 === 0) {
      drawing.globalAlpha = 0.3;
    }
    if (ready(couple)) {
      drawing.drawImage(couple, 110, 24, 290, 450,
        Math.round(pairX), Math.round(pairY), Math.round(pairWidth), Math.round(pairHeight));
    } else {
      drawing.fillStyle = "#6544a5";
      drawing.fillRect(pairX, pairY, pairWidth / 2, pairHeight);
    }
    drawing.restore();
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

  const updateProjectiles = (elapsed: number) => {
    const open = landed > 0 && [0, 1, 2].every(route => !isStairLaneBlocked(landed, route));
    const nextBlock = stairObstacles.find(block => block.first > landed)?.first ?? stairCount;
    const progress = jumping ? Math.min(1, jumpTime / 125) : 0;
    const playerStep = landed + progress;
    if (!open || nextBlock - landed <= projectileMargin) {
      projectileClock = 0;
    } else {
      projectileClock += elapsed;
      if (projectileClock >= projectileInterval()) {
        projectileClock = 0;
        const spawnStep = playerStep + (canvas.height * 0.62 + projectileSpawnPadding) / stepHeight;
        projectiles.push({ lane: Math.floor(Math.random() * 3), step: spawnStep, hit: false });
      }
    }
    projectiles = projectiles.filter(projectile => {
      const previous = projectile.step;
      projectile.step -= elapsed * 0.005;
      // Swept collision also catches a player moving uphill through the dog.
      if (!projectile.hit && projectile.lane === lane && previous >= playerStep - 1 &&
          projectile.step <= playerStep + 0.5) {
        projectile.hit = true;
        stamina = Math.max(0, stamina - maxStamina * 0.25);
        hitFlashRemaining = 720;
        showProgress();
      }
      const groundY = canvas.height * 0.62 + (playerStep - projectile.step) * stepHeight;
      return Math.round(groundY) - projectileTopExtent < canvas.height;
    });
  };

  const frame = (timestamp: number) => {
    pendingFrame = undefined;
    const elapsed = Math.min(timestamp - (lastFrame ?? timestamp), 50);
    hoverTime += elapsed;
    hitFlashRemaining = Math.max(0, hitFlashRemaining - elapsed);
    lastFrame = timestamp;
    updateProjectiles(elapsed);
    if (stamina === 0) {
      const onFinish = finish;
      finish = undefined;
      jumping = false;
      draw(renderedProgress);
      status.textContent += " · Выносливость закончилась";
      onFinish?.(false);
      return;
    }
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
    if (finish && !paused && Math.abs(dx) >= 24 && Math.abs(dx) > Math.abs(dy)) {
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
    start(onFinish: (won: boolean) => void, startStep = 0) {
      if (pendingFrame !== undefined) cancelAnimationFrame(pendingFrame);
      pickupLanes.clear();
      hoverTime = 0;
      hitFlashRemaining = 0;
      projectileClock = 0;
      projectiles = [];
      collectedPickups.clear();
      stamina = maxStamina;
      lane = 1;
      pointerStart = undefined;
      suppressClick = false;
      landed = Math.max(0, Math.min(stairCount - 1, Math.floor(startStep)));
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
        suppressClick = false;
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
