"use strict";
const $ = (id) => document.getElementById(id);
const samples = [
  { id: 1, name: "蓝色 SUV · 车尾" },
  { id: 2, name: "路边轿车 · 斜视" },
  { id: 4, name: "深色轿车 · 弱光" },
  { id: 5, name: "街边停车 · 车尾" },
  { id: 6, name: "深色车头 · 树影" },
  { id: 7, name: "浅色车头 · 正视" },
  { id: 8, name: "弱光 · 远处车头" },
  { id: 9, name: "弱光 · 暗色车牌" },
  { id: 10, name: "近景 · 侧拍车头" },
  { id: 11, name: "特写 · 大角度车牌" },
  { id: 12, name: "白色车尾 · 侧视" },
  { id: 13, name: "车头阴影 · 斜视" },
  { id: 14, name: "车头近拍 · 倾斜" },
  { id: 15, name: "车辆之间 · 侧视" },
  { id: 16, name: "银色车尾 · 倾斜" },
  { id: 17, name: "雪天 · 正面车牌" },
  { id: 18, name: "雪天 · 车尾" },
  { id: 19, name: "模糊画面 · 银色车尾" },
  { id: 20, name: "暗处车牌 · 近旁有车" },
  { id: 21, name: "蓝色车尾 · 俯视" },
];
const testID = 0,
  reference = [293, 201, 184, 82];
const images = [],
  features = [],
  labels = new Map(),
  rounds = [];
let current = 0,
  selected = 0,
  draft = null,
  gesture = null,
  ready = false,
  busy = false,
  reader, encoder;
const setStatus = (t) => {
  $("status").textContent = t;
};
const pauseFrame = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
const copy = (b) => (b ? b.slice() : null);

function drawBox(ctx, box, color, dashed = false) {
  if (!box) return;
  ctx.save();
  ctx.lineWidth = 4;
  ctx.strokeStyle = color;
  ctx.setLineDash(dashed ? [11, 7] : []);
  ctx.strokeRect(...box);
  ctx.restore();
}
function preview(id, image, box) {
  const slot = $(id);
  slot.replaceChildren();
  if (!box || box[2] < 1 || box[3] < 1) return;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(box[2]));
  canvas.height = Math.max(1, Math.round(box[3]));
  canvas
    .getContext("2d")
    .drawImage(image, ...box, 0, 0, canvas.width, canvas.height);
  slot.append(canvas);
}
function drawTrain() {
  const img = images[samples[current].id];
  if (!img) return;
  const ctx = $("train").getContext("2d");
  ctx.drawImage(img, 0, 0, W, H);
  drawBox(ctx, draft, "#bdf879");
  if (draft) {
    const [x, y, w, h] = draft;
    ctx.fillStyle = "#d6ff99";
    for (const a of [x, x + w])
      for (const b of [y, y + h]) ctx.fillRect(a - 4, b - 4, 8, 8);
  }
  preview("userCrop", img, draft);
  $("boxSize").textContent = draft
    ? `${Math.round(draft[2])} × ${Math.round(draft[3])} px`
    : "请框住完整车牌";
  $("submit").disabled =
    !ready || busy || !draft || draft[2] < 12 || draft[3] < 10;
  $("readCrop").disabled = $("submit").disabled;
  $("trial").textContent = "";
  document.querySelectorAll("#fields input").forEach((f, i) => {
    if (document.activeElement !== f)
      f.value = draft ? Math.round(draft[i]) : "";
  });
}
function selectSample(index) {
  current = index;
  $("sample").value = index;
  draft = copy(labels.get(samples[index].id));
  $("scene").textContent = samples[index].name;
  drawTrain();
}
function showRound(index) {
  selected = index;
  const result = rounds[index];
  if (!result) return;
  const ctx = $("test").getContext("2d");
  ctx.drawImage(images[testID], 0, 0, W, H);
  drawBox(ctx, rounds[index - 1]?.box, "#ffbf63", true);
  drawBox(ctx, result.box, "#7bff9d");
  if ($("truth").checked) drawBox(ctx, reference, "#5ddfff", true);
  if (result.box) {
    const [left, top] = result.box;
    const label = `车牌 ${result.score.toFixed(2)}`;
    ctx.save();
    ctx.font = 'bold 27px "Microsoft YaHei", sans-serif';
    const width = Math.ceil(ctx.measureText(label).width) + 16;
    const x = clamp(left - 2, 0, W - width);
    const y = top >= 38 ? top - 37 : clamp(top + 2, 0, H - 36);
    ctx.fillStyle = "#7bff9d";
    ctx.fillRect(x, y, width, 36);
    ctx.fillStyle = "#0b1822";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x + 8, y + 18);
    ctx.restore();
  }
  $("score").textContent = (result.score * 100).toFixed(1) + "%";
  $("overlap").textContent = iou(result.box, reference).toFixed(3);
  $("text").textContent = result.box
    ? result.text || "未读出字符"
    : "未检出车牌";
  preview("modelCrop", images[testID], result.box);
  $("roundLabel").textContent =
    `第 ${index + 1} 轮 · ${result.count} 张读者标注`;
  $("historyNote").textContent =
    result.note +
    "　" +
    (result.box ? "绿色实线为本轮预测框。" : "本轮最佳分数低于阈值。");
  $("history").replaceChildren(
    ...rounds.map((_, i) => {
      const b = document.createElement("button");
      b.textContent = `第 ${i + 1} 轮`;
      b.setAttribute("aria-pressed", i === index);
      b.onclick = () => showRound(i);
      return b;
    }),
  );
  drawTrend(index);
}

