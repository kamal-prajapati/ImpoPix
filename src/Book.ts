import {
  Circle,
  Gradient,
  Group,
  Path,
  Rect,
  Shadow,
  Textbox,
  type FabricObject,
} from "fabric";

const red = "#780e18",
  gold = "#c38a2e",
  ink = "#302117",
  cream = "#fff9ec";
function box(
  left: number,
  top: number,
  width: number,
  height: number,
  fill: string,
  rx = 0,
  stroke = "",
  strokeWidth = 0,
) {
  return new Rect({
    left,
    top,
    width,
    height,
    rx,
    ry: rx,
    fill,
    stroke,
    strokeWidth,
  });
}
function dot(x: number, y: number, radius: number, fill: string) {
  return new Circle({
    left: x - radius,
    top: y - radius,
    radius,
    fill,
    strokeWidth: 0,
  });
}
function path(d: string, fill: string, stroke = "", strokeWidth = 0) {
  return new Path(d, { fill, stroke, strokeWidth });
}
function shaded(left: number, width: number, colors: string[]) {
  const sheet = box(left, 28, width, 1262, cream);
  sheet.set(
    "fill",
    new Gradient({
      type: "linear",
      coords: { x1: 0, y1: 0, x2: width, y2: 0 },
      colorStops: colors.map((color, i) => ({
        color,
        offset: i / (colors.length - 1),
      })),
    }),
  );
  return sheet;
}
function label(
  value: string,
  top: number,
  size: number,
  fill = ink,
  left = 140,
  width = 854,
  english = false,
) {
  return new Textbox(value, {
    left,
    top,
    width,
    fontSize: size,
    fontFamily: english ? "Georgia" : "Nirmala UI",
    fontWeight: "bold",
    textAlign: "center",
    fill,
    strokeWidth: 0,
    lineHeight: 1.35,
  });
}
function arch(
  left: number,
  top: number,
  width: number,
  height: number,
  fill: string,
) {
  const r = width / 2;
  return new Path(
    "M 0 " +
      r +
      " A " +
      r +
      " " +
      r +
      " 0 0 1 " +
      width +
      " " +
      r +
      " V " +
      (height - 18) +
      " q 0 18 -18 18 H 18 Q 0 " +
      height +
      " 0 " +
      (height - 18) +
      " Z",
    { left, top, fill, strokeWidth: 0 },
  );
}
function night() {
  const scene: FabricObject[] = [box(0, 0, 284, 330, "#0e1e3b")];
  for (let i = 1; i < 24; i++)
    scene.push(
      dot(
        (i * 83) % 280,
        28 + ((i * 47) % 188),
        i % 3 === 0 ? 1.7 : 1,
        "#fff3cc",
      ),
    );
  scene.push(
    path(
      "M142 23 L147 76 L197 84 L147 91 L142 163 L137 91 L87 84 L137 76 Z",
      "#fffce8",
    ),
    path("M0 229 Q65 199 143 217 Q225 196 284 225 V330 H0Z", "#283751"),
    path("M0 260 Q145 216 284 259 V330 H0Z", "#161420"),
    dot(142, 267, 51, "#52402a"),
    dot(142, 268, 36, "#896937"),
    dot(142, 267, 22, "#dca857"),
    box(102, 238, 7, 55, "#221607"),
    box(175, 238, 7, 55, "#221607"),
    path(
      "M82 242 L142 207 L202 242 L192 249 L142 218 L92 249Z",
      "#160f0a",
      "#d8a84f",
      1,
    ),
    dot(142, 265, 9, "#fff7cd"),
    path(
      "M124 270 H160 L151 282 H133Z M132 280 L139 281 L134 292 H127Z M146 281 L153 280 L158 292 H151Z",
      "#291807",
    ),
    path("M0 294 Q142 279 284 294 V330 H0Z", "#100d13"),
    label("Bethlehem • Peace on Earth", 301, 13, "#e3ba62", 0, 284, true).set({
      fontStyle: "italic",
    }),
  );
  return new Group(scene, {
    left: 693,
    top: 342,
    strokeWidth: 0,
    clipPath: arch(-142, -165, 284, 330, "black"),
  });
}

function bookPage() {
  const decor: FabricObject[] = [
    box(20, 18, 1040, 1314, "#142338", 12),
    shaded(20, 84, ["#e6d7b5", "#fff7e5", "#f6e8c9", "#b19a73"]),
    shaded(104, 940, [
      "#e5d2ab",
      "#f8eed7",
      cream,
      "#fff9ec",
      "#f9f0dc",
      "#efdfbb",
    ]),
    box(125, 43, 886, 1232, "transparent", 4, "#cfac6d", 1),
  ];
  for (let i = 0; i < 4; i++)
    decor.push(box(1030 + i * 3, 30, 1, 1258, "#ccb68d"));
  return decor;
}

export function blankBookObjects() {
  return [
    new Group(bookPage(), {
      selectable: false,
      evented: false,
      strokeWidth: 0,
    }),
  ];
}

