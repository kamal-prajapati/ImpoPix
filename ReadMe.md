# ImpoPix

A single-page browser photo editor built with TypeScript, React, Vite, Tailwind, Fabric.js and Zustand. Editing runs locally. No account, server-side image processing, Java or Python is needed.

## Development

Use Node.js 22.12+ and npm. Run `npm ci` on a fresh checkout, then `npm run dev`. Open the local URL printed by Vite.

- `npm run build` checks TypeScript and creates the production site in `dist/`.
- `npm run preview` serves that build locally.
- `node test.mjs` runs a Playwright smoke test with installed Google Chrome.

## File converter

Open **Converter** in the top toolbar (the two arrows on narrow screens). Select a tool, drop files or browse, adjust the options and run the conversion. Download the result before closing the converter or switching tools. Your design remains open in the editor.

| Tool | Output and limits |
| --- | --- |
| Word to PDF | A4 PDF with simplified layout. DOCX supports text and basic embedded pictures. Legacy Word 97–2003 DOC supports main text only. Tables, headers, fields, fonts and page breaks may change. Non-ASCII lines render as images. |
| PDF to Word | Modern DOCX. Editable mode extracts text and may lose columns, graphics and formatting. Pages without extractable text become images. Page images mode preserves the visual layout. No OCR. |
| JPG to PDF | One page per image. Reorder JPG, PNG or WebP files and choose A4 or Fit image. Transparent areas become white. |
| PDF to JPG | Single JPG or a ZIP of numbered pages. Adjust JPEG quality before conversion. |
| PDF size reducer | Keep selectable text by default or flatten pages for scans. Optional target in KB. The result reports savings and flags unmet targets. Flattening removes searchable text, links and interactive fields. Keep signed originals because rewriting a PDF can invalidate signatures. |
| Image size reducer | Smaller JPEG with optional size target in KB and maximum width. Compression may lower resolution. Transparent areas become white. |

The converter processes files locally. Use unlocked files and a current browser. Input limits are 100 MB in total, 50 images per batch and 150 PDF pages. Large files can exceed browser memory even within these limits.

## Editing

Open **Templates** and select a layout to replace the current page. Undo restores the previous layout. Double-click text to edit it. Select a photo frame and choose **Add photo** above the canvas, or double-click the frame. The editor center-crops the photo to fill that frame. Select **Replace photo** to swap pictures. Fill or delete unused placeholders before downloading.

Start with a white page or choose a size in Canvas. Resize page changes the page bounds and leaves objects at their existing sizes. Upload, drop or paste images. Paste plain text or add a heading and double-click it to edit. Use the corner handles to resize a selection. Crop values remove pixels from the edges of the original image before rotation or flipping.

Use **Fit page to content** above the canvas to resize the page to all visible objects. **Full page** restores the previous size and margins while keeping edits. Downloads use the page shown in the editor.

Click a tool again to collapse its panel. Select an object to duplicate, reorder or delete it from the top bar. Use Ctrl/Cmd with Z, Shift+Z, D or S for undo, redo, duplicate or save. Delete removes the selected object.

**File → Save draft** replaces the one editable draft in this browser's IndexedDB for this site. Save manually before leaving. Clearing site data removes the draft. Starting a new page replaces the current page.

Download exports a flattened PNG, JPG, JPEG or single-page raster PDF. JPG and JPEG differ only in filename extension. The page limit is 8192 pixels per side and 24 megapixels total. Large images and frequent edits can consume substantial browser memory.
