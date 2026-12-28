import {
  Circle,
  Group,
  Rect,
  StaticCanvas,
  Textbox,
  Triangle,
  type FabricObject,
} from "fabric";
import { useLayoutEffect, useRef } from "react";
import { c, resize, tool, notify } from "./editor";
import { blankBookObjects, bookObjects } from "./Book";

function block(
  left: number,
  top: number,
  width: number,
  height: number,
  fill: string,
) {
  return new Rect({ left, top, width, height, fill, strokeWidth: 0 });
}
function text(
  value: string,
  left: number,
  top: number,
  width: number,
  fontSize: number,
  fill: string,
  style = "bold",
  textAlign = "center",
) {
  return new Textbox(value, {
    left,
    top,
    width,
    fontSize,
    fill,
    textAlign,
    lineHeight: 1.02,
    strokeWidth: 0,
    fontFamily: style === "serif" ? "Georgia" : "Arial",
    fontWeight: style === "bold" ? "bold" : "normal",
  });
}
function dot(left: number, top: number, radius: number, fill: string) {
  return new Circle({ left, top, radius, fill, strokeWidth: 0 });
}
function photo(
  left: number,
  top: number,
  width: number,
  height: number,
  sky = "#bbdedb",
  far = "#6baba7",
  near = "#316c70",
) {
  const unit = Math.min(width, height);
  const mountain = (x: number, size: number, fill: string) =>
    new Triangle({
      left: x,
      top: height - size,
      width: width * 0.72,
      height: size,
      strokeWidth: 0,
      fill,
    });
  return new Group(
    [
      block(0, 0, width, height, sky),
      dot(width * 0.64, height * 0.14, unit * 0.09, "#fff2c9"),
      mountain(width * 0.28, height * 0.57, far),
      mountain(0, height * 0.73, near),
      block(
        width * 0.5 - unit * 0.24,
        height * 0.5 - unit * 0.063,
        unit * 0.48,
        unit * 0.126,
        "#ffffff",
      ),
      text(
        "+ Add photo",
        0,
        height * 0.5 - unit * 0.032,
        width,
        unit * 0.057,
        "#162431",
      ),
    ],
    { left, top, strokeWidth: 0 },
  );
}

