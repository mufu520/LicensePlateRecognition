// Frozen YOLO features and a trainable grid-based, single-class detection head.
const W = 720,
  H = 448,
  STRIDE = 16;
const alphabet =
  "#京沪津渝冀晋蒙辽吉黑苏浙皖闽赣鲁豫鄂湘粤桂琼川贵云藏陕甘青宁新学警港澳挂使领民航危0123456789ABCDEFGHJKLMNPQRSTUVWXYZ险品";
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL("vendor/", document.baseURI).href;
const sceneCache = new Map();
function loadScene(id) {
  if (!sceneCache.has(id)) {
    const image = new Image();
    image.src = `assets/scene-${id}.jpg`;
    sceneCache.set(
      id,
      image
        .decode()
        .then(() => image)
        .catch((error) => {
          sceneCache.delete(id);
          throw error;
        }),
    );
  }
  return sceneCache.get(id);
}
let readerPromise;
function loadReader() {
  return (readerPromise ??= ort.InferenceSession.create(
    "models/plate-ocr.onnx",
    { executionProviders: ["wasm"] },
  ).catch((error) => {
    readerPromise = null;
    throw error;
  }));
}

function inputTensor(image, box, w, h, ocr = false) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, ...box, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const plane = w * h,
    data = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++)
    for (let c = 0; c < 3; c++) {
      const v = pixels[i * 4 + (ocr ? 2 - c : c)] / 255;
      data[c * plane + i] = ocr ? (v - 0.588) / 0.193 : v;
    }
  return new ort.Tensor("float32", data, [1, 3, h, w]);
}

async function gridFeatures(session, image) {
  const { features } = await session.run({
    image: inputTensor(image, [0, 0, W, H], 360, 224),
  });
  const [, channels, rows, cols] = features.dims,
    area = rows * cols;
  const cells = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      // Three local descriptors distinguish the middle of a plate from its edges.
      const f = new Float32Array(channels * 3 + 1);
      for (let group = 0; group < 3; group++) {
        let norm = 0.001;
        for (let c = 0; c < channels; c++) {
          const j =
            c * area + y * cols + clamp(x + (group - 1) * 3, 0, cols - 1);
          const a = features.data[j];
          f[group * channels + c] = a;
          norm += a * a;
        }
        const scale = 2 / Math.sqrt(norm);
        for (let c = 0; c < channels; c++) f[group * channels + c] *= scale;
      }
      f[f.length - 1] = 1;
      cells.push({ x: (x + 0.5) * STRIDE, y: (y + 0.5) * STRIDE, f });
    }
  return cells;
}

function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}
const sigmoid = (z) => 1 / (1 + Math.exp(-clamp(z, -30, 30)));

function trainHead(samples) {
  const dim = samples[0].cells[0].f.length;
  const weights = Array.from({ length: 5 }, () => new Float32Array(dim));
  // Fit from the same initial state so correcting a label replaces its influence.
  const sets = samples.map(({ cells, box }) => {
    const [x, y, w, h] = box,
      cx = x + w / 2,
      cy = y + h / 2;
    const pos = [],
      neg = [];
    for (const cell of cells) {
      const dx = (cx - cell.x) / w,
        dy = (cy - cell.y) / h;
      if (Math.abs(dx) <= 0.34 && Math.abs(dy) <= 0.38)
        pos.push({ cell, t: [dx, dy, Math.log(w / 160), Math.log(h / 64)] });
      else if (Math.abs(dx) > 0.52 || Math.abs(dy) > 0.55) neg.push(cell);
    }
    if (!pos.length) {
      const cell = cells.reduce((a, b) =>
        Math.hypot(a.x - cx, a.y - cy) < Math.hypot(b.x - cx, b.y - cy) ? a : b,
      );
      pos.push({
        cell,
        t: [
          (cx - cell.x) / w,
          (cy - cell.y) / h,
          Math.log(w / 160),
          Math.log(h / 64),
        ],
      });
    }
    // For an all-image box, supervised background examples may be absent.
    return { pos, neg };
  });
  let rng = 1777;
  function pick(arr) {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    return arr[Math.floor((rng / 4294967296) * arr.length)];
  }
  for (let step = 0; step < 380 * samples.length; step++) {
    const { pos, neg } = sets[step % sets.length],
      example = pick(pos);
    const positives = example.cell.f;
    const examples = [[positives, 1]];
    if (neg.length) {
      const candidates = [pick(neg), pick(neg), pick(neg)];
      const hard = candidates.reduce((a, b) =>
        dot(weights[0], a.f) > dot(weights[0], b.f) ? a : b,
      );
      examples.push([hard.f, 0]);
    }
    for (const [input, label] of examples) {
      const error = label - sigmoid(dot(weights[0], input));
      for (let j = 0; j < dim; j++) weights[0][j] += 0.09 * error * input[j];
    }
    for (let k = 0; k < 4; k++) {
      const delta =
        clamp(example.t[k] - dot(weights[k + 1], positives), -1, 1) * 0.025;
      for (let j = 0; j < dim; j++) weights[k + 1][j] += delta * positives[j];
    }
  }
  return weights;
}