export function bookObjects() {
  const border = arch(686, 335, 298, 344, "#d5a64e");
  border.shadow = new Shadow({ color: "#54391355", blur: 22, offsetY: 12 });
  const decor: FabricObject[] = [
    ...bookPage(),
    box(360, 88, 410, 51, red, 26, gold, 3),
    path(
      "M540 63 Q553 59 567 66 Q580 59 594 63 V80 Q580 76 567 83 Q554 76 540 80 Z M567 66V83",
      "#e0b549",
      red,
      2,
    ),
    box(290, 264, 554, 56, "#efddb5", 5),
    border,
    box(241, 1050, 652, 124, cream, 16, gold, 2),
    box(299, 1200, 535, 62, red, 8, gold, 2),
  ];
  for (const sign of [-1, 1]) {
    const x = 567 + sign * 365;
    decor.push(
      box(sign < 0 ? 287 : 792, 109, 55, 2, gold),
      dot(567 + sign * 287, 110, 3, gold),
      box(sign < 0 ? 338 : 601, 236, 195, 2, gold),
      path(
        "M567 239 q " +
          sign * 12 +
          " -3 " +
          sign * 14 +
          " -14 q " +
          -sign * 11 +
          " 1 " +
          -sign * 14 +
          " 14",
        "#467538",
      ),
      path(
        "M" +
          x +
          " 1120 q-30 -23 -3 -48 q16 23 3 48 M" +
          x +
          " 1120 q24 -21 42 -4 q-19 13 -42 4 M" +
          x +
          " 1120 q-29 -8 -36 -37 q29 10 36 37",
        "#316c34",
      ),
      dot(x, 1117, 7, "#bf1423"),
      dot(x - 10, 1127, 7, "#97121c"),
      dot(x + 10, 1128, 7, "#df2834"),
    );
    for (let i = 0; i < 3; i++)
      decor.push(box(sign < 0 ? 193 : 860, 1222 + i * 8, 82, 2, gold));
  }
  const paragraphs: Textbox[] = [];
  function bullet(top: number, width: number, body: string) {
    decor.push(box(156, top + 5, 7, 7, red).set({ angle: 45 }));
    paragraphs.push(
      new Textbox(body, {
        left: 176,
        top,
        width,
        fontSize: 21,
        fontFamily: "Nirmala UI",
        fill: ink,
        strokeWidth: 0,
        lineHeight: 1.43,
      }),
    );
  }
  bullet(
    380,
    483,
    "लगभग 2000 वर्ष पहले बेथलेहम नामक स्थान पर माता मरियम ने एक पुत्र को जन्म दिया, जिन्हें दुनिया ईसा मसीह (Jesus Christ) के नाम से जानती है।",
  );
  bullet(
    501,
    483,
    "बाइबिल के अनुसार, ईसा मसीह का जन्म अत्यंत अद्भुत और चमत्कारिक परिस्थितियों में हुआ था। माता मरियम ने पवित्र आत्मा के प्रभाव से गर्भ धारण किया और स्वर्गदूत गैब्रिएल ने उनके जन्म की भविष्यवाणी की थी।",
  );
  bullet(
    692,
    795,
    "उनके जन्म के समय आकाश में एक विशेष तारा प्रकट हुआ। उसे देखकर पूर्व दिशा से आए विद्वान उनके सम्मान में उपहार लेकर पहुँचे।",
  );
  bullet(
    780,
    795,
    "ईसा मसीह ने अपने जीवन के माध्यम से संसार को प्रेम, दया, क्षमा और मानवता का संदेश दिया। उन्होंने सिखाया कि हमें ज़रूरतमंदों की सहायता करनी चाहिए, सबके साथ भलाई का व्यवहार करना चाहिए और अपने शत्रुओं से भी प्रेम करना चाहिए।",
  );
  bullet(904, 795, "उनके जन्म की स्मृति में हर वर्ष 25 दिसंबर को क्रिसमस मनाया जाता है।");
  bullet(
    957,
    795,
    "यह पर्व केवल उत्सव और सजावट का नहीं, बल्कि दूसरों के जीवन में खुशियाँ बाँटने, प्रेम फैलाने और मानवता को अपनाने की प्रेरणा देता है।",
  );
  return [
    new Group(decor, { selectable: false, evented: false, strokeWidth: 0 }),
    night(),
    label("The Kamal_Keshu Creator", 98, 27, cream, 361, 410, true),
    label("क्रिसमस क्यों मनाया जाता है ?", 162, 46, red),
    label("प्रेम, शांति और मानवता की एक प्रेरणादायक कहानी", 281, 23, ink, 292, 550),
    ...paragraphs,
    label("“जीवन का सबसे सुंदर उपहार धन नहीं,", 1078, 26),
    label("बल्कि प्रेम, दया और मानवता है।”", 1123, 26, red),
    label("Merry Christmas to Everyone !", 1211, 30, cream, 302, 531, true).set(
      { fontStyle: "italic" },
    ),
  ];
}
