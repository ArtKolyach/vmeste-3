function createFridgeGame(canvas: HTMLCanvasElement, status: HTMLElement) {
  const ctx = canvas.getContext("2d")!;
  const foods = [
    ["Паштет", "pate-closed", "pate-open", true],
    ["Сулугуни", "hidden-foil", "suluguni-open", true],
    ["Ветчина", "hidden-foil", "ham-open", false],
    ["Жареная курица", "container-blue-closed", "chicken-open", false],
    ["Лимон", "hidden-foil", "lemon-open", true],
    ["Рис", "container-blue-closed", "rice-open", false],
  ] as const;
  let items = foods.map(() => ({ revealed: false, removed: false }));
  let active = false, paused = false;
  let inspection: number | null = null;
  let finish = () => {};
  let pointer: { index: number; id: number; x: number; y: number; sx: number; sy: number; moved: boolean; close: boolean } | null = null;
  const images = new Map<string, HTMLImageElement>();
  for (const name of ["fridge-interior", "trash-bin", ...foods.map(f => f[1]), ...foods.map(f => f[2])]) {
    if (images.has(name)) continue;
    const img = new Image();
    img.onload = () => { if (!canvas.hidden) draw(); };
    img.onerror = () => { if (active) status.textContent = "Не удалось загрузить изображение. Обнови страницу."; };
    img.src = "./assets/fridge/" + name + ".png";
    images.set(name, img);
  }
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color; ctx.fillRect(x, y, w, h);
  };

  const spriteScale = () => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return { x: 1, y: 1 };
    const scale = Math.min(r.width / 360, r.height / 640);
    return { x: scale / (r.width / 360), y: scale / (r.height / 640) };
  };
  const sprite = (name: string, x: number, y: number, w: number, h: number) => {
    const img = images.get(name);
    const scale = spriteScale();
    // Counteract the canvas stretch for objects, keeping their centers fixed.
    const width = w * scale.x, height = h * scale.y;
    if (img?.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, Math.round(x + (w - width) / 2), Math.round(y + (h - height) / 2), width, height);
    }
  };
  // Only the full interior background stretches to fill the viewport.
  const fridgeWidth = 360;
  const fridgeHeight = 640;
  const fridgeX = 0;
  const fridgeY = 0;
  const position = (i: number) => ({
    x: 96 + i % 2 * 168,
    y: 178 + Math.floor(i / 2) * 134,
  });
  function product(i: number, x: number, y: number) {
    const name = foods[i][items[i].revealed ? 2 : 1];
    const plastic = foods[i][1] === "container-blue-closed";
    // Match visible food sizes, accounting for transparent margins in each PNG.
    const openWidths = [48, 64, 88, 128, 64, 108];
    const width = items[i].revealed ? openWidths[i] : (plastic ? 128 : 64);
    const height = !items[i].revealed && name !== "hidden-foil" ? width * 3 / 4 : width;
    sprite(name, x - width / 2, y - height / 2, width, height);
  }
  function draw() {
    ctx.imageSmoothingEnabled = false;
    rect(0, 0, 360, 640, "#344e5a");
    const inspecting = inspection !== null;
    ctx.filter = inspecting ? "blur(6px)" : "none";
    const fridge = images.get("fridge-interior");
    if (fridge?.complete && fridge.naturalWidth > 0) {
      ctx.drawImage(fridge, fridgeX, fridgeY, fridgeWidth, fridgeHeight);
    }
    items.forEach((item, i) => {
      if (!item.removed && !(pointer?.index === i && pointer.moved)) {
        const p = position(i); product(i, p.x, p.y);
      }
    });
    const bucketLift = pointer?.moved
      ? Math.round(32 * Math.max(0, Math.min(1, (pointer.y - 440) / 120))) : 0;
    sprite("trash-bin", 84, 568 - bucketLift, 192, 192);
    if (pointer?.moved) product(pointer.index, pointer.x, pointer.y);
    ctx.filter = "none";
    if (inspection !== null) {
      rect(0, 0, 360, 640, "rgba(20, 30, 35, 0.25)");
      sprite(foods[inspection][2], 36, 176, 288, 288);
    }
  }
  const point = (event: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: (event.clientX - r.left) * 360 / r.width, y: (event.clientY - r.top) * 640 / r.height };
  };
  const closeHit = (p: { x: number; y: number }) => p.x >= 0 && p.x <= 360 && p.y >= 0 && p.y <= 640;
  const checkCompletion = () => {
    if (active && inspection === null &&
        items.every((item, i) => item.revealed && (!foods[i][3] || item.removed))) {
      active = false;
      status.textContent = "Все продукты проверены, испорченные выброшены!";
      finish();
    }
  };
  const closeInspection = () => {
    inspection = null;
    status.textContent = "Нажми, чтобы рассмотреть. Испорченное перетащи вниз в ведро.";
    draw();
    checkCompletion();
  };
  canvas.addEventListener("pointerdown", event => {
    if (!active || paused || pointer || event.button !== 0) return;
    const p = point(event), close = inspection !== null;
    if (close && !closeHit(p)) return;
    const i = close ? inspection! : items.findIndex((item, i) => {
      const q = position(i);
      const plastic = foods[i][1] === "container-blue-closed";
      return !item.removed && Math.abs(p.x - q.x) <= (plastic ? 64 : 36) &&
        Math.abs(p.y - q.y) <= (plastic ? (item.revealed ? 64 : 48) : 34);
    });
    if (i < 0) return;
    event.preventDefault();
    pointer = { index: i, id: event.pointerId, ...p, sx: p.x, sy: p.y, moved: false, close };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", event => {
    if (!pointer || pointer.id !== event.pointerId || paused) return;
    Object.assign(pointer, point(event));
    if (!pointer.close && items[pointer.index].revealed &&
        Math.hypot(pointer.x - pointer.sx, pointer.y - pointer.sy) > 8) pointer.moved = true;
    draw();
  });
  canvas.addEventListener("pointerup", event => {
    if (!pointer || pointer.id !== event.pointerId) return;
    const p = point(event), gesture = pointer;
    pointer = null;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (!active || paused) return;
    if (gesture.close) { if (closeHit(p)) closeInspection(); return; }
    const i = gesture.index;
    if (!gesture.moved && Math.hypot(p.x - gesture.sx, p.y - gesture.sy) <= 8) {
      items[i].revealed = true;
      inspection = i;
      status.textContent = "";
    } else if (items[i].revealed && p.y >= 640 * 2 / 3 && p.y > gesture.sy && p.x >= 0 && p.x <= 360) {
      if (foods[i][3]) { items[i].removed = true; status.textContent = "Испорченный продукт выброшен."; }
      else status.textContent = "Этот продукт годен. Оставим его на полке!";
    }
    draw();
    checkCompletion();
  });
  const cancel = () => { pointer = null; if (!canvas.hidden) draw(); };
  canvas.addEventListener("pointercancel", cancel);
  canvas.addEventListener("lostpointercapture", cancel);
  canvas.addEventListener("keydown", event => {
    if (active && !paused && inspection !== null && event.key === "Escape") {
      event.preventDefault(); event.stopPropagation(); pointer = null; closeInspection();
    }
  });
  if (typeof window !== "undefined") {
    window.addEventListener("resize", () => { if (!canvas.hidden) draw(); });
  }
  return {
    start(onComplete: () => void) {
      finish = onComplete; active = true; paused = false; pointer = null; inspection = null;
      items = foods.map(() => ({ revealed: false, removed: false }));
      canvas.hidden = false; canvas.style.touchAction = "none";
      status.textContent = "Нажми на продукт, чтобы открыть. Испорченное перетащи вниз в ведро.";
      draw();
    },
    stop() { active = false; pointer = null; inspection = null; },
    setPaused(value: boolean) { paused = value; if (value) cancel(); },
  };
}
