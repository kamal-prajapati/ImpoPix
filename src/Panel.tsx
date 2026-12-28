import { CropButton } from "./CropButton";
import { Templates } from "./Templates";
import { useState } from "react";
import { Textbox, FabricImage, filters } from "fabric";
import {
  ArrowLeftRight,
  Square,
  Triangle,
  Circle,
  Upload,
  Eye,
  EyeOff,
  Monitor,
  Smartphone,
  FileText,
  SquareDashed,
  FlipHorizontal,
  FlipVertical,
  RotateCw,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
} from "lucide-react";
import {
  c,
  w,
  h,
  useEditor,
  commit,
  resize,
  resizeTextHeight,
  shape,
  change,
  addText,
} from "./editor";
export const uploadButton = () =>
  document.querySelector<HTMLInputElement>("#files")!.click();
function NumberBox({
  label,
  value,
  set,
}: {
  label: string;
  value: number;
  set: (n: number) => void;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        key={value}
        defaultValue={Math.round(value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const n = e.target.valueAsNumber;
          if (Number.isFinite(n) && n > 0) set(n);
          else e.target.value = String(value);
        }}
      />
    </label>
  );
}
function Size() {
  const [x, X] = useState(w),
    [y, Y] = useState(h);
  return (
    <>
      <h3>Page size</h3>
      <div className="row">
        <NumberBox label="Width (px)" value={x} set={X} />
        <button
          className="mt-5"
          title="Swap dimensions"
          onClick={() => {
            X(y);
            Y(x);
          }}
        >
          <ArrowLeftRight />
        </button>
        <NumberBox label="Height (px)" value={y} set={Y} />
      </div>
      <button className="primary full" onClick={() => resize(x, y)}>
        Resize page
      </button>

      <hr />
      <h3>Presets</h3>
      {(
        [
          [Monitor, "Presentation", 1920, 1080],
          [SquareDashed, "Square", 1080, 1080],
          [Smartphone, "Story", 1080, 1920],
          [FileText, "A4 portrait", 2480, 3508],
        ] as const
      ).map(([Icon, title, a, b]) => (
        <button className="preset" key={title} onClick={() => resize(a, b)}>
          <Icon />
          {title}
          <small>
            {a} × {b}
          </small>
        </button>
      ))}
      <hr />
      <h3>Background</h3>
      <Color
        value={String(c.backgroundColor)}
        set={(v) => {
          c.backgroundColor = v;
          commit();
        }}
      />
      <div className="flex gap-2 mt-3">
        {[
          "#ffffff",
          "#111827",
          "#cbd5e1",
          "#fed7aa",
          "#fecdd3",
          "#ddd6fe",
          "#99f6e4",
        ].map((color) => (
          <button
            key={color}
            title={color}
            style={{ background: color }}
            className="swatch"
            onClick={() => {
              c.backgroundColor = color;
              commit();
            }}
          />
        ))}
      </div>
    </>
  );
}
function Color({ value, set }: { value: string; set: (v: string) => void }) {
  return (
    <label className="color">
      <input type="color" value={value} onChange={(e) => set(e.target.value)} />
      {value.toUpperCase()}
    </label>
  );
}
function Photo({ img }: { img: FabricImage }) {
  return (
    <>
      {" "}
      <CropButton img={img} />
      <h3>Filters</h3>
      <div className="row">
        {[
          null,
          new filters.Grayscale(),
          new filters.Sepia(),
          new filters.Invert(),
        ].map((f) => (
          <button
            key={f?.type || "None"}
            className="outlineBtn"
            onClick={() => {
              img.filters = f ? [f] : [];
              img.applyFilters();
              commit();
            }}
          >
            {f?.type || "None"}
          </button>
        ))}
      </div>
    </>
  );
}
export function Panel() {
  const { tool } = useEditor(),
    o = c?.getActiveObject();
  const edit =
    o &&
    ((tool === "Image" && o instanceof FabricImage) ||
      (tool === "Text" && o instanceof Textbox) ||
      (tool === "Shapes" &&
        !(o instanceof Textbox || o instanceof FabricImage)));
  return (
    <aside>
      <h2>{tool}</h2>
      {tool === "Templates" && <Templates />}
      {tool === "Canvas" && c && <Size key={w + "x" + h} />}
      {tool === "Image" && (
        <>
          <button className="primary full" onClick={uploadButton}>
            <Upload />
            Upload images
          </button>
          {!edit && (
            <p>Drop photos onto the page or paste from your clipboard.</p>
          )}
        </>
      )}
      {tool === "Text" && (
        <>
          <button
            className="full outlineBtn"
            style={{ fontSize: 20, fontWeight: 700 }}
            onClick={() => addText()}
          >
            Add a heading
          </button>
          <button
            className="full outlineBtn"
            onClick={() => addText("Body text", 40)}
          >
            Add body text
          </button>
          <p>Double-click text to edit it.</p>
        </>
      )}
      {tool === "Shapes" && (
        <div className="row">
          {[Square, Circle, Triangle].map((Icon, i) => {
            const kind = ["Square", "Circle", "Triangle"][i];
            return (
              <button
                key={kind}
                title={kind}
                className="outlineBtn flex-1"
                onClick={() => shape(kind)}
              >
                <Icon />
              </button>
            );
          })}
        </div>
      )}
      {tool === "Draw" && (
        <>
          <h3>Brush color</h3>
          <Color
            value={c.freeDrawingBrush!.color}
            set={(v) => {
              c.freeDrawingBrush!.color = v;
              commit();
            }}
          />
          <h3>Brush width</h3>
          <input
            type="range"
            min="1"
            max="100"
            defaultValue={c.freeDrawingBrush!.width}
            onChange={(e) => (c.freeDrawingBrush!.width = +e.target.value)}
          />
          <p>Select another tool to finish drawing.</p>
        </>
      )}
      {tool === "Layers" && (
        <>
          {!c.size() && <p>Images, text and shapes will appear here.</p>}
          {c
            .getObjects()
            .filter((item) => item.selectable)
            .reverse()
            .map((item, i) => (
              <div className="row mb-2" key={i}>
                <button
                  className={
                    "outlineBtn flex-1 truncate " + (item === o ? "active" : "")
                  }
                  onClick={() => {
                    item.visible = true;
                    c.setActiveObject(item);
                    commit();
                  }}
                >
                  {item instanceof Textbox ? item.text.slice(0, 14) : item.type}{" "}
                  {c.size() - i}
                </button>
                <button
                  title="Toggle visibility"
                  onClick={() => {
                    c.discardActiveObject();
                    item.visible = !item.visible;
                    commit();
                  }}
                >
                  {item.visible ? <Eye /> : <EyeOff />}
                </button>
              </div>
            ))}
        </>
      )}
      {edit && o && (
        <>
          <hr />
          {o instanceof Textbox && (
            <>
              <select
                value={o.fontFamily}
                onChange={(e) => change({ fontFamily: e.target.value })}
              >
                {[
                  "Arial",
                  "Nirmala UI",
                  "Georgia",
                  "Courier New",
                  "Verdana",
                  "Times New Roman",
                ].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <NumberBox
                label="Font size"
                value={o.fontSize}
                set={(fontSize) => change({ fontSize })}
              />
              <div className="row my-3">
                <button
                  title="Bold"
                  onClick={() =>
                    change({
                      fontWeight: o.fontWeight === "bold" ? "normal" : "bold",
                    })
                  }
                >
                  <Bold />
                </button>
                <button
                  title="Italic"
                  onClick={() =>
                    change({
                      fontStyle: o.fontStyle === "italic" ? "normal" : "italic",
                    })
                  }
                >
                  <Italic />
                </button>
                <button
                  title="Underline"
                  onClick={() => change({ underline: !o.underline })}
                >
                  <Underline />
                </button>
                {[AlignLeft, AlignCenter, AlignRight].map((Icon, i) => (
                  <button
                    key={i}
                    title={["Left", "Center", "Right"][i]}
                    onClick={() =>
                      change({ textAlign: ["left", "center", "right"][i] })
                    }
                  >
                    <Icon />
                  </button>
                ))}
              </div>
            </>
          )}
          {!(o instanceof FabricImage) && (
            <Color
              value={String(o.type === "path" ? o.stroke : o.fill)}
              set={(value) =>
                change({ [o.type === "path" ? "stroke" : "fill"]: value })
              }
            />
          )}
          <h3>Transform</h3>
          <div className="row">
            <NumberBox
              label="Width"
              value={o.width * o.scaleX}
              set={(n) =>
                change(
                  o instanceof Textbox
                    ? { width: n / o.scaleX }
                    : { scaleX: n / o.width },
                )
              }
            />
            {o instanceof Textbox ? (
              <NumberBox
                label="Height"
                value={o.height * o.scaleY}
                set={(n) => resizeTextHeight(o, n)}
              />
            ) : (
              <NumberBox
                label="Height"
                value={o.height * o.scaleY}
                set={(n) => change({ scaleY: n / o.height })}
              />
            )}
          </div>
          {o instanceof Textbox && (
            <p>
              Drag the top or bottom handle to adjust height. The box stays tall
              enough to show all text.
            </p>
          )}
          <div className="row my-3">
            <button
              title="Rotate"
              onClick={() => {
                o.rotate(o.angle + 90);
                o.setCoords();
                commit();
              }}
            >
              <RotateCw />
            </button>
            <button
              title="Flip horizontally"
              onClick={() => change({ flipX: !o.flipX })}
            >
              <FlipHorizontal />
            </button>
            <button
              title="Flip vertically"
              onClick={() => change({ flipY: !o.flipY })}
            >
              <FlipVertical />
            </button>
          </div>
          <label>
            Opacity · {Math.round(o.opacity * 100)}%
            <input
              type="range"
              value={o.opacity * 100}
              onChange={(e) => change({ opacity: +e.target.value / 100 })}
            />
          </label>
          {o instanceof FabricImage && <Photo img={o} />}
        </>
      )}
    </aside>
  );
}
