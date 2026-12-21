const pongWinningScore = 5;

function createPongGame(canvas: HTMLCanvasElement, status: HTMLElement) {
  const drawing = canvas.getContext("2d");
  if (!drawing) throw new Error("Pong needs a 2D canvas");
  drawing.imageSmoothingEnabled = false;
  canvas.style.imageRendering = "pixelated";

  const courtImage = new Image();
  courtImage.src = new URL("assets/pong/padel-court.png", document.baseURI).href;
  const ballImage = new Image();
  ballImage.src = new URL("assets/pong/padel-ball.png", document.baseURI).href;

  const playerImages = ["boy", "girl"].map((character) => {
    const image = new Image();
    image.src = new URL(`assets/characters/${character}/default/pong-idle-overhead.png`, document.baseURI).href;
    return image;
  });

  const hitImages = ["boy", "girl"].map((character) => {
    const image = new Image();
    image.src = new URL(`assets/characters/${character}/default/pong-hit-overhead.png`, document.baseURI).href;
    return image;
  });
  const hitRemaining = [0, 0];

  const { width, height } = canvas;
  const paddleWidth = 84;
  const paddleHeight = 12;
  const ballRadius = 6;
  const paddleRows = [64, height - 64 - paddleHeight];
  const spriteReferenceHeight = 58;
  const paddleColors = ["#713e77", "#fc7109"];
  const controls = [["KeyA", "KeyD"], ["ArrowLeft", "ArrowRight"]];
  const paddles = [width / 2, width / 2];
  const scores = [0, 0];
  let rallyHits = 0;
  const fingers = new Map<number, number>();
  const keys = new Set<string>();
  let ballX = width / 2;
  let ballY = height / 2;
  let velocityX = 0;
  let velocityY = 0;
  let serveDelay = 0;
  let scoreTime = 0;
  let roundDelay = 0;
  const upperScore = document.getElementById("pong-score-top");
  const hideScore = () => {
    status.textContent = "";
    if (upperScore) upperScore.textContent = "";
  };
  let waitingForServe = false;
  let nextServe = 1;
  let matchWon = false;
  let lastFrame: number | undefined;
  let pendingFrame: number | undefined;
  let finish: ((winner: number) => void) | undefined;
  let paused = false;

  const clearFrame = () => {
    if (pendingFrame !== undefined) cancelAnimationFrame(pendingFrame);
    pendingFrame = undefined;
    lastFrame = undefined;
    fingers.clear();
    keys.clear();
  };

  const setPaddle = (player: number, x: number) => {
    paddles[player] = Math.max(paddleWidth / 2, Math.min(width - paddleWidth / 2, x));
  };

  const draw = () => {
    drawing.fillStyle = "#17243b";
    drawing.fillRect(0, 0, width, height);
    if (courtImage.complete && courtImage.naturalWidth > 0) {
      drawing.drawImage(courtImage, 0, 0, width, height);
    } else {
      drawing.fillStyle = "#61718d";
      for (let x = 0; x < width; x += 20) drawing.fillRect(x, height / 2 - 1, 10, 2);
    }
    if (rallyHits >= 5) {
      drawing.save();
      drawing.font = '96px "GamePixel", monospace';
      drawing.textAlign = "center";
      drawing.textBaseline = "middle";
      drawing.fillStyle = "rgba(255, 255, 255, 0.15)";
      drawing.fillText(String(rallyHits), width / 2, height / 2, width - 32);
      drawing.restore();
    }
    for (const [player, y] of paddleRows.entries()) {
      const image = playerImages[player];
      if (image.complete && image.naturalWidth > 0) {
        drawing.save();
        // Both source sprites face north; the upper player faces the lower one.
        drawing.translate(Math.round(paddles[player]), player === 0 ? y + paddleHeight : y);
        if (player === 0) drawing.rotate(Math.PI);
        // Visible bounds measured from the 1254px source assets (alpha > 128).
        // Re-measure these bounds when replacing a character sprite.
        const bounds = player === 0
          ? { x: 272, y: 315, width: 811, height: 858 }
          : { x: 281, y: 318, width: 803, height: 855 };
        const sourceX = image.naturalWidth * bounds.x / 1254;
        const sourceY = image.naturalHeight * bounds.y / 1254;
        const sourceWidth = image.naturalWidth * bounds.width / 1254;
        const sourceHeight = image.naturalHeight * bounds.height / 1254;
        // Keep the previous scale while anchoring visible pixels to the hit line.
        const scale = spriteReferenceHeight / (image.naturalHeight * 0.78);
        const spriteWidth = sourceWidth * scale;
        const spriteHeight = sourceHeight * scale;
        // Her racket starts below her head; align it with the hit line.
        const spriteOffsetY = player === 1 ? -7 : 0;
        const hitImage = hitImages[player];
        if (hitRemaining[player] > 0 && hitImage.complete && hitImage.naturalWidth > 0) {
          // Align the head with idle in 1254px reference coordinates. Do not
          // fit the wider swing/trail into the idle bounds: that shrinks the body.
          const alignment = player === 0 ? { x: 35, y: 5 } : { x: 35, y: 20 };
          const referenceScale = spriteReferenceHeight / (1254 * 0.78);
          const hitHeight = 1254 * referenceScale;
          const hitWidth = hitHeight * hitImage.naturalWidth / hitImage.naturalHeight;
          drawing.drawImage(hitImage,
            (alignment.x - bounds.x - bounds.width / 2) * referenceScale,
            spriteOffsetY + (alignment.y - bounds.y) * referenceScale,
            hitWidth, hitHeight);
        } else {
          drawing.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight,
            -spriteWidth / 2, spriteOffsetY, spriteWidth, spriteHeight);
        }
        drawing.restore();
      } else {
        drawing.fillStyle = paddleColors[player];
        drawing.fillRect(paddles[player] - paddleWidth / 2, y, paddleWidth, paddleHeight);
      }
    }
    if (ballImage.complete && ballImage.naturalWidth > 0) {
      drawing.drawImage(ballImage, ballX - ballRadius, ballY - ballRadius, ballRadius * 2, ballRadius * 2);
    } else {
      drawing.fillStyle = "#dfff32";
      drawing.beginPath();
      drawing.arc(ballX, ballY, ballRadius, 0, Math.PI * 2);
      drawing.fill();
    }
  };

  const serve = (toward: number) => {
    hitRemaining.fill(0);
    ballX = width / 2;
    ballY = height / 2;
    velocityX = (scores[0] + scores[1]) % 2 === 0 ? 135 : -135;
    velocityY = toward === 0 ? -270 : 270;
    serveDelay = 0.65;
  };

  const renderScore = () => {
    for (const target of [status, upperScore]) {
      if (!target) continue;
      target.textContent = "";
      const upper = document.createElement("span");
      upper.style.color = paddleColors[0];
      upper.textContent = String(scores[0]);
      const lower = document.createElement("span");
      lower.style.color = paddleColors[1];
      lower.textContent = String(scores[1]);
      target.append(upper, " : ", lower);
    }
  };

  const scorePoint = (player: number) => {
    rallyHits = 0;
    scores[player]++;
    renderScore();
    scoreTime = 1;
    roundDelay = 0.5;
    waitingForServe = true;
    nextServe = 1 - player;
    matchWon = scores[player] === pongWinningScore;
    // Keep held pointers bound to their players across the score pause.
    if (matchWon) {
      fingers.clear();
      keys.clear();
    }
  };

  const updateBall = (seconds: number) => {
    const previousX = ballX;
    const previousY = ballY;
    ballX += velocityX * seconds;
    ballY += velocityY * seconds;
    if (ballX < ballRadius || ballX > width - ballRadius) {
      const wall = ballX < ballRadius ? ballRadius : width - ballRadius;
      ballX = 2 * wall - ballX;
      velocityX = -velocityX;
    }

    const player = velocityY < 0 ? 0 : 1;
    const direction = Math.sign(velocityY);
    const collisionY = player === 0 ? paddleRows[0] + paddleHeight + ballRadius : paddleRows[1] - ballRadius;
    if ((previousY - collisionY) * direction <= 0 && (ballY - collisionY) * direction > 0) {
      const fraction = (collisionY - previousY) / (ballY - previousY);
      const contactX = previousX + (ballX - previousX) * fraction;
      const offset = (contactX - paddles[player]) / (paddleWidth / 2 + ballRadius);
      if (Math.abs(offset) <= 1) {
        rallyHits++;
        const speed = Math.min(560, Math.hypot(velocityX, velocityY) * 1.06);
        const angle = offset * (Math.PI / 3);
        hitRemaining[player] = 0.18;
        ballY = collisionY;
        velocityX = Math.sin(angle) * speed;
        velocityY = -direction * Math.cos(angle) * speed;
      }
    }

    if (ballY < -ballRadius) scorePoint(1);
    else if (ballY > height + ballRadius) scorePoint(0);
  };

  const frame = (timestamp: number) => {
    pendingFrame = undefined;
    const seconds = Math.min((timestamp - (lastFrame ?? timestamp)) / 1000, 0.04);
    lastFrame = timestamp;
    if (waitingForServe) {
      if (scoreTime > 0) {
        scoreTime = Math.max(0, scoreTime - seconds);
        if (scoreTime === 0) {
          hideScore();
          if (matchWon) {
            const onFinish = finish;
            finish = undefined;
            onFinish?.(scores.indexOf(pongWinningScore));
          }
        }
      } else if (!matchWon) {
        roundDelay = Math.max(0, roundDelay - seconds);
        if (roundDelay === 0) {
          waitingForServe = false;
          serve(nextServe);
          serveDelay = 0;
        }
      }
      draw();
      if (finish) pendingFrame = requestAnimationFrame(frame);
      return;
    }
    for (let player = 0; player < hitRemaining.length; player++) {
      hitRemaining[player] = Math.max(0, hitRemaining[player] - seconds);
    }
    for (const [player, [left, right]] of controls.entries()) {
      const direction = Number(keys.has(right)) - Number(keys.has(left));
      if (direction) setPaddle(player, paddles[player] + direction * 420 * seconds);
    }
    if (serveDelay > 0) serveDelay -= seconds;
    else updateBall(seconds);
    draw();
    if (finish) pendingFrame = requestAnimationFrame(frame);
  };

  const moveFinger = (event: PointerEvent, player: number) => {
    const bounds = canvas.getBoundingClientRect();
    setPaddle(player, (event.clientX - bounds.left) * width / bounds.width);
  };



  canvas.addEventListener("pointerdown", (event) => {
    if (!finish || paused || matchWon || event.button !== 0) return;
    const bounds = canvas.getBoundingClientRect();
    const player = event.clientY - bounds.top < bounds.height / 2 ? 0 : 1;
    if ([...fingers.values()].includes(player)) return;
    fingers.set(event.pointerId, player);
    canvas.setPointerCapture(event.pointerId);
    moveFinger(event, player);
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!finish || paused || matchWon) return;
    const player = fingers.get(event.pointerId);
    if (player !== undefined) moveFinger(event, player);
  });

  const releaseFinger = (event: PointerEvent) => fingers.delete(event.pointerId);
  canvas.addEventListener("pointerup", releaseFinger);
  canvas.addEventListener("pointercancel", releaseFinger);
  canvas.addEventListener("lostpointercapture", releaseFinger);

  canvas.addEventListener("keydown", (event) => {
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      return;
    }
    if (waitingForServe) return;
    if (!finish || paused || !controls.some((pair) => pair.includes(event.code))) return;
    event.preventDefault();
    keys.add(event.code);
  });
  canvas.addEventListener("keyup", (event) => keys.delete(event.code));
  canvas.addEventListener("blur", () => keys.clear());

  [courtImage, ballImage, ...playerImages, ...hitImages].forEach(image => {
    image.onload = () => { if (paused) draw(); };
  });

  return {
    start(onFinish: (winner: number) => void) {
      rallyHits = 0;
      paddles.fill(width / 2);
      scores.fill(0);
      lastFrame = undefined;
      paused = false;
      finish = onFinish;
      serve(1);
      scoreTime = 0;
      waitingForServe = false;
      matchWon = false;
      hideScore();
      roundDelay = 0;
      canvas.hidden = false;
      draw();
      canvas.focus();
      pendingFrame = requestAnimationFrame(frame);
    },
    setPaused(next: boolean) {
      if (!finish || paused === next) return;
      paused = next;
      if (paused) clearFrame();
      else pendingFrame = requestAnimationFrame(frame);
    },
    stop() {
      if (upperScore) upperScore.textContent = "";
      hitRemaining.fill(0);
      clearFrame();
      finish = undefined;
    },
  };
}
