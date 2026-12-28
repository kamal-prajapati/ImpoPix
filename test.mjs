import { chromium } from "playwright";
import { testConverter } from "./converter-test.mjs";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const server = await createServer({ server: { host: "127.0.0.1" } });
await server.listen();
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => console.error(e));
  await page.goto(server.resolvedUrls.local[0]);
  await testConverter(page);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Text");
  await click("Add body text");
  const textMetrics = () =>
    page.evaluate(async () => {
      const { c } = await import("/src/editor.ts");
      const o = c.getActiveObject();
      const { x, y } = o.oCoords.br;
      return {
        x,
        y,
        width: o.width,
        height: o.height,
        mt: { x: o.oCoords.mt.x, y: o.oCoords.mt.y },
        mb: { x: o.oCoords.mb.x, y: o.oCoords.mb.y },
        size: [o.fontSize, o.scaleX, o.scaleY],
      };
    });
  const initial = await textMetrics();
  const bounds = await page.locator(".upper-canvas").boundingBox();
  await page.mouse.move(bounds.x + initial.x, bounds.y + initial.y);
  await page.mouse.down();
  await page.mouse.move(bounds.x + initial.x + 50, bounds.y + initial.y + 30, {
    steps: 5,
  });
  await page.mouse.up();
  const wider = await textMetrics();
  assert.ok(wider.width > initial.width);
  assert.deepEqual(wider.size, initial.size);
  const widthField = page.getByLabel("Width", { exact: true });
  await widthField.fill("110");
  await widthField.press("Enter");
  const wrapped = await textMetrics();
  assert.ok(wrapped.height > initial.height);
  assert.deepEqual(wrapped.size, initial.size);
  for (const edge of ["mb", "mt"]) {
    const before = await textMetrics();
    const { x, y } = before[edge];
    await page.mouse.move(bounds.x + x, bounds.y + y);
    await page.mouse.down();
    await page.mouse.move(
      bounds.x + x,
      bounds.y + y + (edge === "mt" ? -30 : 30),
      { steps: 5 },
    );
    await page.mouse.up();
    const after = await textMetrics();
    assert.ok(after.height > before.height, edge);
    assert.equal(after.width, before.width);
    assert.deepEqual(after.size, initial.size);
  }
  await page.reload();
  const source = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 100;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "red";
    ctx.fillRect(0, 0, 80, 100);
    ctx.fillStyle = "blue";
    ctx.fillRect(80, 0, 80, 100);
    return canvas.toDataURL().split(",")[1];
  });
  await page.locator("#files").setInputFiles({
    name: "split.png",
    mimeType: "image/png",
    buffer: Buffer.from(source, "base64"),
  });
  const crop = () => page.locator("aside").getByText("Crop image").click();
  await crop();
  const box = await page.locator(".cropPreview").boundingBox();
  await page.mouse.move(box.x + 3, box.y + 3);
  await page.mouse.down();
  await page.mouse.move(box.x + 3 + box.width / 2, box.y + 3);
  await page.mouse.up();
  assert.equal(
    await page.getByLabel("Left", { exact: true }).inputValue(),
    "80",
  );
  await click("Apply crop");
  const pixels = () =>
    page
      .locator(".lower-canvas")
      .evaluate((el) =>
        [0.25, 0.75].map((x) =>
          Array.from(
            el.getContext("2d").getImageData(el.width * x, el.height / 2, 1, 1)
              .data,
          ),
        ),
      );
  const cropped = [
    [255, 255, 255, 255],
    [0, 0, 255, 255],
  ];
  await page.waitForFunction(
    () =>
      document
        .querySelector(".lower-canvas")
        .getContext("2d")
        .getImageData(5, 5, 1, 1).data[1] === 255,
  );
  assert.deepEqual(await pixels(), cropped);
  await click("Download");
  const pending = page.waitForEvent("download");
  await click("Download PNG");
  const png = await readFile(await (await pending).path());
  assert.deepEqual(
    await page.evaluate(async (data) => {
      const img = new Image();
      img.src = "data:image/png;base64," + data;
      await img.decode();
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.canvas.width = img.width;
      ctx.canvas.height = img.height;
      ctx.drawImage(img, 0, 0);
      return [0.25, 0.75].map((x) =>
        Array.from(ctx.getImageData(x * img.width, img.height / 2, 1, 1).data),
      );
    }, png.toString("base64")),
    cropped,
  );
  await click("Fit page to content");
  await page.locator(".bar").getByText("800 × 1000 px").waitFor();
  assert.deepEqual(await pixels(), [cropped[1], cropped[1]]);
  await click("Download");
  await page
    .locator("dialog")
    .getByText(/800 × 1000 px/)
    .waitFor();
  const fitted = page.waitForEvent("download");
  await click("Download PNG");
  const trimmed = await readFile(await (await fitted).path());
  assert.deepEqual(
    [trimmed.readUInt32BE(16), trimmed.readUInt32BE(20)],
    [800, 1000],
  );
  assert.deepEqual(
    await page.evaluate(async (data) => {
      const img = new Image();
      img.src = "data:image/png;base64," + data;
      await img.decode();
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.canvas.width = img.width;
      ctx.canvas.height = img.height;
      ctx.drawImage(img, 0, 0);
      return [
        [0, 0],
        [799, 0],
        [0, 999],
        [799, 999],
      ].map(([x, y]) => {
        const [r, g, b, a] = ctx.getImageData(x, y, 1, 1).data;
        // Scaling can blend the red/blue boundary. White padding adds green.
        return [b > r, g, a];
      });
    }, trimmed.toString("base64")),
    Array(4).fill([true, 0, 255]),
  );
  await click("Full page");
  assert.equal(
    await page
      .getByRole("button", { name: "Full page" })
      .getAttribute("aria-pressed"),
    "true",
  );
  await click("Download");
  const normal = page.waitForEvent("download");
  await click("Download PNG");
  const full = await readFile(await (await normal).path());
  assert.deepEqual(
    [full.readUInt32BE(16), full.readUInt32BE(20)],
    [1600, 1000],
  );
  await click("Fit page to content");
  await page.locator(".bar").getByText("800 × 1000 px").waitFor();
  await click("Undo");
  await page.locator(".bar").getByText("1600 × 1000 px").waitFor();
  assert.deepEqual(await pixels(), cropped);
  await page.reload();
  await page.locator(".preset").filter({ hasText: "Square" }).click();
  await click("Text");
  await click("Add a heading");
  await click("Duplicate");
  await click("Undo");
  await click("Redo");
  await click("Zoom in");
  for (const fmt of ["png", "jpg", "jpeg", "pdf"]) {
    await click("Download");
    await page.locator("dialog select").selectOption(fmt);
    const event = page.waitForEvent("download");
    await click("Download " + fmt.toUpperCase());
    const file = await event;
    const data = await readFile(await file.path());
    console.log(fmt, data.length);
    if (fmt === "pdf") assert.equal(data.toString("ascii", 0, 4), "%PDF");
    else {
      const size = await page.evaluate(
        async (src) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          return [img.width, img.height];
        },
        "data:image/" +
          (fmt === "png" ? "png" : "jpeg") +
          ";base64," +
          data.toString("base64"),
      );
      assert.deepEqual(size, [1080, 1080]);
    }
    if (fmt === "png")
      await page.locator("#files").setInputFiles({
        name: "photo.png",
        mimeType: "image/png",
        buffer: data,
      });
  }
  await click("Sepia");
  await crop();
  await page.getByLabel("Top", { exact: true }).fill("100");
  await click("Apply crop");
  await page.keyboard.press("Control+s");
  await page.getByText("Draft saved in this browser").waitFor();
  await page.reload();
  await page.locator("summary").click();
  await click("Open saved draft");
  await page.getByText("1080 × 1080 px").waitFor();
  await page.reload();
  await click("Templates");
  assert.equal(await page.locator(".templateCard").count(), 8);
  await click("Blank book");
  await click("Download");
  const blankDownload = page.waitForEvent("download");
  await click("Download PNG");
  const blankFile = await blankDownload;
  const blank = await readFile(await blankFile.path());
  assert.deepEqual(
    [blank.readUInt32BE(16), blank.readUInt32BE(20)],
    [1080, 1350],
  );
  if (process.env.BOOK_PREVIEW) await blankFile.saveAs("blank-book.png");
  await click("Text");
  await click("Add a heading");
  await click("Delete");
  await page.reload();
  await click("Templates");
  await click("Christmas book");
  await click("Download");
  const bookDownload = page.waitForEvent("download");
  await click("Download PNG");
  const book = await readFile(await (await bookDownload).path());
  assert.deepEqual(
    [book.readUInt32BE(16), book.readUInt32BE(20)],
    [1080, 1350],
  );
  if (process.env.BOOK_PREVIEW)
    await (await bookDownload).saveAs("book-preview.png");
  const bookCanvas = page.locator(".upper-canvas");
  const bookSize = await bookCanvas.boundingBox();
  await bookCanvas.click({
    position: { x: bookSize.width * 0.77, y: bookSize.height * 0.36 },
  });
  await page.locator("#replace-photo").setInputFiles({
    name: "photo.png",
    mimeType: "image/png",
    buffer: Buffer.from(source, "base64"),
  });
  await page.getByText("Replace photo").waitFor();
  await page.reload();
  await click("Templates");
  await click("Birthday card");
  const sheet = page.locator(".upper-canvas");
  const size = await sheet.boundingBox();
  await sheet.dblclick({
    position: { x: size.width * 0.5, y: size.height * 0.12 },
  });
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Happy Anniversary");
  await sheet.click({
    position: { x: size.width * 0.5, y: size.height * 0.5 },
  });
  const chooser = page.waitForEvent("filechooser");
  await click("Add photo");
  await (
    await chooser
  ).setFiles({
    name: "split.png",
    mimeType: "image/png",
    buffer: Buffer.from(source, "base64"),
  });
  await page.getByText("Replace photo").waitFor();
  assert.deepEqual(await pixels(), [
    [255, 0, 0, 255],
    [0, 0, 255, 255],
  ]);
  await click("Layers");
  await page.getByText(/Happy Anniver/).waitFor();
  await click("Undo");
  await page.locator("output").waitFor({ state: "hidden" });
  await sheet.click({
    position: { x: size.width * 0.5, y: size.height * 0.5 },
  });
  await page.getByText("Add photo", { exact: true }).waitFor();
  await page.reload();
  await click("Templates");
  await click("Travel postcard");
  await click("Undo");
  await page.locator(".empty").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await click("Shapes");
  await click("Circle");
  await click("Layers");
  console.log("Passed");
} finally {
  await browser?.close();
  await server.close();
}
