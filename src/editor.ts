import {
  Canvas,
  controlsUtils,
  FabricObject,
  FabricImage,
  Group,
  Textbox,
  Rect,
  Circle,
  Triangle,
  PencilBrush,
} from "fabric";
import { create } from "zustand";
import Dexie from "dexie";

const db = new Dexie("ImpoPix");
db.version(1).stores({ drafts: "id" });
export const useEditor = create(() => ({
  tool: "Canvas",
  name: "Untitled design",
  rev: 0,
  zoom: 1,
  notice: "",
  busy: false,
}));
export const update = useEditor.setState;
let timer: number;
export function notify(notice: string) {
  update({ notice });
  clearTimeout(timer);
  timer = window.setTimeout(() => update({ notice: "" }), 3000);
}
export let c: Canvas,
  w = 1600,
  h = 1000,
  scale = 1;
export let fullPage:
  { width: number; height: number; left: number; top: number } | undefined;
let host: HTMLElement,
  history: string[] = [],
  index = -1;
export const refresh = () => {
  c.requestRenderAll();
  update((s) => ({ rev: s.rev + 1 }));
};
function snapshot() {
  return JSON.stringify({ w, h, fullPage, data: c.toJSON() });
}
export function commit() {
  const state = snapshot();
  if (history[index] !== state) {
    history.splice(index + 1);
    history.push(state);
    if (history.length > 40) history.shift();
    index = history.length - 1;
  }
  refresh();
}
export const canUndo = () => index > 0,
  canRedo = () => index < history.length - 1;