function detect(weights, cells) {
  const ranked = cells
    .map((c) => ({ c, score: sigmoid(dot(weights[0], c.f)) }))
    .sort((a, b) => b.score - a.score);
  const top = ranked[0];
  if (top.score < 0.5) return { score: top.score, box: null };
  const result = [0, 0, 0, 0];
  let mass = 0;
  for (const { c, score } of ranked.slice(0, 16)) {
    if (
      score < top.score * 0.82 ||
      Math.abs(c.x - top.c.x) > 80 ||
      Math.abs(c.y - top.c.y) > 32
    )
      continue;
    const w = clamp(160 * Math.exp(dot(weights[3], c.f)), 12, W),
      h = clamp(64 * Math.exp(dot(weights[4], c.f)), 10, H);
    const box = [
      c.x + (dot(weights[1], c.f) - 0.5) * w,
      c.y + (dot(weights[2], c.f) - 0.5) * h,
      w,
      h,
    ];
    const vote = score ** 4;
    mass += vote;
    box.forEach((v, k) => (result[k] += v * vote));
  }
  const [x, y, w, h] = result.map((v) => v / mass),
    l = clamp(x, 0, W - 1),
    t = clamp(y, 0, H - 1);
  return {
    score: top.score,
    box: [l, t, clamp(x + w - l, 1, W - l), clamp(y + h - t, 1, H - t)],
  };
}

async function recognizePlate(session, image, box, trace = false) {
  const { logits } = await session.run({
    crop: inputTensor(image, box, 168, 48, true),
  });
  let text = "",
    previous = -1;
  const [, steps, classes] = logits.dims;
  const frames = [];
  for (let t = 0; t < steps; t++) {
    let best = 0;
    for (let c = 1; c < classes; c++)
      if (logits.data[t * classes + c] > logits.data[t * classes + best])
        best = c;
    const action = !best ? "blank" : best === previous ? "repeat" : "emit";
    if (action === "emit") text += alphabet[best];
    if (trace) {
      const scores = logits.data.subarray(t * classes, (t + 1) * classes);
      const ranked = Array.from(scores, (score, id) => ({
        id,
        weight: Math.exp(score - scores[best]),
      }));
      const sum = ranked.reduce((total, item) => total + item.weight, 0);
      const distribution = ranked.map((item) => item.weight / sum);
      const entropy = distribution.reduce(
        (bits, p) => (p > 0 ? bits - p * Math.log2(p) : bits),
        0,
      );
      ranked.sort((a, b) => b.weight - a.weight);
      const candidates = ranked.slice(0, 3).map(({ id, weight }) => ({
        char: id ? alphabet[id] : "空白",
        probability: weight / sum,
      }));
      frames.push({
        distribution,
        entropy,
        char: best ? alphabet[best] : "空白",
        action,
        text,
        candidates,
      });
    }
    previous = best;
  }
  return { text, frames };
}

async function readPlate(session, image, box) {
  return box ? (await recognizePlate(session, image, box)).text : "";
}

function iou(a, b) {
  if (!a) return 0;
  const overlap = (k) =>
    Math.max(
      0,
      Math.min(a[k] + a[k + 2], b[k] + b[k + 2]) - Math.max(a[k], b[k]),
    );
  const area = overlap(0) * overlap(1);
  return area / (a[2] * a[3] + b[2] * b[3] - area);
}
