import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { Document, Paragraph, Packer } from "docx";
import { jsPDF } from "jspdf";
import CFB from "cfb";
import { PDFDocument } from "pdf-lib";

export async function testConverter(page) {
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("File converter");
  const form = page.locator("dialog.converter");
  const input = page.locator("#convert-files");
  async function run(mode, action, files) {
    await click(mode);
    await input.setInputFiles(files);
    await click(action);
    await form
      .locator("a[download],[role=alert]")
      .first()
      .waitFor({ timeout: 30000 });
    if (await form.locator("[role=alert]").count())
      throw Error(await form.innerText());
    const download = page.waitForEvent("download");
    await form.locator("a[download]").click();
    const result = await download;
    console.log(mode, result.suggestedFilename());
    return readFile(await result.path());
  }
  const word = await Packer.toBuffer(
    new Document({
      sections: [{ children: [new Paragraph("ImpoPix sample document")] }],
    }),
  );
  const docPdf = await run("Word to PDF", "Create PDF", {
    name: "letter.docx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: word,
  });
  assert.equal(docPdf.toString("ascii", 0, 5), "%PDF-");
  const pdfFile = (buffer) => ({
    name: "sample.pdf",
    mimeType: "application/pdf",
    buffer,
  });
  const doc = await run("PDF to Word", "Create DOCX", pdfFile(docPdf));
  const zip = await JSZip.loadAsync(doc);
  assert.match(
    await zip.file("word/document.xml").async("string"),
    /ImpoPix sample document/,
  );
  const content = "Classic document";
  const binary = Buffer.alloc(4096),
    table = Buffer.alloc(4096);
  binary.writeUInt16LE(0xa5ec);
  binary.writeUInt32LE(content.length, 76);
  binary.write(content, 1024, "utf16le");
  table[0] = 2;
  table.writeUInt32LE(16, 1);
  table.writeUInt32LE(content.length, 9);
  table.writeUInt32LE(1024, 15);
  const cf = CFB.utils.cfb_new();
  CFB.utils.cfb_add(cf, "WordDocument", binary);
  CFB.utils.cfb_add(cf, "0Table", table);
  const legacy = await run("Word to PDF", "Create PDF", {
    name: "legacy.doc",
    mimeType: "application/msword",
    buffer: CFB.write(cf, { type: "buffer" }),
  });
  assert.equal(legacy.toString("ascii", 0, 5), "%PDF-");
  const testPdf = new jsPDF();
  testPdf.text("Photo sample", 10, 50);
  const original = Buffer.from(testPdf.output("arraybuffer"));
  const reduced = await run(
    "PDF size reducer",
    "Reduce PDF",
    pdfFile(original),
  );
  assert.ok(reduced.length < original.length);
  const after = await run("PDF to Word", "Create DOCX", pdfFile(reduced));
  assert.match(
    await (
      await JSZip.loadAsync(after)
    )
      .file("word/document.xml")
      .async("string"),
    /Photo sample/,
  );
  const single = await run(
    "PDF to JPG",
    "Create JPG files",
    pdfFile(Buffer.from(testPdf.output("arraybuffer"))),
  );
  assert.equal(single.readUInt16BE(0), 0xffd8);
  const photo = { name: "sample.jpg", mimeType: "image/jpeg", buffer: single };
  const combined = await run("JPG to PDF", /Create PDF/, [
    photo,
    { ...photo, name: "second.jpg" },
  ]);
  assert.equal(combined.toString("ascii", 0, 5), "%PDF-");
  await click("PDF size reducer");
  await form.getByLabel("Compression method").selectOption("flatten");
  await form.getByLabel("Target size (KB)").fill("1");
  const flat = await run("PDF size reducer", "Reduce PDF", pdfFile(combined));
  assert.ok(flat.length < combined.length);
  await form.getByText(/Target not reached/).waitFor();
  const sourcePdf = await PDFDocument.load(combined),
    flatPdf = await PDFDocument.load(flat);
  assert.deepEqual(
    flatPdf.getPages().map((p) => p.getSize()),
    sourcePdf.getPages().map((p) => p.getSize()),
  );
  const pages = await run("PDF to JPG", "Create JPG files", pdfFile(combined));
  assert.equal(Object.keys((await JSZip.loadAsync(pages)).files).length, 2);
  const scans = await run("PDF to Word", "Create DOCX", pdfFile(combined));
  assert.match(
    await (
      await JSZip.loadAsync(scans)
    )
      .file("word/document.xml")
      .async("string"),
    /drawing/,
  );
  await click("Image size reducer");
  await form.getByLabel("Target size (KB)").fill("15");
  const small = await run("Image size reducer", "Reduce size", photo);
  assert.ok(small.length < single.length && small.length <= 15 * 1024);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await form.evaluate((d) => d.scrollWidth <= d.clientWidth));
  await click("Back to editor");
  await page.setViewportSize({ width: 1280, height: 720 });
}
