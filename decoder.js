const signalSamples = [
  { id: 1, box: [207, 202, 190, 95] },
  { id: 4, box: [205, 225, 192, 79] },
  { id: 3, box: [237, 241, 188, 87] },
];
const signalEl = (id) => document.getElementById(id);
let signalFrames = [],
  signalIndex = 0,
  signalRequest = 0,
  playTimer = null;

function pauseDecoder() {
  clearInterval(playTimer);
  playTimer = null;
  signalEl("signalPlay").textContent =
    signalFrames.length && signalIndex === signalFrames.length - 1
      ? "重播"
      : "播放";
}

function renderStep(index) {
  if (!signalFrames.length) return;
  signalIndex = clamp(index, 0, signalFrames.length - 1);
  const frame = signalFrames[signalIndex];
  signalEl("signalStep").value = signalIndex;
  signalEl("stepLabel").textContent =
    `第 ${signalIndex + 1} / ${signalFrames.length} 步`;
  signalEl("stepBack").disabled = signalIndex === 0;
  signalEl("stepNext").disabled = signalIndex === signalFrames.length - 1;
  Array.from(signalEl("signalStrip").children).forEach((b, i) =>
    b.setAttribute("aria-pressed", i === signalIndex),
  );
  signalEl("signalRanks").replaceChildren(
    ...frame.candidates.map(({ char, probability }) => {
      const row = document.createElement("div"),
        label = document.createElement("strong"),
        bar = document.createElement("meter"),
        score = document.createElement("span");
      row.className = "rank-line";
      label.textContent = char;
      bar.min = 0;
      bar.max = 1;
      bar.value = probability;
      bar.setAttribute("aria-label", char + " 的模型分数");
      score.textContent = (probability * 100).toFixed(1) + "%";
      row.append(label, bar, score);
      return row;
    }),
  );
  signalEl("signalText").textContent = frame.text || "—";
  const rule =
    frame.action === "blank"
      ? "遇到空白，跳过这一格。它也能隔开两个相同的字符。"
      : frame.action === "repeat"
        ? `连续两格都是「${frame.char}」，这一次合并到上一格。`
        : `写入「${frame.char}」，把它接在号码末尾。`;
  signalEl("signalRule").textContent = rule;
  inspectSequenceStep(signalFrames, signalIndex);
  if (signalIndex === signalFrames.length - 1 || playTimer === null)
    pauseDecoder();
}

function seek(index) {
  pauseDecoder();
  renderStep(index);
}
async function loadSignal() {
  pauseDecoder();
  const request = ++signalRequest;
  const sample = signalSamples[signalEl("signalSample").selectedIndex];
  signalFrames = [];
  signalEl("signalView").hidden = true;
  signalEl("signalRetry").hidden = true;
  signalEl("signalStatus").textContent = "正在识别车牌…";
  try {
    const [image, session] = await Promise.all([
      loadScene(sample.id),
      loadReader(),
    ]);
    if (request !== signalRequest) return;
    const { frames } = await recognizePlate(session, image, sample.box, true);
    if (request !== signalRequest) return;
    const canvas = signalEl("signalCrop");
    canvas
      .getContext("2d")
      .drawImage(image, ...sample.box, 0, 0, canvas.width, canvas.height);
    signalFrames = frames;
    buildSequenceAnalysis(frames);
    signalEl("signalStep").max = frames.length - 1;
    signalEl("signalStrip").replaceChildren(
      ...frames.map((frame, i) => {
        const b = document.createElement("button");
        b.textContent = frame.action === "blank" ? "·" : frame.char;
        b.dataset.action = frame.action;
        b.setAttribute("aria-label", `第 ${i + 1} 步，${frame.char}`);
        b.onclick = () => seek(i);
        return b;
      }),
    );
    signalEl("signalStatus").textContent = "";
    signalEl("signalView").hidden = false;
    renderStep(0);
  } catch (error) {
    if (request !== signalRequest) return;
    console.error(error);
    signalEl("signalStatus").textContent = "未能载入识别结果。";
    signalEl("signalRetry").hidden = false;
  }
}
function enterDecoder() {
  if (!signalRequest) loadSignal();
}
signalEl("signalSample").onchange = loadSignal;
signalEl("signalRetry").onclick = loadSignal;
signalEl("signalStep").oninput = (e) => seek(Number(e.target.value));
signalEl("stepBack").onclick = () => seek(signalIndex - 1);
signalEl("stepNext").onclick = () => seek(signalIndex + 1);
signalEl("signalPlay").onclick = () => {
  if (playTimer !== null) {
    pauseDecoder();
    return;
  }
  if (signalIndex === signalFrames.length - 1) renderStep(0);
  signalEl("signalPlay").textContent = "暂停";
  playTimer = setInterval(() => renderStep(signalIndex + 1), 500);
};
