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

  const { width, height } = canvas;
  const paddleWidth = 84;
  const paddleHeight = 12;
  const ballRadius = 6;
  const paddleRows = [46, height - 46 - paddleHeight];
  const paddleColors = ["#53d7ff", "#ffb95e"];
  const controls = [["KeyA", "KeyD"], ["ArrowLeft", "ArrowRight"]];
  const paddles = [width / 2, width / 2];
  const scores = [0, 0];
  const fingers = new Map<number, number>();
  const keys = new Set<string>();
  let ballX = width / 2;
  let ballY = height / 2;
  let velocityX = 0;
  let velocityY = 0;
  let serveDelay = 0;
  let lastFrame: number | undefined;
  let pendingFrame: number | undefined;
  let finish: (() => void) | undefined;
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
    for (const [player, y] of paddleRows.entries()) {
      drawing.fillStyle = paddleColors[player];
      drawing.fillRect(paddles[player] - paddleWidth / 2, y, paddleWidth, paddleHeight);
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
    ballX = width / 2;
    ballY = height / 2;
    velocityX = (scores[0] + scores[1]) % 2 === 0 ? 135 : -135;
    velocityY = toward === 0 ? -270 : 270;
    serveDelay = 0.65;
  };

  const scoreText = () => `Верхний ${scores[0]} : ${scores[1]} Нижний`;

  const scorePoint = (player: number) => {
    scores[player]++;
    if (scores[player] === pongWinningScore) {
      const winner = player === 0 ? "Верхний" : "Нижний";
      status.textContent = `${winner} игрок победил · ${scoreText()}`;
      const onFinish = finish;
      finish = undefined;
      fingers.clear();
      keys.clear();
      onFinish?.();
      return;
    }
    status.textContent = scoreText();
    serve(1 - player);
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
        const speed = Math.min(560, Math.hypot(velocityX, velocityY) * 1.06);
        const angle = offset * (Math.PI / 3);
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
    if (!finish || paused || event.button !== 0) return;
    const bounds = canvas.getBoundingClientRect();
    const player = event.clientY - bounds.top < bounds.height / 2 ? 0 : 1;
    if ([...fingers.values()].includes(player)) return;
    fingers.set(event.pointerId, player);
    canvas.setPointerCapture(event.pointerId);
    moveFinger(event, player);
  });

  canvas.addEventListener("pointermove", (event) => {
    const player = fingers.get(event.pointerId);
    if (player !== undefined) moveFinger(event, player);
  });

  const releaseFinger = (event: PointerEvent) => fingers.delete(event.pointerId);
  canvas.addEventListener("pointerup", releaseFinger);
  canvas.addEventListener("pointercancel", releaseFinger);
  canvas.addEventListener("lostpointercapture", releaseFinger);

  canvas.addEventListener("keydown", (event) => {
    if (!finish || paused || !controls.some((pair) => pair.includes(event.code))) return;
    event.preventDefault();
    keys.add(event.code);
  });
  canvas.addEventListener("keyup", (event) => keys.delete(event.code));
  canvas.addEventListener("blur", () => keys.clear());

  return {
    start(onFinish: () => void) {
      paddles.fill(width / 2);
      scores.fill(0);
      lastFrame = undefined;
      paused = false;
      finish = onFinish;
      serve(1);
      status.textContent = scoreText();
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
      clearFrame();
      finish = undefined;
    },
  };
}