type Design = {
  name: string;
  width: number;
  height: number;
  bg: string;
  objects: () => FabricObject[];
};
const designs: Design[] = [
  {
    name: "Blank book",
    width: 1080,
    height: 1350,
    bg: "#24140c",
    objects: blankBookObjects,
  },
  {
    name: "Christmas book",
    width: 1080,
    height: 1350,
    bg: "#24140c",
    objects: bookObjects,
  },
  {
    name: "Birthday card",
    width: 1080,
    height: 1080,
    bg: "#ffeedb",
    objects: () => [
      dot(42, 45, 33, "#fa734f"),
      dot(962, 156, 25, "#f5af20"),
      text("Happy Birthday!", 55, 59, 970, 112, "#a43551", "serif"),
      photo(95, 232, 890, 600, "#f7c6c7", "#dc8298", "#a43551"),
      text("YOUR NAME", 60, 866, 960, 76, "#a43551"),
      text(
        "Wishing you a beautiful year ahead",
        60,
        972,
        960,
        36,
        "#75384b",
        "normal",
      ),
    ],
  },
  {
    name: "Travel postcard",
    width: 1600,
    height: 1000,
    bg: "#f8f4e8",
    objects: () => [
      photo(56, 56, 900, 888),
      block(1030, 145, 340, 9, "#d36639"),
      text("POSTCARD   /   01", 1030, 190, 520, 37, "#b6502b", "bold", "left"),
      text("A little\nescape", 1020, 315, 555, 144, "#1b4c45", "serif", "left"),
      text("Your destination", 1030, 797, 525, 52, "#1b4c45", "normal", "left"),
    ],
  },
  {
    name: "Sale post",
    width: 1080,
    height: 1080,
    bg: "#161530",
    objects: () => [
      text("YOUR STORE", 50, 49, 980, 42, "#ffffff"),
      text("50% OFF", 30, 110, 1020, 190, "#dfff69"),
      photo(65, 355, 950, 514, "#cdc4ff", "#9382de", "#5947ad"),
      block(65, 907, 950, 110, "#dfff69"),
      text("SHOP NOW", 65, 930, 950, 56, "#161530"),
    ],
  },
  {
    name: "Wedding invitation",
    width: 1080,
    height: 1500,
    bg: "#f9f3ed",
    objects: () => [
      text("TOGETHER WITH OUR FAMILIES", 50, 76, 980, 38, "#695b43", "normal"),
      photo(100, 190, 880, 680, "#e3ddca", "#abb39b", "#667d67"),
      text("Avery & Sam", 25, 936, 1030, 126, "#344e40", "serif"),
      block(370, 1142, 340, 4, "#ab8f5c"),
      text("12 OCTOBER  •  5 PM", 50, 1210, 980, 50, "#344e40"),
      text("Garden Hall, Your City", 50, 1325, 980, 48, "#695b43", "serif"),
    ],
  },
  {
    name: "Photo collage",
    width: 1080,
    height: 1080,
    bg: "#fffaf3",
    objects: () => [
      photo(40, 40, 490, 760),
      photo(550, 40, 490, 370, "#ffd09e", "#f59771", "#ad5941"),
      photo(550, 430, 490, 370, "#dfd9f8", "#a19bcd", "#5b5585"),
      text("Little moments", 35, 840, 1010, 109, "#302943", "serif"),
      text("YOUR CAPTION HERE", 35, 992, 1010, 32, "#695a70"),
    ],
  },
  {
    name: "Video thumbnail",
    width: 1280,
    height: 720,
    bg: "#1a2840",
    objects: () => [
      photo(660, 0, 620, 720, "#bdddfd", "#6494df", "#3862a8"),
      block(58, 68, 270, 66, "#ffcf36"),
      text("EPISODE 01", 58, 82, 270, 34, "#14233c"),
      text("YOUR\nTITLE", 48, 183, 600, 158, "#ffffff", "bold", "left"),
      text("Add your subtitle", 58, 594, 570, 51, "#ffcf36", "normal", "left"),
    ],
  },
];
function Card({ design }: { design: Design }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const zoom = 400 / design.width;
    const preview = new StaticCanvas(ref.current!, {
      width: 400,
      height: Math.round(design.height * zoom),
      backgroundColor: design.bg,
      enableRetinaScaling: false,
      renderOnAddRemove: false,
    });
    preview.setZoom(zoom);
    preview.add(...design.objects());
    preview.renderAll();
    return () => {
      void preview.dispose();
    };
  }, [design]);
  function apply() {
    if (
      c.size() &&
      !confirm("Replace this page with the template? You can undo this change.")
    )
      return;
    tool("Templates");
    c.discardActiveObject();
    c.clear();
    c.backgroundColor = design.bg;
    c.add(...design.objects());
    resize(design.width, design.height, undefined, true);
    notify(
      design.objects === blankBookObjects
        ? "Use Text or Image to add your own content."
        : "Double-click text to edit or a photo frame to add a picture.",
    );
  }
  return (
    <button className="templateCard" onClick={apply} aria-label={design.name}>
      <canvas ref={ref} aria-hidden="true" />
      <b>{design.name}</b>
      <small>
        {design.width} × {design.height} px
      </small>
    </button>
  );
}
export function Templates() {
  return (
    <>
      <p>
        Choose a layout. Double-click text to edit it. Select a frame and choose{" "}
        <b>Add photo</b> above the canvas.
      </p>
      {designs.map((design) => (
        <Card key={design.name} design={design} />
      ))}
    </>
  );
}