function drawTrend(index) {
  const ctx = $("trend").getContext("2d");
  ctx.clearRect(0, 0, 720, 112);
  ctx.font = "14px sans-serif";
  ctx.fillStyle = "#476257";
  ctx.fillText("测试图 IoU", 4, 20);
  for (const level of [0, 0.5, 1]) {
    const y = 92 - level * 72;
    ctx.strokeStyle = "#d9e0d7";
    ctx.beginPath();
    ctx.moveTo(100, y);
    ctx.lineTo(700, y);
    ctx.stroke();
    ctx.fillText(String(level), 78, y + 5);
  }
  const points = rounds.map((r, i) => [
    106 + (584 * i) / Math.max(3, rounds.length - 1),
    92 - iou(r.box, reference) * 72,
  ]);
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = "#14745c";
  ctx.lineWidth = 2;
  ctx.stroke();
  points.forEach(([x, y], i) => {
    ctx.beginPath();
    ctx.arc(x, y, i === index ? 5 : 3, 0, Math.PI * 2);
    ctx.fillStyle = i === index ? "#124d3e" : "#619e86";
    ctx.fill();
  });
}

$("readCrop").onclick = async () => {
  if (!reader || !draft) return;
  const id = samples[current].id,
    box = copy(draft);
  $("trial").textContent = "读取中…";
  try {
    const text = await readPlate(reader, images[id], box);
    if (id === samples[current].id && String(draft) === String(box))
      $("trial").textContent = text || "未读出字符";
  } catch {
    if (id === samples[current].id && String(draft) === String(box))
      $("trial").textContent = "读取失败，请重试";
  }
};

function point(event) {
  const r = $("train").getBoundingClientRect();
  return [
    clamp(((event.clientX - r.left) / r.width) * W, 0, W),
    clamp(((event.clientY - r.top) / r.height) * H, 0, H),
  ];
}
const train = $("train");
train.onpointerdown = (e) => {
  if (!ready || busy || e.button !== 0) return;
  const [px, py] = point(e);
  let anchor = [px, py];
  if (draft) {
    const [x, y, w, h] = draft;
    const radius = (13 * W) / train.clientWidth;
    for (const ax of [x, x + w])
      for (const ay of [y, y + h])
        if (Math.hypot(px - ax, py - ay) < radius)
          anchor = [ax === x ? x + w : x, ay === y ? y + h : y];
  }
  gesture = { anchor, old: copy(draft) };
  train.setPointerCapture(e.pointerId);
  e.preventDefault();
};
function updateBox(e) {
  if (!gesture) return;
  const [x, y] = gesture.anchor,
    [u, v] = point(e);
  draft = [Math.min(x, u), Math.min(y, v), Math.abs(u - x), Math.abs(v - y)];
  drawTrain();
}
train.onpointermove = updateBox;
train.onpointerup = (e) => {
  if (!gesture) return;
  updateBox(e);
  if (draft[2] < 3 || draft[3] < 3) draft = gesture.old;
  gesture = null;
  drawTrain();
};
train.onpointercancel = () => {
  if (gesture) {
    draft = gesture.old;
    gesture = null;
    drawTrain();
  }
};

for (const [i, title] of ["左 X", "上 Y", "宽", "高"].entries()) {
  const label = document.createElement("label"),
    input = document.createElement("input");
  label.textContent = title;
  input.type = "number";
  input.min = i < 2 ? "0" : "1";
  input.max = i % 2 ? H : W;
  label.appendChild(input);
  $("fields").appendChild(label);
  input.onchange = () => {
    if (!ready || busy || !Number.isFinite(input.valueAsNumber)) return;
    const b = copy(draft) || [0, 0, 100, 40];
    b[i] = input.valueAsNumber;
    b[0] = clamp(b[0], 0, W - 12);
    b[1] = clamp(b[1], 0, H - 10);
    b[2] = clamp(b[2], 12, W - b[0]);
    b[3] = clamp(b[3], 10, H - b[1]);
    draft = b;
    input.value = b[i];
    drawTrain();
  };
}
samples.forEach((s, i) => {
  $("sample").add(new Option(`${i + 1}. ${s.name}`, i));
  $("bars").append(document.createElement('b'));
});
$("count").textContent = `0 / ${samples.length}`;
$("sample").onchange = (e) => selectSample(Number(e.target.value));
$("truth").onchange = () => showRound(selected);
$("truth").disabled = true;
$("retry").onclick = () => location.reload();

