import type { Progress } from "./convert";
import JSZip from "jszip";
import { jsPDF } from "jspdf";

// Read the main text story of Word 97–2003 files. Never execute document macros.
async function legacy(data: Uint8Array) {
  const CFB = await import("cfb");
  const container = CFB.read(data, { type: "array" });
  function stream(name: string) {
    const entry = CFB.find(container, name);
    if (!entry)
      throw Error("Cannot read this DOC. Save it as DOCX and try again.");
    const bytes = new Uint8Array(entry.content);
    return new DataView(bytes.buffer);
  }
  const doc = stream("WordDocument");
  const flags = doc.getUint16(10, true);
  if (flags & 0x100) throw Error("Remove the Word password before converting.");
  const table = stream(flags & 0x200 ? "1Table" : "0Table");
  const count = doc.getUint32(76, true);
  let pos = doc.getUint32(418, true);
  while (table.getUint8(pos) === 1) pos += 3 + table.getUint16(pos + 1, true);
  if (table.getUint8(pos) !== 2)
    throw Error("Unsupported DOC version. Save as DOCX first.");
  const pieces = (table.getUint32(pos + 1, true) - 4) / 12;
  pos += 5;
  if (
    !Number.isInteger(pieces) ||
    pieces < 1 ||
    pieces > 100000 ||
    count > 5000000
  )
    throw Error("Invalid or oversized Word document.");
  let text = "";
  for (let i = 0; i < pieces; i++) {
    const start = table.getUint32(pos + i * 4, true);
    if (start >= count) break;
    const end = Math.min(count, table.getUint32(pos + i * 4 + 4, true));
    const fc = table.getUint32(pos + 4 * (pieces + 1) + 8 * i + 2, true);
    const narrow = Boolean(fc & 0x40000000);
    const offset = (fc & 0x3fffffff) / (narrow ? 2 : 1);
    const bytes = new Uint8Array(
      doc.buffer,
      offset,
      (end - start) * (narrow ? 1 : 2),
    );
    text += new TextDecoder(narrow ? "windows-1252" : "utf-16le").decode(bytes);
  }
  return text
    .replace(/\x13[^\x14\x15]*\x14/g, "")
    .replace(/[\x00-\x08\x0e-\x1f]/g, "")
    .split(/[\r\n\v]/);
}

type Block = {
  text: string;
  size: number;
  bold: boolean;
  align: string;
  image?: JSZip.JSZipObject;
  breakPage?: boolean;
};
function xml(source: string) {
  const doc = new DOMParser().parseFromString(source, "application/xml");
  if (doc.querySelector("parsererror"))
    throw Error("Could not read the Word document.");
  return doc;
}
async function blocks(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] !== 80 || bytes[1] !== 75)
    return (await legacy(bytes)).map((text): Block => ({
      text,
      size: 12,
      bold: false,
      align: "left",
    }));
  const zip = await JSZip.loadAsync(bytes);
  const main = zip.file("word/document.xml");
  if (!main) throw Error("Choose a valid Word document.");
  const body = xml(await main.async("string"));
  const relations = zip.file("word/_rels/document.xml.rels");
  const paths = new Map<string, string>();
  if (relations)
    for (const rel of xml(
      await relations.async("string"),
    ).getElementsByTagNameNS("*", "Relationship")) {
      const path = rel.getAttribute("Target") || "";
      if (path.startsWith("media/"))
        paths.set(rel.getAttribute("Id") || "", "word/" + path);
    }
  const out: Block[] = [];
  for (const p of body.getElementsByTagNameNS("*", "p")) {
    const first = (tag: string) => p.getElementsByTagNameNS("*", tag)[0];
    const val = (tag: string) => first(tag)?.getAttribute("w:val") || "";
    const heading = /heading|title/i.test(val("pStyle"));
    const size = Math.min(
      48,
      Math.max(8, Number(val("sz")) / 2 || (heading ? 20 : 12)),
    );
    const bold = heading || (!!first("b") && val("b") !== "0");
    const align = val("jc");
    let text = "";
    for (const node of p.getElementsByTagName("*")) {
      if (node.localName === "t") text += node.textContent;
      if (node.localName === "tab") text += "    ";
      if (node.localName === "br") {
        out.push({
          text,
          size,
          bold,
          align,
          breakPage: node.getAttribute("w:type") === "page",
        });
        text = "";
      }
      if (node.localName === "blip") {
        const image = zip.file(
          paths.get(node.getAttribute("r:embed") || "") || "",
        );
        if (image) out.push({ image, text: "", size, bold, align });
      }
    }
    out.push({ text, size, bold, align });
  }
  return out;
}
export async function wordPdf(file: File, progress: Progress) {
  progress("Reading Word document…");
  const parts = await blocks(file);
  if (!parts.some((b) => b.image || b.text.trim()))
    throw Error("No readable document content found.");
  const pdf = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const margin = 48,
    width = pdf.internal.pageSize.width - margin * 2,
    bottom = pdf.internal.pageSize.height - margin;
  let y = margin;
  function next() {
    if (pdf.getNumberOfPages() >= 150)
      throw Error("Document exceeds the 150-page limit.");
    pdf.addPage();
    y = margin;
  }
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  let skipped = 0;
  for (const part of parts) {
    if (part.image) {
      try {
        const img = await createImageBitmap(await part.image.async("blob"));
        try {
          const scale = Math.min(
            width / img.width,
            (bottom - margin - 10) / img.height,
            0.75,
          );
          const w = img.width * scale,
            h = img.height * scale;
          if (y + h > bottom) next();
          canvas.width = Math.ceil(w * 2);
          canvas.height = Math.ceil(h * 2);
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          pdf.addImage(canvas, "JPEG", margin + (width - w) / 2, y, w, h);
          y += h + 8;
        } finally {
          img.close();
        }
      } catch {
        skipped++;
      }
      continue;
    }
    const { size, bold, align, text } = part;
    const font = (bold ? "bold " : "") + size + "px Arial";
    ctx.font = font;
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    const unicode = /[^\x20-\x7e]/.test(text);
    const lines: string[] = [];
    if (unicode) {
      let line = "";
      for (const word of text.split(/\s+/)) {
        if (line && ctx.measureText(line + " " + word).width > width) {
          lines.push(line);
          line = "";
        }
        line += (line ? " " : "") + word;
      }
      lines.push(line);
    } else lines.push(...pdf.splitTextToSize(text || " ", width));
    const height = size * 1.55;
    for (const line of lines) {
      if (y + height > bottom) next();
      const x = align === "center" ? width / 2 : align === "right" ? width : 0;
      if (unicode) {
        canvas.width = Math.ceil(width * 2);
        canvas.height = Math.ceil(height * 2);
        ctx.scale(2, 2);
        ctx.font = font;
        ctx.fillStyle = "#111";
        ctx.textAlign =
          align === "center" ? "center" : align === "right" ? "right" : "left";
        ctx.fillText(line, x, size * 1.1, width);
        pdf.addImage(canvas, "PNG", margin, y, width, height);
      } else
        pdf.text(line, x + margin, y + size, {
          align:
            align === "center"
              ? "center"
              : align === "right"
                ? "right"
                : "left",
        });
      y += height;
    }
    y += 4;
    if (part.breakPage) next();
  }
  return {
    blob: pdf.output("blob"),
    note:
      pdf.getNumberOfPages() +
      " page(s) · A4" +
      (skipped ? " · " + skipped + " unsupported images skipped" : ""),
  };
}
