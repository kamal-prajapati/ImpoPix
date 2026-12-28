import { useLayoutEffect, useRef, useState } from "react";
import { FabricImage, Point } from "fabric";
import { Crop } from "lucide-react";
import { commit } from "./editor";

export function CropButton({
  img,
  compact = false,
}: {
  img: FabricImage;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        title="Crop image"
        className={compact ? "" : "full outlineBtn"}
        onClick={() => setOpen(true)}
      >
        <Crop />
        {!compact && "Crop image"}
      </button>
      {open && <CropDialog img={img} close={() => setOpen(false)} />}
    </>
  );
}

function CropDialog({ img, close }: { img: FabricImage; close: () => void }) {
  const { width: w, height: h } = img;
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const [edges, setEdges] = useState([0, 0, 0, 0]);
  const [l, t, r, b] = edges;
  const width = w - l - r,
    height = h - t - b;
  const drag = useRef<{
    x: number;
    y: number;
    handle: string;
    edges: number[];
  } | null>(null);
  useLayoutEffect(() => {
    const canvas = preview.current!;
    const ratio = Math.min(1, 1400 / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * ratio));
    canvas.height = Math.max(1, Math.round(h * ratio));
    canvas
      .getContext("2d")!
      .drawImage(
        img.getElement(),
        img.cropX,
        img.cropY,
        w,
        h,
        0,
        0,
        canvas.width,
        canvas.height,
      );
    dialog.current!.showModal();
  }, [img, w, h]);
  function apply() {
    // Transform the retained region's center before changing the local bounds.
    const center = new Point((l - r) / 2, (t - b) / 2).transform(
      img.calcTransformMatrix(),
    );
    img.set({ cropX: img.cropX + l, cropY: img.cropY + t, width, height });
    img.setPositionByOrigin(center, "center", "center");
    img.setCoords();
    commit();
    close();
  }
  function clamp(value: number, max: number) {
    return Math.max(0, Math.min(max, Math.round(value)));
  }
  return (
    <dialog
      className="cropDialog"
      ref={dialog}
      onCancel={close}
      aria-label="Crop image"
    >
      <h2>Crop image</h2>
      <p>
        Drag the corners or enter pixels to trim before rotation and flipping.
      </p>
      <div
        className="cropPreview"
        style={{
          width: "min(100%, " + (48 * w) / h + "dvh)",
          aspectRatio: w + "/" + h,
        }}
        onPointerDown={(e) => {
          const handle = (e.target as HTMLElement).dataset.handle;
          if (!handle) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { handle, x: e.clientX, y: e.clientY, edges };
        }}
        onLostPointerCapture={() => (drag.current = null)}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const dx = Math.round(((e.clientX - d.x) * w) / rect.width),
            dy = Math.round(((e.clientY - d.y) * h) / rect.height);
          const [a, b, c, f] = d.edges;
          if (d.handle === "move") {
            const x = clamp(a + dx, a + c),
              y = clamp(b + dy, b + f);
            setEdges([x, y, a + c - x, b + f - y]);
          } else
            setEdges([
              d.handle.includes("w") ? clamp(a + dx, w - c - 1) : a,
              d.handle.includes("n") ? clamp(b + dy, h - f - 1) : b,
              d.handle.includes("e") ? clamp(c - dx, w - a - 1) : c,
              d.handle.includes("s") ? clamp(f - dy, h - b - 1) : f,
            ]);
        }}
      >
        <canvas ref={preview} className="w-full h-full" />
        <div
          className="cropSelection"
          data-handle="move"
          style={{
            inset: [t / h, r / w, b / h, l / w]
              .map((n) => n * 100 + "%")
              .join(" "),
          }}
        >
          {["nw", "ne", "se", "sw"].map((dir) => (
            <span
              key={dir}
              data-handle={dir}
              style={{
                top: dir.includes("n") ? 0 : "100%",
                left: dir.includes("w") ? 0 : "100%",
                cursor: dir + "-resize",
              }}
            />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2 my-4">
        {["Left", "Top", "Right", "Bottom"].map((label, i) => {
          const max = (i % 2 ? h : w) - edges[(i + 2) % 4] - 1;
          return (
            <label key={label}>
              {label}
              <input
                type="number"
                min={0}
                max={max}
                value={edges[i]}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  setEdges(
                    edges.map((v, j) =>
                      i === j ? clamp(+e.target.value, max) : v,
                    ),
                  )
                }
              />
            </label>
          );
        })}
      </div>
      <b>
        {width} × {height} px
      </b>
      <div className="row mt-3">
        <button onClick={() => setEdges([0, 0, 0, 0])}>Reset</button>
        <div className="grow" />
        <button onClick={close}>Cancel</button>
        <button
          className="primary"
          disabled={!edges.some(Boolean)}
          onClick={apply}
        >
          Apply crop
        </button>
      </div>
    </dialog>
  );
}
