function createDuelGame(canvas: HTMLCanvasElement, status: HTMLElement) {
  const ctx = canvas.getContext("2d")!;
  const colors = ["#713e77", "#fc7109"];
  const names = ["Мальчик", "Девочка"];
  let scores = [0, 0];
  let active = false, paused = false, frame = 0, lastTime = 0;
  let winner: number | null = null;
  let finish: (winner: number) => void;
  let hearts: { player: number; age: number; lane: number; chuX: number; chuY: number }[] = [];
  const images = ["boy", "girl"].map(name => {
    const image = new Image();
    image.onload = () => { if (!canvas.hidden) draw(); };
    const pose = name === "boy" ? "duel-raised-arm-front-overhead-v3" : "duel-hand-on-hip-overhead";
    image.src = `./assets/characters/${name}/default/${pose}.png`;
    return image;
  });
  const stands = ["boy", "girl"].map(name => {
    const load = (pose: string) => {
      const image = new Image();
      image.onload = () => { if (!canvas.hidden) draw(); };
      image.src = `./assets/duel/${name}-stand-${pose}.png`;
      return image;
    };
    return {
      idle: load(name === "boy" ? "guard-front" : "back"),
      hits: [load("hit-left"), load("hit-right")],
    };
  });
  const chu = new Image();
  chu.onload = () => { if (!canvas.hidden) draw(); };
  chu.src = "./assets/duel/chu.png";
  const standY = [270, 370];
  let strikeRemaining = [0, 0];
  const heart = ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"];
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };
  function draw() {
    ctx.imageSmoothingEnabled = false;
    rect(0, 0, 360, 320, "#302539");
    rect(0, 320, 360, 320, "#3a2c28");
    for (let y = 152; y < 500; y += 32) {
      for (let x = 12; x < 360; x += 32) rect(x, y, 28, 28, "#423a47");
    }
    for (let x = 12; x < 360; x += 16) rect(x, 319, 8, 2, "#94849a");
    const drawStand = (player: number) => {
      const attack = stands[player].hits[(scores[player] + 1) % 2];
      const standPose = strikeRemaining[player] > 0 && attack.complete && attack.naturalWidth > 0
        ? attack : stands[player].idle;
      if (standPose.complete && standPose.naturalWidth > 0) {
        const lunge = Math.round(8 * Math.sin(Math.PI * strikeRemaining[player] / 160));
        ctx.save();
        ctx.translate(180, standY[player] + (player === 0 ? lunge : -lunge));
        ctx.drawImage(standPose, -48, -72, 96, 144);
        ctx.restore();
      }
    };
    ctx.textAlign = "center";
    for (let i = 0; i < 2; i++) {
      // Paint far to near: boy, boy stand, girl stand, girl.
      if (i === 1) {
        drawStand(0);
        drawStand(1);
      }
      const x = 180;
      const y = i === 0 ? 166 : 474;
      const hudY = i === 0 ? 66 : 516;
      ctx.fillStyle = "#fff3dc";
      ctx.font = "bold 28px monospace";
      ctx.fillText(`${scores[i]} / 100`, x, hudY + 36);
      rect(x - 68, hudY + 48, 136, 6, "#201c29");
      rect(x - 68, hudY + 48, Math.round(136 * scores[i] / 100), 6, colors[i]);
      rect(x - 30, y + 34, 60, 8, "#211d29");
      const image = images[i];
      if (image.complete && image.naturalWidth > 0) {
        ctx.save();
        ctx.translate(x, y);
        // Boy faces south and girl faces north: both already face each other.
        // Both standalone 48x64 poses use the full image at integer 2x scale.
        ctx.drawImage(image, -48, -64, 96, 128);
        ctx.restore();
      } else rect(x - 16, y - 24, 32, 48, colors[i]);
    }
    if (chu.complete && chu.naturalWidth > 0) {
      for (let player = 0; player < 2; player++) {
        // Limit overlapping effects while keeping them clear of faces and counters.
        const latest = hearts.filter(h => h.player === player).slice(-6);
        for (const h of latest) {
          ctx.save();
          ctx.globalAlpha = 1 - Math.max(0, Math.min(1, (h.age - 200) / 450));
          ctx.drawImage(chu, h.chuX, Math.round(h.chuY - 12 * h.age / 650), 64, 64);
          ctx.restore();
        }
      }
    }
    for (const h of hearts) {
      const t = h.age / 650;
      const x = 173 + Math.sin(t * Math.PI) * (h.lane - 1) * 24;
      const y = standY[h.player] + (standY[1 - h.player] - standY[h.player]) * t - 6;
      heart.forEach((row, iy) => [...row].forEach((pixel, ix) => {
        if (pixel === "1") rect(x + ix * 2, y + iy * 2, 2, 2, colors[h.player]);
      }));
    }
  }
  function tick(now: number) {
    frame = 0;
    if (paused || canvas.hidden) return;
    const dt = lastTime ? Math.min(now - lastTime, 50) : 0;
    lastTime = now;
    strikeRemaining = strikeRemaining.map(time => Math.max(0, time - dt));
    hearts.forEach(h => h.age += dt);
    hearts = hearts.filter(h => h.age < 650);
    draw();
    if (hearts.length) frame = requestAnimationFrame(tick);
  }
  function hit(player: number) {
    if (!active || paused || canvas.hidden) return;
    scores[player]++;
    strikeRemaining[player] = 160;
    // Sample once per hit so the word stays in place as it floats upward.
    const sideX = Math.random() < 0.5 ? 12 : 244;
    hearts.push({
      player, age: 0, lane: scores[player] % 3,
      chuX: sideX + Math.floor(Math.random() * 41),
      chuY: (player === 0 ? 140 : 380) + Math.floor(Math.random() * 81),
    });
    status.textContent = `${names[0]}: ${scores[0]} · ${names[1]}: ${scores[1]}`;
    if (scores[player] === 100) {
      active = false;
      winner = player;
      status.textContent = `${names[player]} побеждает! ${scores[0]} : ${scores[1]}`;
    }
    draw();
    if (!frame) { lastTime = 0; frame = requestAnimationFrame(tick); }
    if (winner !== null) finish(winner);
  }
  canvas.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    const bounds = canvas.getBoundingClientRect();
    hit(event.clientY < bounds.top + bounds.height / 2 ? 0 : 1);
  });
  canvas.addEventListener("keydown", event => {
    const player = event.code === "KeyA" ? 0 : event.code === "KeyL" ? 1 : -1;
    if (player < 0) return;
    event.preventDefault();
    if (!event.repeat) hit(player);
  });
  return {
    start(onFinish: (winner: number) => void) {
      cancelAnimationFrame(frame); frame = 0; lastTime = 0;
      scores = [0, 0]; hearts = []; winner = null;
      strikeRemaining = [0, 0];
      active = true; paused = false; finish = onFinish;
      canvas.hidden = false;
      status.textContent = "Нажимайте на своей половине. Кто первым наберёт 100?";
      draw();
    },
    stop() {
      active = false; hearts = []; strikeRemaining = [0, 0];
      cancelAnimationFrame(frame); frame = 0;
    },
    setPaused(value: boolean) {
      paused = value; lastTime = 0;
      if (paused) { cancelAnimationFrame(frame); frame = 0; }
      else if (hearts.length && !frame && !canvas.hidden) frame = requestAnimationFrame(tick);
    },
  };
}
