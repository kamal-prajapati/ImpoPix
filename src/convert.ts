/// <reference types="vite/client" />
export type Mode =
  "word" | "document" | "images" | "pages" | "reduce" | "compress";
export type Options = {
  quality: number;
  target: number;
  maxWidth: number;
  paper: string;
  layout: boolean;
};
export type Result = { blob: Blob; name: string; note: string };
export type Progress = (value: string) => void;
export function jpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error("Could not encode this image."))),
      "image/jpeg",
      quality / 100,
    ),
  );
}
function canvasFor(image: ImageBitmap, scale: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}
async function reduce(file: File, options: Options, progress: Progress) {
  const image = await createImageBitmap(file);
  try {
    const limit = Math.min(options.target * 1024 || Infinity, file.size - 1);
    let scale = Math.min(
      1,
      (options.maxWidth || image.width) / image.width,
      Math.sqrt(16000000 / (image.width * image.height)),
      8192 / Math.max(image.width, image.height),
    );
    for (let i = 0; i < 15; i++) {
      const canvas = canvasFor(image, scale);
      progress(
        "Optimizing " + canvas.width + " × " + canvas.height + " pixels…",
      );
      let blob = await jpeg(canvas, options.quality);
      if (blob.size > limit) {
        let low = 25,
          high = options.quality;
        blob = await jpeg(canvas, low);
        if (blob.size <= limit) {
          while (high - low > 1) {
            const mid = Math.floor((low + high) / 2),
              candidate = await jpeg(canvas, mid);
            if (candidate.size <= limit) {
              low = mid;
              blob = candidate;
            } else high = mid;
          }
        }
      }
      if (blob.size <= limit && blob.size < file.size)
        return {
          blob,
          note:
            canvas.width +
            " × " +
            canvas.height +
            " px · " +
            Math.round((1 - blob.size / file.size) * 100) +
            "% smaller",
        };
      if (Math.max(canvas.width, canvas.height) <= 32) break;
      scale *= Math.min(0.85, Math.sqrt(limit / blob.size) * 0.95);
    }
    throw Error(
      "Could not reduce this file further. Try a smaller width or a different target size.",
    );
  } finally {
    image.close();
  }
}
async function imagesPdf(files: File[], paper: string, progress: Progress) {
  const { jsPDF } = await import("jspdf");
  let pdf: InstanceType<typeof jsPDF> | undefined;
  for (const [index, file] of files.entries()) {
    progress("Adding image " + (index + 1) + " of " + files.length);
    const image = await createImageBitmap(file);
    try {
      const canvas = canvasFor(
        image,
        Math.min(
          1,
          Math.sqrt(16000000 / (image.width * image.height)),
          8192 / Math.max(image.width, image.height),
        ),
      );
      const landscape = canvas.width > canvas.height;
      const orientation = landscape ? "landscape" : "portrait";
      const format =
        paper === "A4" ? "a4" : [canvas.width * 0.75, canvas.height * 0.75];
      if (!pdf) pdf = new jsPDF({ unit: "pt", format, orientation });
      else pdf.addPage(format, orientation);
      const w = pdf.internal.pageSize.getWidth(),
        h = pdf.internal.pageSize.getHeight();
      const scale = Math.min(w / canvas.width, h / canvas.height);
      const a = canvas.width * scale,
        b = canvas.height * scale;
      pdf.addImage(
        new Uint8Array(await (await jpeg(canvas, 95)).arrayBuffer()),
        "JPEG",
        (w - a) / 2,
        (h - b) / 2,
        a,
        b,
      );
    } finally {
      image.close();
    }
  }
  return pdf!.output("blob");
}
async function readPdf(
  file: File,
  mode: Mode,
  options: Options,
  progress: Progress,
  base: string,
): Promise<Result> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
  ).default;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 150)
      throw Error("Choose a PDF with 150 pages or fewer.");
    if (mode === "compress")
      return await (
        await import("./pdfReducer")
      ).reducePdf(file, pdf, options, progress, base);
    const word = mode === "document" ? await import("docx") : null;
    const zip = word ? null : new (await import("jszip")).default();
    const paragraphs: import("docx").Paragraph[] = [];
    let scans = 0,
      total = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      progress("Processing page " + i + " of " + pdf.numPages);
      const page = await pdf.getPage(i);
      try {
        if (word && !options.layout) {
          const content = await page.getTextContent();
          let text = "",
            lastY: number | undefined;
          for (const item of content.items) {
            if (!("str" in item)) continue;
            const y = item.transform[5];
            if (
              lastY !== undefined &&
              Math.abs(lastY - y) > Math.max(3, item.height * 0.55) &&
              !text.endsWith("\n")
            )
              text += "\n";
            text += item.str + (item.hasEOL ? "\n" : "");
            lastY = y;
          }
          if (text.trim()) {
            text
              .trim()
              .split(/\n+/)
              .forEach((line, j) =>
                paragraphs.push(
                  new word.Paragraph({
                    text: line,
                    pageBreakBefore: i > 1 && j === 0,
                    spacing: { after: 50 },
                  }),
                ),
              );
            continue;
          }
        }
        const unit = page.getViewport({ scale: 1 });
        const scale = Math.min(
          2.5,
          4096 / Math.max(unit.width, unit.height),
          Math.sqrt(12000000 / (unit.width * unit.height)),
        );
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvas, viewport }).promise;
        const blob = await jpeg(canvas, word ? 90 : options.quality);
        total += blob.size;
        if (total > 180000000)
          throw Error("The output is too large. Try a shorter PDF.");
        if (word) {
          scans++;
          const ratio = Math.min(600 / canvas.width, 835 / canvas.height);
          paragraphs.push(
            new word.Paragraph({
              pageBreakBefore: i > 1,
              children: [
                new word.ImageRun({
                  type: "jpg",
                  data: await blob.arrayBuffer(),
                  transformation: {
                    width: Math.round(canvas.width * ratio),
                    height: Math.round(canvas.height * ratio),
                  },
                }),
              ],
            }),
          );
        } else if (pdf.numPages === 1)
          return {
            blob,
            name: base + ".jpg",
            note: canvas.width + " × " + canvas.height + " px",
          };
        else zip!.file("page-" + String(i).padStart(3, "0") + ".jpg", blob);
      } finally {
        page.cleanup();
      }
    }
    if (word) {
      const doc = new word.Document({ sections: [{ children: paragraphs }] });
      return {
        blob: await word.Packer.toBlob(doc),
        name: base + ".docx",
        note: pdf.numPages + " pages processed · " + scans + " saved as images",
      };
    }
    return {
      blob: await zip!.generateAsync({ type: "blob" }),
      name: base + ".zip",
      note: pdf.numPages + " JPG images",
    };
  } finally {
    await task.destroy();
  }
}
export async function convert(
  mode: Mode,
  files: File[],
  options: Options,
  progress: Progress,
): Promise<Result> {
  const file = files[0],
    base = file.name.replace(/\.[^.]+$/, "") || "ImpoPix";
  if (mode === "reduce")
    return {
      ...(await reduce(file, options, progress)),
      name: base + "-reduced.jpg",
    };
  if (mode === "images")
    return {
      blob: await imagesPdf(files, options.paper, progress),
      note: files.length + " image(s) · " + options.paper,
      name: base + ".pdf",
    };
  if (mode === "word")
    return {
      ...(await (await import("./word")).wordPdf(file, progress)),
      name: base + ".pdf",
    };
  return readPdf(file, mode, options, progress, base);
}