async function evaluate(nextLabels, note) {
  const data = Array.from(nextLabels, ([id, box]) => ({
    cells: features[id],
    box,
  }));
  const weights = trainHead(data),
    out = detect(weights, features[testID]);
  const text = await readPlate(reader, images[testID], out.box);
  return { ...out, text, note, count: nextLabels.size };
}
$("submit").onclick = async () => {
  if (busy || !draft || !ready) return;
  busy = true;
  $("sample").disabled = true;
  drawTrain();
  const id = samples[current].id,
    box = copy(draft);
  try {
    setStatus("正在用已确认的标注训练检测头，再读取固定测试图…");
    await pauseFrame();
    const update = new Map(labels);
    update.set(id, box);
    if (!features[id]) features[id] = await gridFeatures(encoder, images[id]);
    const result = await evaluate(
      update,
      `${labels.has(id) ? "修正" : "新增"}「${samples[current].name}」的标注。`,
    );
    labels.set(id, box);
    $("sample").options[current].text = `✓ ${current + 1}. ${samples[current].name}`;
    rounds.push(result);
    $("truth").disabled = false;
    showRound(rounds.length - 1);
    $("count").textContent = `${labels.size} / ${samples.length}`;
    [...$("bars").children].forEach((b, i) =>
      b.classList.toggle("on", i < labels.size),
    );
    const next = samples.findIndex((s) => !labels.has(s.id));
    if (next >= 0) selectSample(next);
    setStatus(
      next >= 0
        ? "本轮检测已完成。可以继续标注下一张，或回看上一轮。"
        : `全部 ${samples.length} 张样本均已标注。可回看轮次，或修正任一标注后重新检测。`,
    );
  } catch (err) {
    console.error(err);
    setStatus("本轮未保存，请再次确认标注重试。");
  } finally {
    busy = false;
    $("sample").disabled = false;
    drawTrain();
  }
};
async function start() {
  try {
    const ids = [testID, ...samples.map((s) => s.id)];
    await Promise.all(
      ids.map(async (id) => {
        images[id] = await loadScene(id);
      }),
    );
    selectSample(0);
    $("test").getContext("2d").drawImage(images[testID], 0, 0);
    await pauseFrame();
    encoder = await ort.InferenceSession.create("models/yolo-p3.onnx", {
      executionProviders: ["wasm"],
    });
    features[testID] = await gridFeatures(encoder, images[testID]);
    reader = await loadReader();
    ready = true;
    drawTrain();
    setStatus("实验就绪。请在左图中拖出第一个车牌框。");
  } catch (err) {
    console.error(err);
    setStatus("模型未能载入。请通过网站地址打开，并检查资源加载后重试。");
    $("retry").hidden = false;
  }
}
const featureViews = {
  sobel: {
    image: "lab-sobel-x.webp",
    alt: $("feature-map").alt,
    values: $("feature-values").textContent,
    note: $("feature-note").textContent,
  },
  6: {
    image: "lab-p3-6.png",
    alt: "第 6 通道的特征图，车牌所在的右侧区域有几格响应突出",
    values: "45 × 28\n通道 6 / 索引从 0 起",
    note: "冻结的 YOLOv8n 对左图实际输出了这张特征图。看车牌所在的右侧区域：几格亮了起来，附近大多较暗。暖黄色表示该通道内的较高响应；这时检测头还没有给位置打分。",
  },
  60: {
    image: "lab-p3-60.png",
    alt: "第 60 通道的特征图，车身与车牌附近出现成段的斜向亮纹",
    values: "45 × 28\n通道 60 / 索引从 0 起",
    note: "换一个通道，车尾的斜向结构出现了更长的亮纹。两张 P3 图分别按各自的最小值和最大值着色，适合对照响应出现的位置。要比较两个通道的绝对强弱，还要看原始激活值。",
  },
};
$("feature-choice").addEventListener("change", (event) => {
  const view = featureViews[event.target.value];
  $("feature-map").src = `assets/${view.image}`;
  $("feature-map").alt = view.alt;
  $("feature-values").textContent = view.values;
  $("feature-note").textContent = view.note;
});

let started = false;
function navigate() {
  const section = location.hash.slice(1);
  const inLab = ["lab", "record", "method", "backbone"].includes(section);
  const inDecode = section === "decode";
  const page = inLab ? "lab" : inDecode ? "decode" : section === "frontier" ? "frontier" : "home";
  for (const panel of document.querySelectorAll("main")) panel.hidden = panel.id !== page;
  document.querySelectorAll("nav a").forEach((link) => {
    if (link.hash === `#${page}`)
      link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  if (inLab && !started) {
    started = true;
    start();
  }
  if (section === "method") $("method").open = true;
  if (inDecode) enterDecoder();
  else pauseDecoder();
  if (page === "frontier") enterTimegap();
  if (["method", "record", "backbone"].includes(section)) $(section).scrollIntoView();
  else window.scrollTo(0, 0);
}
window.addEventListener("hashchange", navigate);
navigate();