export function fit(zoom = useEditor.getState().zoom) {
  scale =
    Math.min((host.clientWidth - 48) / w, (host.clientHeight - 48) / h) * zoom;
  scale = Math.max(
    0.001,
    Math.min(scale, 8192 / w, 8192 / h, Math.sqrt(24000000 / (w * h))),
  );
  c.setDimensions({
    width: Math.round(w * scale),
    height: Math.round(h * scale),
  });
  c.setZoom(scale);
  update({ zoom });
  refresh();
}
export function contentBounds() {
  const visible = c.getObjects().filter((o) => o.visible && o.opacity > 0);
  if (!visible.length) return;
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const object of visible) {
    object.setCoords();
    const box = object.getBoundingRect();
    left = Math.min(left, box.left);
    top = Math.min(top, box.top);
    right = Math.max(right, box.left + box.width);
    bottom = Math.max(bottom, box.top + box.height);
  }
  // Ignore floating-point noise from rotation and scaling at whole-pixel edges.
  const pixels = (n: number) => Math.max(1, Math.ceil(n - 1e-7));
  return {
    left,
    top,
    width: pixels(right - left),
    height: pixels(bottom - top),
  };
}
export function fitPageToContent() {
  const bounds = contentBounds();
  if (!bounds) return notify("Add or show an image, text or shape first.");
  resize(bounds.width, bounds.height, bounds);
}
export function showFullPage() {
  if (fullPage) resize(fullPage.width, fullPage.height);
}
export function resize(
  width: number,
  height: number,
  origin?: { left: number; top: number },
  newLayout = false,
) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    Math.min(width, height) < 1 ||
    Math.max(width, height) > 8192 ||
    width * height > 24000000
  )
    return notify("Use whole pixels up to 8192 per side and 24 megapixels.");
  const previous = newLayout ? undefined : fullPage;
  fullPage = origin
    ? {
        width: previous?.width ?? w,
        height: previous?.height ?? h,
        left: (previous?.left ?? 0) + origin.left,
        top: (previous?.top ?? 0) + origin.top,
      }
    : undefined;
  if (previous && !origin)
    origin = { left: -previous.left, top: -previous.top };
  if (origin) {
    // Keep hidden layers aligned if the user shows them again later.
    for (const o of c.getObjects()) {
      o.set({ left: o.left - origin.left, top: o.top - origin.top });
      o.setCoords();
    }
  }
  w = width;
  h = height;
  fit(1);
  commit();
}
type SizedText = Textbox & { frameHeight?: number };
function setTextHeight(box: SizedText, requested: number) {
  const natural = Textbox.prototype.calcTextHeight.call(box);
  const height = Math.max(natural, requested);
  const changed = height !== box.height;
  box.frameHeight = requested > natural ? requested : undefined;
  box.set({ height, dirty: true });
  return changed;
}
export function resizeTextHeight(box: Textbox, pixels: number) {
  setTextHeight(box, pixels / box.scaleY);
  box.setCoords();
  commit();
}
const verticalResize = controlsUtils.wrapWithFixedAnchor(
  (_event, transform, x, y) => {
    const { target, originX, originY, corner } = transform;
    if (!(target instanceof Textbox)) return false;
    const local = controlsUtils.getLocalPoint(
      transform,
      originX,
      originY,
      x,
      y,
    );
    const distance = corner === "mt" ? -local.y : local.y;
    const height =
      (distance * (originY === "center" ? 2 : 1)) / target.scaleY -
      target.strokeWidth;
    return setTextHeight(target, height);
  },
);
export function init(el: HTMLCanvasElement, container: HTMLElement) {
  host = container;
  FabricObject.customProperties = ["selectable", "evented", "frameHeight"];
  Object.assign(FabricObject.ownDefaults, {
    cornerColor: "#ffffff",
    cornerStrokeColor: "#0d9488",
    borderColor: "#0d9488",
    transparentCorners: false,
    cornerSize: 10,
    cornerStyle: "circle",
  });
  c = new Canvas(el, {
    backgroundColor: "#ffffff",
    preserveObjectStacking: true,
    enableRetinaScaling: false,
    selection: false,
  });
  c.freeDrawingBrush = new PencilBrush(c);
  c.freeDrawingBrush.width = 8;
  c.freeDrawingBrush.color = "#172337";
  // Use Fabric's text reflow handler for corner drags too, including restored drafts.
  c.on("object:added", ({ target }) => {
    if (!(target instanceof Textbox)) return;
    const { mr } = target.controls;
    for (const corner of ["tl", "tr", "bl", "br"]) {
      Object.assign(target.controls[corner], {
        actionName: mr.actionName,
        actionHandler: mr.actionHandler,
        cursorStyleHandler: mr.cursorStyleHandler,
      });
    }
    // Preserve extra vertical space across edits while allowing longer text to grow.
    target.calcTextHeight = function (this: SizedText) {
      return Math.max(
        this.frameHeight ?? 0,
        Textbox.prototype.calcTextHeight.call(this),
      );
    };
    target.height = target.calcTextHeight();
    target.setCoords();
    for (const edge of ["mt", "mb"]) {
      Object.assign(target.controls[edge], {
        actionHandler: verticalResize,
        getActionName: () => mr.actionName,
        cursorStyleHandler: () => "ns-resize",
      });
    }
  });
  c.on("object:modified", commit);
  c.on("text:editing:exited", commit);
  c.on("path:created", commit);
  c.on("mouse:dblclick", ({ target }) => {
    if (target instanceof Group)
      document.getElementById("replace-photo")?.click();
  });
  function selected() {
    const o = c.getActiveObject();
    if (o)
      update({
        tool:
          o instanceof Textbox
            ? "Text"
            : o instanceof FabricImage || o instanceof Group
              ? "Image"
              : "Shapes",
      });
    refresh();
  }
  c.on("selection:created", selected);
  c.on("selection:updated", selected);
  c.on("selection:cleared", refresh);
  new ResizeObserver(() => fit()).observe(host);
  fit();
  commit();
}
export function tool(value: string) {
  c.isDrawingMode = value === "Draw";
  if (c.isDrawingMode || value === "Canvas") c.discardActiveObject();
  update({ tool: value });
  refresh();
}
export function change(props: Record<string, unknown>) {
  const o = c.getActiveObject();
  if (o) {
    o.set(props);
    o.setCoords();
    commit();
  }
}
export function add(o: FabricObject) {
  tool("Canvas");
  c.add(o);
  c.viewportCenterObject(o);
  c.setActiveObject(o);
  commit();
}
export function addText(text = "Add a heading", size = 72) {
  const fontSize = (size * w) / 1600;
  add(
    new Textbox(text, {
      width: w * 0.65,
      fontSize,
      fontFamily: "Arial",
      textAlign: "center",
      fontWeight: size >= 70 ? "bold" : "normal",
      fill: "#172337",
    }),
  );
}
export function shape(kind: string) {
  const size = Math.min(w, h) * 0.3,
    props = { width: size, height: size, fill: "#2dd4bf", strokeWidth: 0 };
  add(
    kind === "Circle"
      ? new Circle({ ...props, radius: size / 2 })
      : kind === "Triangle"
        ? new Triangle(props)
        : new Rect(props),
  );
}
export function remove() {
  const o = c.getActiveObject();
  if (o) {
    c.discardActiveObject();
    c.remove(o);
    commit();
  }
}
export async function duplicate() {
  const o = c.getActiveObject();
  if (o) {
    const copy = await o.clone();
    copy.set({ left: o.left + 20, top: o.top + 20 });
    c.add(copy);
    c.setActiveObject(copy);
    commit();
  }
}
export async function upload(files: File[], frame?: FabricObject) {
  for (const file of files) {
    try {
      if (!/^image\/(png|jpeg|webp|bmp|gif)$/.test(file.type)) throw Error();
      const url = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = reject;
        r.readAsDataURL(file);
      });
      const img = await FabricImage.fromURL(url);
      if (frame) {
        const index = c.getObjects().indexOf(frame);
        if (index < 0) return;
        const width = frame.width * frame.scaleX,
          height = frame.height * frame.scaleY;
        const ratio = Math.max(width / img.width, height / img.height);
        const center = frame.getCenterPoint();
        img.set({
          cropX: (img.width - width / ratio) / 2,
          cropY: (img.height - height / ratio) / 2,
          width: width / ratio,
          height: height / ratio,
          scaleX: ratio,
          scaleY: ratio,
          angle: frame.angle,
          flipX: frame.flipX,
          flipY: frame.flipY,
          opacity: frame.opacity,
        });
        if (frame.clipPath) {
          const mask = await frame.clipPath.clone();
          mask.set({
            left: -img.width / 2,
            top: -img.height / 2,
            scaleX: img.width / mask.width,
            scaleY: img.height / mask.height,
          });
          img.set({ clipPath: mask });
        }
        img.setPositionByOrigin(center, "center", "center");
        c.discardActiveObject();
        c.remove(frame);
        c.insertAt(index, img);
        c.setActiveObject(img);
        commit();
        return;
      }
      img.scale(Math.min(w / img.width, h / img.height));
      add(img);
    } catch {
      notify("Cannot open image. Try PNG, JPEG or WebP.");
    }
  }
}
async function restore(state: string) {
  const page = JSON.parse(state);
  update({ busy: true });
  try {
    tool("Canvas");
    await c.loadFromJSON(page.data);
    fullPage = page.fullPage;
    w = page.w;
    h = page.h;
    fit(1);
  } finally {
    update({ busy: false });
  }
}
export async function step(delta: number) {
  if (history[index + delta] && !useEditor.getState().busy) {
    index += delta;
    await restore(history[index]);
  }
}
export async function save() {
  try {
    await db
      .table("drafts")
      .put({ id: 1, name: useEditor.getState().name, state: snapshot() });
    notify("Draft saved in this browser");
  } catch {
    notify("Browser storage unavailable or full");
  }
}
export async function open() {
  try {
    const draft = await db.table("drafts").get(1);
    if (!draft) return notify("No saved draft in this browser");
    await restore(draft.state);
    update({ name: draft.name });
    commit();
  } catch {
    notify("Could not open draft");
  }
}
export async function download(format: string, quality: number) {
  const width = w,
    height = h;
  if (Math.max(width, height) > 8192 || width * height > 24000000)
    return notify("Export limit is 8192 pixels per side and 24 megapixels.");
  const name = (useEditor.getState().name.trim() || "Design") + "." + format;
  const canvas = c.toCanvasElement(1 / scale, {
    width: (width + 0.001) * scale,
    height: (height + 0.001) * scale,
  });
  if (format === "pdf") {
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({
      orientation: width > height ? "landscape" : "portrait",
      unit: "px",
      format: [width, height],
      hotfixes: ["px_scaling"],
    });
    pdf.addImage(canvas, "PNG", 0, 0, width, height);
    pdf.save(name);
  } else {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(
        resolve,
        format === "png" ? "image/png" : "image/jpeg",
        quality / 100,
      ),
    );
    if (!blob) throw Error();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
}
