import { Converter } from "./Converter";
import { CropButton } from "./CropButton";
import { createRoot } from "react-dom/client";
import { useLayoutEffect, useState } from "react";
import { Textbox, FabricImage, Group } from "fabric";
import {
  Layers,
  LayoutTemplate,
  Layers3,
  ImagePlus,
  Type,
  Shapes,
  Pencil,
  Frame,
  Undo2,
  Redo2,
  Download,
  Plus,
  Minus,
  Maximize,
  Trash2,
  Copy,
  ArrowUpToLine,
  ArrowDownToLine,
  Upload,
  Save,
  FolderOpen,
  X,
  FilePlus2,
  ChevronDown,
} from "lucide-react";
import {
  init,
  c,
  w,
  h,
  scale,
  fit,
  useEditor,
  update,
  commit,
  upload,
  addText,
  tool,
  canUndo,
  canRedo,
  step,
  duplicate,
  remove,
  download,
  notify,
  save,
  open,
  resize,
} from "./editor";
import { Panel, uploadButton } from "./Panel";
import { fullPage, fitPageToContent, showFullPage } from "./editor";
import "./style.css";
const tools = [
  ["Canvas", Frame],
  ["Templates", LayoutTemplate],
  ["Image", ImagePlus],
  ["Text", Type],
  ["Shapes", Shapes],
  ["Draw", Pencil],
  ["Layers", Layers],
] as const;
function typing(target: EventTarget | null) {
  const o = c.getActiveObject();
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLTextAreaElement ||
    (o instanceof Textbox && o.isEditing)
  );
}
function App() {
  const { tool: active, name, zoom, notice, busy } = useEditor();
  const [modal, M] = useState(false),
    [format, F] = useState("png"),
    [quality, Q] = useState(95),
    [panel, P] = useState(true);
  useLayoutEffect(() => {
    init(document.querySelector("canvas")!, document.querySelector("main")!);
    window.addEventListener("paste", (e) => {
      if (typing(e.target) || document.querySelector("dialog[open]")) return;
      const data = e.clipboardData;
      if (data?.files.length) upload(Array.from(data.files));
      else if (data?.getData("text/plain"))
        addText(data.getData("text/plain"), 48);
    });
    window.addEventListener("keydown", (e) => {
      if (
        typing(e.target) ||
        document.querySelector("dialog[open]") ||
        useEditor.getState().busy
      )
        return;
      const key = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (!["z", "y", "s", "d"].includes(key)) return;
        e.preventDefault();
        if (key === "s") save();
        else if (key === "d") duplicate();
        else step(key === "y" || e.shiftKey ? 1 : -1);
      } else if (key === "delete" || key === "backspace") remove();
      else if (key === "escape") tool("Canvas");
    });
    if (window.innerWidth < 760) P(false);
  }, []);
  const o = c?.getActiveObject();
  function blank() {
    if (c.size() && !confirm("Start a blank page? You can undo this change."))
      return;
    tool("Canvas");
    c.clear();
    c.backgroundColor = "#ffffff";
    update({ name: "Untitled design" });
    resize(1600, 1000);
  }
  return (
    <div
      className="app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        upload(Array.from(e.dataTransfer.files));
        if (innerWidth < 760) P(false);
      }}
    >
      <header>
        <strong>
          <Layers3 />
          ImpoPix
        </strong>
        <details>
          <summary>
            File <ChevronDown />
          </summary>
          <section
            onClick={(e) =>
              e.currentTarget.parentElement!.removeAttribute("open")
            }
          >
            <button onClick={blank}>
              <FilePlus2 />
              New page
            </button>
            <button onClick={save}>
              <Save />
              Save draft (replace)
            </button>
            <button onClick={open}>
              <FolderOpen />
              Open saved draft
            </button>
          </section>
        </details>
        <button title="Undo" disabled={!canUndo()} onClick={() => step(-1)}>
          <Undo2 />
        </button>
        <button title="Redo" disabled={!canRedo()} onClick={() => step(1)}>
          <Redo2 />
        </button>
        <input
          aria-label="Design name"
          value={name}
          onChange={(e) => update({ name: e.target.value })}
        />
        <Converter />
        <button
          className="download"
          onClick={() => {
            M(true);
          }}
        >
          <Download />
          <span>Download</span>
        </button>
      </header>

      <input
        hidden
        id="files"
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/bmp,image/gif"
        onChange={(e) => {
          upload(Array.from(e.target.files || []));
          e.target.value = "";
          if (innerWidth < 760) P(false);
        }}
      />
      <input
        hidden
        type="file"
        id="replace-photo"
        accept="image/png,image/jpeg,image/webp,image/bmp,image/gif"
        onChange={(e) => {
          if (o && e.target.files?.length) upload([e.target.files[0]], o);
          e.target.value = "";
        }}
      />
      <nav>
        {tools.map(([t, Icon]) => (
          <button
            key={t}
            className={t === active ? "active" : ""}
            onClick={() => {
              P(active === t ? !panel : true);
              tool(t);
            }}
          >
            <Icon />
            {t}
          </button>
        ))}
      </nav>
      {panel && <Panel />}
      <article>
        <div className="bar">
          <b>Page 1</b>
          <small>
            {w} × {h} px
          </small>
          <div role="group" aria-label="Page size mode" className="pageMode">
            <button aria-pressed={!fullPage} onClick={showFullPage}>
              Full page
            </button>
            <button
              aria-pressed={!!fullPage}
              disabled={!c?.size()}
              onClick={fitPageToContent}
            >
              Fit page to content
            </button>
          </div>
          <div className="grow" />
          {o && (
            <>
              <button
                title="Bring to front"
                onClick={() => {
                  c.bringObjectToFront(o);
                  commit();
                }}
              >
                <ArrowUpToLine />
              </button>
              <button
                title="Send to back"
                onClick={() => {
                  c.sendObjectToBack(o);
                  commit();
                }}
              >
                <ArrowDownToLine />
              </button>
              {(o instanceof Group || o instanceof FabricImage) && (
                <button
                  className="primary"
                  onClick={() =>
                    document.getElementById("replace-photo")?.click()
                  }
                >
                  {o instanceof Group ? "Add photo" : "Replace photo"}
                </button>
              )}
              {o instanceof FabricImage && <CropButton img={o} compact />}
              <button title="Duplicate" onClick={duplicate}>
                <Copy />
              </button>
              <button title="Delete" onClick={remove}>
                <Trash2 />
              </button>
            </>
          )}
          <button title="Add images" onClick={uploadButton}>
            <ImagePlus />
          </button>
        </div>
        <main>
          <div className="sheet">
            <canvas />
            {c && !c.size() && active !== "Draw" && active === "Canvas" && (
              <button className="empty" onClick={uploadButton}>
                <span>
                  <Upload />
                </span>
                <b>Drop an image here</b>
                <small>
                  or <u>browse files</u> to get started
                </small>
              </button>
            )}
          </div>
        </main>
        <footer>
          <button title="New blank page" onClick={blank}>
            <Plus />
            New page
          </button>
          <div className="grow" />
          <button
            title="Zoom out"
            onClick={() => fit(Math.max(0.25, zoom - 0.25))}
          >
            <Minus />
          </button>
          {Math.round(scale * 100)}%
          <button title="Zoom in" onClick={() => fit(Math.min(5, zoom + 0.25))}>
            <Plus />
          </button>
          <button title="Fit to screen" onClick={() => fit(1)}>
            <Maximize />
            Fit
          </button>
        </footer>
      </article>
      {notice && <output>{notice}</output>}
      {busy && <div className="overlay">Restoring page…</div>}
      {modal && (
        <div className="overlay">
          <dialog open>
            <button
              className="float-right"
              title="Close"
              onClick={() => M(false)}
            >
              <X />
            </button>
            <h2>Download design</h2>
            <p>
              {name} · {w} × {h} px
            </p>

            <label>
              File format
              <select value={format} onChange={(e) => F(e.target.value)}>
                {["png", "jpg", "jpeg", "pdf"].map((f) => (
                  <option key={f} value={f}>
                    {f.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
            {format.startsWith("j") && (
              <label>
                Quality · {quality}%
                <input
                  type="range"
                  min="1"
                  value={quality}
                  onChange={(e) => Q(+e.target.value)}
                />
              </label>
            )}
            <button
              className="primary full"
              onClick={() => {
                M(false);
                download(format, quality).catch(() =>
                  notify("Export failed. Try a smaller page."),
                );
              }}
            >
              <Download />
              Download {format.toUpperCase()}
            </button>
          </dialog>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
