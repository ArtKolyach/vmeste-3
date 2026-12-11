type HomeBox = { x: number; y: number; w: number; h: number };
type HomePiece = {
  name: string;
  color: string;
  start?: HomeBox;
  goal: HomeBox;
  shop?: HomeBox;
};

function createHomeGame(canvas: HTMLCanvasElement, status: HTMLElement) {
  const ctx = canvas.getContext("2d")!;
  const room = { x: 20, y: 56, w: 320, h: 322 };
  const alcove = { x: 131, y: 378, w: 209, h: 142 };
  const box = (x: number, y: number, w: number, h: number): HomeBox => ({ x, y, w, h });
  const furniture: HomePiece[] = [
    { name: "Комод", color: "#b77b59", start: box(20, 123, 24, 80), goal: box(83, 59, 80, 24) },
    { name: "Диван", color: "#eab143", start: box(289, 207, 50, 124), goal: box(173, 180, 50, 124) },
    { name: "ТВ", color: "#aa7052", start: box(20, 209, 18, 98), goal: box(320, 195, 18, 98) },
    { name: "Столик", color: "#db793b", start: box(239, 236, 37, 71), goal: box(236, 210, 37, 71) },
    { name: "Стол", color: "#dfcb8d", shop: box(18, 550, 78, 57), goal: box(21, 61, 61, 132) },
    { name: "Стул", color: "#e8a1b6", shop: box(100, 550, 78, 57), goal: box(93, 121, 21, 21) },
    { name: "Роллер", color: "#9faeb5", shop: box(182, 550, 78, 57), goal: box(22, 195, 26, 99) },
    { name: "Стеллаж", color: "#a56d50", shop: box(264, 550, 78, 57), goal: box(167, 312, 171, 32) },
  ];
  const fixed = [
    { name: "Шкаф", color: "#9b755e", goal: box(309, 73, 30, 117) },
    { name: "Кровать", color: "#d6c598", goal: box(185, 348, 149, 172) },
    { name: "", color: "#9b755e", goal: box(133, 480, 23, 38) },
  ];
  const placed = new Set<HomePiece>();
  let onWin: (() => void) | undefined;
  let paused = true;
  let drag: { piece: HomePiece; pointerId: number; bounds: HomeBox } | undefined;
  const ink = "#302941";

  const paint = (bounds: HomeBox, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);
  };
  const label = (text: string, x: number, y: number, color = ink) => {
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };
  const outline = (piece: HomePiece, bounds: HomeBox, color: string) => {
    const { x, y, w, h } = bounds;
    if (piece.name === "Стул") {
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, w / 2, 0, 2 * Math.PI);
      if (color) {
        ctx.fillStyle = color;
        ctx.fill();
      }
      ctx.stroke();
      return;
    }
    if (color) paint(bounds, color);
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  };
  const drawPiece = (piece: HomePiece, bounds: HomeBox) => {
    const { x, y, w, h } = bounds;
    ctx.strokeStyle = ink;
    outline(piece, bounds, piece.color);
    if (piece.name === "ТВ") {
      paint(box(x + Math.floor(w / 2) - 2, y + 5, 4, h - 10), ink);
    } else if (piece.name === "Кровать") {
      paint(box(x + 8, y + h - 29, 62, 21), "#fff0d6");
      paint(box(x + w - 70, y + h - 29, 62, 21), "#fff0d6");
    }
  };
  const overlaps = (a: HomeBox, b: HomeBox) =>
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const canPlace = (piece: HomePiece) =>
    !fixed.some(item => overlaps(piece.goal, item.goal)) &&
    !furniture.some(item => {
      if (item === piece) return false;
      const bounds = placed.has(item) ? item.goal : item.start;
      return bounds !== undefined && overlaps(piece.goal, bounds);
    });
  const nearGoal = (piece: HomePiece, bounds: HomeBox) =>
    Math.abs(bounds.x - piece.goal.x) <= 14 && Math.abs(bounds.y - piece.goal.y) <= 14;

  const render = () => {
    ctx.imageSmoothingEnabled = false;
    ctx.lineWidth = 2;
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    paint(box(0, 0, canvas.width, canvas.height), "#252235");
    label("Перенеси мебель на контуры", 180, 45, "#fff1d6");
    paint(box(17, 53, 326, 328), ink);
    paint(box(128, 375, 215, 148), ink);
    paint(room, "#f0e4ce");
    paint(alcove, "#f0e4ce");
    paint(box(59, 378, 33, 3), "#f0e4ce");
    for (let step = 0; step < 12; step++) {
      paint(box(59 + step * 3, 378 - step * 2, 4, 3), "#946a55");
    }
    for (const piece of furniture) {
      if (placed.has(piece)) continue;
      const active = drag?.piece === piece ? drag : undefined;
      ctx.strokeStyle = active && nearGoal(piece, active.bounds)
        ? canPlace(piece) ? "#397447" : "#a53d45"
        : active ? ink : "#8c766a";
      ctx.setLineDash([4, 3]);
      outline(piece, piece.goal, "");
      ctx.setLineDash([]);
    }
    for (const piece of fixed) drawPiece(piece, piece.goal);
    for (const piece of furniture) {
      if (drag?.piece === piece) continue;
      const bounds = placed.has(piece) ? piece.goal : piece.start;
      if (bounds) drawPiece(piece, bounds);
    }
    label("Магазин", 180, 542, "#fff1d6");
    for (const piece of furniture) {
      const slot = piece.shop;
      if (!slot) continue;
      paint(slot, "#44374f");
      if (!placed.has(piece) && drag?.piece !== piece) {
        const scale = Math.min(40 / piece.goal.w, 24 / piece.goal.h);
        const w = Math.round(piece.goal.w * scale);
        const h = Math.round(piece.goal.h * scale);
        drawPiece(piece, box(slot.x + Math.round((slot.w - w) / 2), slot.y + 5, w, h));
        label(piece.name, slot.x + slot.w / 2, slot.y + 47, "#fff1d6");
      }
    }
    if (drag) {
      drawPiece(drag.piece, drag.bounds);
      label(drag.piece.name, drag.bounds.x + drag.bounds.w / 2, drag.bounds.y - 6);
    }
  };
  const updateStatus = (message = "") => {
    status.textContent = `${placed.size} / ${furniture.length} · ${message || "Предметы на месте"}`;
  };
  const point = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / canvas.width, rect.height / canvas.height);
    return {
      x: (event.clientX - rect.left - (rect.width - canvas.width * scale) / 2) / scale,
      y: (event.clientY - rect.top - (rect.height - canvas.height * scale) / 2) / scale,
    };
  };
  const move = (event: PointerEvent, bounds: HomeBox) => {
    const { x, y } = point(event);
    bounds.x = Math.round(x - bounds.w / 2);
    bounds.y = Math.round(y - bounds.h / 2);
  };
  const cancelDrag = () => {
    if (!drag) return;
    drag = undefined;
    render();
  };

  canvas.addEventListener("pointerdown", event => {
    if (!onWin || paused || drag || event.button !== 0) return;
    const { x, y } = point(event);
    const piece = furniture.find(item => {
      const source = item.start ?? item.shop;
      return !placed.has(item) && source && x >= source.x && x < source.x + source.w &&
        y >= source.y && y < source.y + source.h;
    });
    if (!piece) return;
    drag = { piece, pointerId: event.pointerId, bounds: { ...piece.goal } };
    move(event, drag.bounds);
    canvas.setPointerCapture(event.pointerId);
    render();
  });
  canvas.addEventListener("pointermove", event => {
    if (drag?.pointerId !== event.pointerId) return;
    move(event, drag.bounds);
    render();
  });
  canvas.addEventListener("pointerup", event => {
    if (drag?.pointerId !== event.pointerId) return;
    const { piece, bounds } = drag;
    move(event, bounds);
    drag = undefined;
    if (nearGoal(piece, bounds)) {
      if (canPlace(piece)) {
        placed.add(piece);
        updateStatus();
      } else {
        updateStatus("Освободи место");
      }
    } else {
      updateStatus("Найди подходящий контур");
    }
    render();
    if (placed.size === furniture.length) {
      const finish = onWin;
      onWin = undefined;
      updateStatus("Готово!");
      finish?.();
    }
  });
  const cancelPointer = (event: PointerEvent) => {
    if (drag?.pointerId === event.pointerId) cancelDrag();
  };
  canvas.addEventListener("pointercancel", cancelPointer);
  canvas.addEventListener("lostpointercapture", cancelPointer);

  return {
    start(finish: () => void) {
      placed.clear();
      drag = undefined;
      onWin = finish;
      canvas.hidden = false;
      updateStatus();
      render();
    },
    stop() {
      onWin = undefined;
      drag = undefined;
    },
    setPaused(value: boolean) {
      paused = value;
      if (value) cancelDrag();
    },
  };
}
