import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  ArrowRightLeft,
  FileText,
  FileType2,
  Images,
  FileImage,
  Minimize2,
  UploadCloud,
  Download,
  ShieldCheck,
  X,
  CheckCircle2,
  LoaderCircle,
} from "lucide-react";
import type { Mode, Options, Result } from "./convert";
import "./converter.css";
const tools = [
  {
    mode: "word",
    name: "Word to PDF",
    icon: FileText,
    color: "#376bdb",
    accept: ".doc,.docx",
    action: "Create PDF",
    description:
      "Convert Word files to A4 PDF. DOCX supports basic text and images. Legacy DOC imports main text only. Complex layouts may change.",
  },
  {
    mode: "document",
    name: "PDF to Word",
    icon: FileType2,
    color: "#7553bf",
    accept: ".pdf",
    action: "Create DOCX",
    description:
      "Extract editable text into Word. Scanned pages are kept as images. Choose page images to preserve complex layouts.",
  },
  {
    mode: "images",
    name: "JPG to PDF",
    icon: Images,
    color: "#c24b34",
    accept: ".jpg,.jpeg,.png,.webp",
    action: "Create PDF",
    description:
      "Combine photos into one PDF, with one image per page. Arrange the files in your preferred order.",
  },
  {
    mode: "pages",
    name: "PDF to JPG",
    icon: FileImage,
    color: "#b06613",
    accept: ".pdf",
    action: "Create JPG files",
    description:
      "Save each page as a high-resolution JPEG. Multiple pages download together as a ZIP.",
  },
  {
    mode: "compress",
    name: "PDF size reducer",
    icon: Minimize2,
    color: "#b2364c",
    accept: ".pdf",
    action: "Reduce PDF",
    description:
      "Compress a copy of your PDF. Leave the target blank for automatic reduction. A smaller target may lower image quality. Keep the original for signed documents.",
  },
  {
    mode: "reduce",
    name: "Image size reducer",
    icon: Minimize2,
    color: "#087e71",
    accept: ".jpg,.jpeg,.png,.webp",
    action: "Reduce size",
    description:
      "Compress a photo to a smaller JPG. Transparency becomes white. A size target may also reduce dimensions.",
  },
] as const;
const defaults: Options = {
  quality: 85,
  layout: false,
  target: 0,
  maxWidth: 0,
  paper: "Fit image",
};
function bytes(n: number) {
  return n >= 1048576
    ? (n / 1048576).toFixed(2) + " MB"
    : (n / 1024).toFixed(1) + " KB";
}
export function Converter() {
  const [visible, show] = useState(false);
  useEffect(() => {
    if (visible) dialog.current?.showModal();
  }, [visible]);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [mode, pick] = useState<Mode>("word"),
    [files, setFiles] = useState<File[]>([]),
    [options, set] = useState(defaults);
  const [status, report] = useState(""),
    [error, warn] = useState(""),
    [result, finish] = useState<Result>(),
    [drag, setDrag] = useState(false);
  const [url, link] = useState("");
  const tool = tools.find((t) => t.mode === mode)!;
  const many = mode === "images";
  const busy = !!status;
  const total = files.reduce((n, f) => n + f.size, 0);
  useEffect(() => {
    if (!result) return;
    const href = URL.createObjectURL(result.blob);
    link(href);
    return () => URL.revokeObjectURL(href);
  }, [result]);
  function clear() {
    warn("");
    finish(undefined);
    link("");
  }
  function choose(next: Mode) {
    clear();
    pick(next);
    setFiles([]);
    set(defaults);
  }
  function accept(list: FileList | null) {
    if (!list?.length || busy) return;
    clear();
    const incoming = Array.from(list);
    if (!many && incoming.length !== 1)
      return warn("Choose one file at a time.");
    if (
      incoming.some(
        (f) =>
          !f.size ||
          !tool.accept
            .split(",")
            .includes(f.name.slice(f.name.lastIndexOf(".")).toLowerCase()),
      )
    )
      return warn("Choose a non-empty file in one of the listed formats.");
    const all = many ? [...files, ...incoming] : incoming;
    if (
      all.length > 50 ||
      all.reduce((n, f) => n + f.size, 0) > 100 * 1024 * 1024
    )
      return warn("Choose up to 50 files totaling 100 MB or less.");
    setFiles(all);
  }
  function move(i: number, by: number) {
    clear();
    const next = [...files];
    next.splice(i + by, 0, ...next.splice(i, 1));
    setFiles(next);
  }
  function change(values: Partial<Options>) {
    clear();
    set({ ...options, ...values });
  }
  async function run() {
    clear();
    report("Preparing files…");
    try {
      const { convert } = await import("./convert");
      finish(await convert(mode, files, options, report));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      warn(
        /password/i.test(msg)
          ? "This file is password protected. Choose an unlocked copy."
          : /^(Choose|Could not|Cannot|Unsupported|Remove|Invalid|Document|No readable|The output)/.test(
                msg,
              )
            ? msg
            : "Unable to convert this file. Check that it opens correctly and matches the selected format.",
      );
    } finally {
      report("");
    }
  }
  return (
    <>
      <button
        className="converterOpen"
        aria-label="File converter"
        title="File converter"
        onClick={() => show(true)}
      >
        <ArrowRightLeft />
        <span>Converter</span>
      </button>
      {visible &&
        createPortal(
          <dialog
            ref={dialog}
            className="converter"
            aria-label="File converter"
            onCancel={(e) => {
              if (busy) e.preventDefault();
            }}
            onClose={() => {
              choose(mode);
              show(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDrag(false);
              accept(e.dataTransfer.files);
            }}
            onDragOver={(e) => e.preventDefault()}
          >
            <div className="cvHead">
              <button disabled={busy} onClick={() => dialog.current?.close()}>
                <ArrowLeft />
                Back to editor
              </button>
              <span>
                <ShieldCheck />
                Processed on this device
              </span>
            </div>
            <div className="cvBody">
              <h1>File converter</h1>
              <p>Convert documents and photos without uploading them.</p>
              <div className="cvGrid">
                <div className="cvTools">
                  {tools.map((t) => (
                    <button
                      key={t.mode}
                      disabled={busy}
                      aria-pressed={mode === t.mode}
                      onClick={() => {
                        if (mode !== t.mode) choose(t.mode);
                      }}
                    >
                      <t.icon color={t.color} />
                      {t.name}
                    </button>
                  ))}
                </div>
                <div className="cvWork">
                  <h2>{tool.name}</h2>
                  <p>{tool.description}</p>
                  <input
                    ref={input}
                    hidden
                    type="file"
                    id="convert-files"
                    multiple={many}
                    accept={tool.accept}
                    onChange={(e) => {
                      accept(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  <button
                    className={"cvDrop " + (drag ? "isOver" : "")}
                    disabled={busy}
                    onClick={() => input.current?.click()}
                    onDragEnter={() => setDrag(true)}
                    onDragLeave={() => setDrag(false)}
                  >
                    <UploadCloud />
                    <b>
                      {files.length
                        ? many
                          ? "Add more images"
                          : "Replace file"
                        : "Choose " +
                          (many ? "images" : "a file") +
                          " or drop here"}
                    </b>
                    <small>
                      {tool.accept
                        .replaceAll(".", "")
                        .toUpperCase()
                        .split(",")
                        .join(" · ")}{" "}
                      · 100 MB max
                    </small>
                  </button>
                  {files.length > 0 && (
                    <div className="cvFiles">
                      {files.map((file, i) => (
                        <div key={i}>
                          <b title={file.name}>{file.name}</b>
                          <small>{bytes(file.size)}</small>
                          {many && (
                            <>
                              <button
                                disabled={busy || !i}
                                title="Move up"
                                onClick={() => move(i, -1)}
                              >
                                <ArrowUp />
                              </button>
                              <button
                                disabled={busy || i === files.length - 1}
                                title="Move down"
                                onClick={() => move(i, 1)}
                              >
                                <ArrowDown />
                              </button>
                            </>
                          )}
                          <button
                            title="Remove file"
                            disabled={busy}
                            onClick={() => {
                              clear();
                              setFiles(files.filter((_, j) => i !== j));
                            }}
                          >
                            <X />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <fieldset disabled={busy}>
                    {many && (
                      <label>
                        Page size
                        <select
                          value={options.paper}
                          onChange={(e) => change({ paper: e.target.value })}
                        >
                          <option>Fit image</option>
                          <option>A4</option>
                        </select>
                      </label>
                    )}
                    {mode === "document" && (
                      <label>
                        Word layout
                        <select
                          value={options.layout ? "pages" : "text"}
                          onChange={(e) =>
                            change({ layout: e.target.value === "pages" })
                          }
                        >
                          <option value="text">Editable text</option>
                          <option value="pages">Page images</option>
                        </select>
                      </label>
                    )}
                    {mode === "compress" && (
                      <>
                        <label>
                          Compression method
                          <select
                            value={options.layout ? "flatten" : "keep"}
                            onChange={(e) =>
                              change({ layout: e.target.value === "flatten" })
                            }
                          >
                            <option value="keep">Keep selectable text</option>
                            <option value="flatten">
                              Flatten pages to images
                            </option>
                          </select>
                        </label>
                        {options.layout && (
                          <p>
                            Flattening removes text selection, links and
                            interactive fields. Best for scans.
                          </p>
                        )}
                        <label>
                          Target size (KB)
                          <input
                            type="number"
                            min="1"
                            placeholder="Auto"
                            value={options.target || ""}
                            onChange={(e) =>
                              change({
                                target: Math.max(
                                  0,
                                  Math.floor(+e.target.value),
                                ),
                              })
                            }
                          />
                        </label>
                      </>
                    )}
                    {mode === "reduce" && (
                      <div className="cvPair">
                        {(["target", "maxWidth"] as const).map((k) => (
                          <label key={k}>
                            {k === "target"
                              ? "Target size (KB)"
                              : "Max width (px)"}
                            <input
                              type="number"
                              min="1"
                              placeholder="Auto"
                              value={options[k] || ""}
                              onChange={(e) =>
                                change({
                                  [k]: Math.max(0, Math.floor(+e.target.value)),
                                })
                              }
                            />
                          </label>
                        ))}
                      </div>
                    )}
                    {(mode === "pages" ||
                      mode === "reduce" ||
                      mode === "compress") && (
                      <label>
                        JPEG quality · {options.quality}%
                        <input
                          type="range"
                          min="30"
                          max="100"
                          value={options.quality}
                          onChange={(e) => change({ quality: +e.target.value })}
                        />
                      </label>
                    )}
                  </fieldset>
                  {error && <p role="alert">{error}</p>}
                  {result ? (
                    <div className="cvDone">
                      <b>
                        <CheckCircle2 />
                        {result.name}
                      </b>
                      <p>
                        {bytes(result.blob.size)} · {result.note}
                      </p>
                      <a href={url} download={result.name}>
                        <Download />
                        Download {result.name.split(".").pop()?.toUpperCase()}
                      </a>
                      <button onClick={() => choose(mode)}>
                        Convert another
                      </button>
                    </div>
                  ) : (
                    <button
                      className="primary full"
                      disabled={!files.length || busy}
                      onClick={run}
                      aria-live="polite"
                    >
                      {busy ? (
                        <>
                          <LoaderCircle className="animate-spin" />
                          {status}
                        </>
                      ) : (
                        <>
                          {tool.action}
                          {files.length > 1 ? " · " + bytes(total) : ""}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
