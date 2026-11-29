// Forward recursion over blank-interleaved target states. The short OCR sequences
// fit comfortably in double precision for the greedy target shown in this view.
function ctcSequenceProbability(frames, targetIds) {
  const states = [0];
  for (const id of targetIds) states.push(id, 0);
  let mass = new Float64Array(states.length);
  mass[0] = 1;
  for (const { distribution } of frames) {
    const next = new Float64Array(states.length);
    states.forEach((id, s) => {
      let incoming = mass[s] + (s ? mass[s - 1] : 0);
      if (s >= 2 && id && id !== states[s - 2]) incoming += mass[s - 2];
      next[s] = incoming * distribution[id];
    });
    mass = next;
  }
  return mass[mass.length - 1] + (mass[mass.length - 2] || 0);
}

const analysisEl = (id) => document.getElementById(id);
const charts = ["posteriorPlot", "entropyPlot"];
const plotLeft = 46,
  plotRight = 9;
let analysisRows = [],
  entropyPeakIndex = 0;

function buildSequenceAnalysis(frames) {
  const text = frames[frames.length - 1].text;
  const ids = Array.from(text, (c) => alphabet.indexOf(c));
  analysisRows = [...new Set([0, ...ids])];
  entropyPeakIndex = frames.reduce(
    (best, f, i) => (f.entropy > frames[best].entropy ? i : best),
    0,
  );
  analysisEl("analysisStep").max = frames.length - 1;
  analysisEl("entropyPeak").textContent =
    `定位峰值 · 第 ${entropyPeakIndex + 1} 步`;
  const path = frames.reduce((p, f) => p * f.candidates[0].probability, 1);
  const values = [
    ["目标号码", text || "空串"],
    ["单条贪心路径概率", path],
    ["全部匹配路径的概率和", ctcSequenceProbability(frames, ids)],
  ];
  analysisEl("pathStats").replaceChildren(
    ...values.flatMap(([key, value]) => {
      const dt = document.createElement("dt"),
        dd = document.createElement("dd");
      dt.textContent = key;
      dd.textContent =
        typeof value !== "number" ? value : value > 0.999999 && value < 1 ? ">99.9999%" : `${(100 * value).toPrecision(6)}%`;
      return [dt, dd];
    }),
  );
}

function renderPlot(id, frames, index) {
  const canvas = analysisEl(id),
    width = canvas.clientWidth;
  if (!width) return;
  const heat = id === "posteriorPlot";
  const top = 12,
    plotHeight = heat ? analysisRows.length * 24 : 150,
    bottom = top + plotHeight;
  const height = bottom + 32,
    scale = window.devicePixelRatio || 1;
  canvas.style.height = `${height}px`;
  const w = Math.round(width * scale),
    h = Math.round(height * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const cell = (width - plotLeft - plotRight) / frames.length;
  const x = (t) => plotLeft + (t + 0.5) * cell;
  ctx.font = "14px system-ui";
  ctx.textBaseline = "middle";
  if (heat) {
    analysisRows.forEach((id, row) => {
      const y = top + row * 24;
      ctx.fillStyle = "#c7dadf";
      ctx.textAlign = "right";
      ctx.fillText(id ? alphabet[id] : "空白", plotLeft - 6, y + 12);
      frames.forEach((f, t) => {
        const p = f.distribution[id];
        ctx.fillStyle = `rgb(${Math.round(21 + 107 * p)},${Math.round(43 + 196 * p)},${Math.round(58 + 144 * p)})`;
        ctx.fillRect(plotLeft + t * cell, y, Math.max(1, cell - 1), 22);
      });
    });
  } else {
    const maxBits = Math.max(
      0.25,
      Math.ceil(frames[entropyPeakIndex].entropy * 4) / 4,
    );
    const y = (bits) => bottom - (bits / maxBits) * plotHeight;
    for (const bits of [0, maxBits / 2, maxBits]) {
      ctx.textAlign = "right";
      ctx.fillStyle = "#bed0d8";
      ctx.fillText(bits.toFixed(2), plotLeft - 6, y(bits));
      ctx.strokeStyle = "#314757";
      ctx.beginPath();
      ctx.moveTo(plotLeft, y(bits));
      ctx.lineTo(width - plotRight, y(bits));
      ctx.stroke();
    }
    ctx.beginPath();
    frames.forEach((f, t) =>
      t ? ctx.lineTo(x(t), y(f.entropy)) : ctx.moveTo(x(t), y(f.entropy)),
    );
    ctx.strokeStyle = "#80efca";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x(index), y(frames[index].entropy), 4, 0, 2 * Math.PI);
    ctx.fillStyle = "#ffd05c";
    ctx.fill();
  }
  ctx.strokeStyle = "#ffd05c";
  ctx.strokeRect(plotLeft + index * cell, top, cell, plotHeight);
  ctx.fillStyle = "#c7dadf";
  ctx.textAlign = "center";
  for (const t of new Set([
    0,
    Math.floor((frames.length - 1) / 2),
    frames.length - 1,
  ]))
    ctx.fillText(t + 1, x(t), bottom + 17);
}

function inspectSequenceStep(frames, index) {
  const f = frames[index];
  analysisEl("analysisStep").value = index;
  analysisEl("frameStats").textContent =
    `第 ${index + 1} 步 · ${f.char} · 熵 ${f.entropy.toFixed(3)} bit`;
  charts.forEach((id) => renderPlot(id, frames, index));
}
analysisEl("entropyPeak").onclick = () => seek(entropyPeakIndex);
analysisEl("analysisStep").oninput = (e) => seek(Number(e.target.value));
for (const id of charts) {
  const canvas = analysisEl(id);
  canvas.onclick = (e) => {
    const rect = canvas.getBoundingClientRect();
    seek(
      Math.floor(
        ((e.clientX - rect.left - plotLeft) * signalFrames.length) /
          (rect.width - plotLeft - plotRight),
      ),
    );
  };
  new ResizeObserver(() => {
    if (signalFrames.length) renderPlot(id, signalFrames, signalIndex);
  }).observe(canvas);
}
