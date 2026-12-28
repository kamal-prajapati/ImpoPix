import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from "pdf-lib";
import { jpeg, type Options, type Progress } from "./convert";

const key = PDFName.of;
async function compact(file: File, quality: number, progress: Progress) {
  const pdf = await PDFDocument.load(await file.arrayBuffer(), {
    updateMetadata: false,
  });
  if (pdf.getPageCount() > 150)
    throw Error("Choose a PDF with 150 pages or fewer.");
  const entries = pdf.context.enumerateIndirectObjects();
  let photos = 0;
  for (const [ref, obj] of entries) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict,
      data = obj.getContents();
    const filter = dict.get(key("Filter"));
    if (!filter && !dict.has(key("DecodeParms")) && data.length > 128) {
      const stream = new Blob([new Uint8Array(data)])
        .stream()
        .pipeThrough(new CompressionStream("deflate"));
      const compressed = new Uint8Array(
        await new Response(stream).arrayBuffer(),
      );
      if (compressed.length + 32 < data.length) {
        dict.set(key("Filter"), key("FlateDecode"));
        pdf.context.assign(ref, PDFRawStream.of(dict, compressed));
      }
      continue;
    }
    // Leave masked, indexed, CMYK and specially decoded images untouched.
    if (
      filter !== key("DCTDecode") ||
      dict.get(key("Subtype")) !== key("Image") ||
      dict.get(key("ColorSpace")) !== key("DeviceRGB") ||
      ["Mask", "SMask", "Decode", "DecodeParms"].some((k) => dict.has(key(k)))
    )
      continue;
    progress("Optimizing photo " + ++photos + "…");
    const image = await createImageBitmap(
      new Blob([new Uint8Array(data)], { type: "image/jpeg" }),
      { imageOrientation: "none" },
    ).catch(() => null);
    if (!image) continue;
    try {
      const canvas = document.createElement("canvas");
      const scale = Math.min(
        1,
        (quality * 32) / Math.max(image.width, image.height),
      );
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas
        .getContext("2d")!
        .drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await jpeg(canvas, quality);
      if (blob.size < data.length) {
        dict.set(key("Width"), PDFNumber.of(canvas.width));
        dict.set(key("Height"), PDFNumber.of(canvas.height));
        pdf.context.assign(
          ref,
          PDFRawStream.of(dict, new Uint8Array(await blob.arrayBuffer())),
        );
      }
    } finally {
      image.close();
    }
  }
  progress("Packing PDF…");
  return new Blob(
    [
      new Uint8Array(
        await pdf.save({
          useObjectStreams: true,
          updateFieldAppearances: false,
        }),
      ),
    ],
    { type: "application/pdf" },
  );
}

async function flatten(
  pdf: import("pdfjs-dist").PDFDocumentProxy,
  quality: number,
  scale: number,
  progress: Progress,
) {
  const result = await PDFDocument.create();
  let total = 0;
  for (let i = 1; i <= pdf.numPages; i++) {
    progress("Compressing page " + i + " of " + pdf.numPages + "…");
    const page = await pdf.getPage(i);
    const canvas = document.createElement("canvas");
    try {
      const { width, height } = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(
          scale,
          4096 / Math.max(width, height),
          Math.sqrt(10000000 / (width * height)),
        ),
      });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const blob = await jpeg(canvas, quality);
      total += blob.size;
      if (total > 150000000)
        throw Error(
          "The output is too large. Lower the quality or use a shorter PDF.",
        );
      const image = await result.embedJpg(await blob.arrayBuffer());
      result.addPage([width, height]).drawImage(image, { width, height });
    } finally {
      canvas.width = 0;
      page.cleanup();
    }
  }
  return new Blob([new Uint8Array(await result.save())], {
    type: "application/pdf",
  });
}

export async function reducePdf(
  file: File,
  pdf: import("pdfjs-dist").PDFDocumentProxy,
  options: Options,
  progress: Progress,
  base: string,
) {
  const limit = Math.min(file.size - 1, options.target * 1024 || Infinity);
  let best: Blob | undefined;
  let scale = 2,
    quality = options.quality;
  for (let i = 0; i < 5; i++) {
    const blob = options.layout
      ? await flatten(pdf, quality, scale, progress)
      : await compact(file, quality, progress);
    if (!best || blob.size < best.size) best = blob;
    if (blob.size <= limit) break;
    if (!options.layout && (quality <= 30 || !options.target)) break;
    const factor = Math.max(0.45, Math.min(0.85, Math.sqrt(limit / blob.size)));
    if (options.layout && scale <= 0.7) break;
    scale = Math.max(0.7, scale * factor);
    quality = Math.max(30, Math.floor(quality * factor));
  }
  if (!best || best.size >= file.size)
    throw Error(
      "Could not make this PDF smaller. " +
        (options.layout
          ? "Try lowering the quality."
          : "Try the flattened pages option for image-heavy files."),
    );
  const savings = ((1 - best.size / file.size) * 100).toFixed(1);
  return {
    blob: best,
    name: base + "-reduced.pdf",
    note:
      savings +
      "% smaller" +
      (best.size > limit ? " · Target not reached" : "") +
      (options.layout ? " · Flattened pages" : ""),
  };
}
