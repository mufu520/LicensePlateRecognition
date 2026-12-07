"use strict";
const enterTimegap = (() => {
  const el = (key) => document.getElementById(`gap-${key}`);
  const dataRoot = 'assets/timegap/';
  const images = new Map();
  const verdicts = new Map();
  const observation = {
    lane: '端点经过降采样和轻微加噪。先猜省份简称，再看两帧中段的斜笔。',
    cross: '端点经过降采样和轻微加噪。看看第五位：它的左边是一条直线，还是一道弧？',
    blur: '这组的前后帧经过降采样和模拟拖影。先猜一猜号码。',
  };
  let cases, current, result, step = 0, started = false;

  async function image(key) {
    const path = `${dataRoot}${current.id}/${key}.webp`;
    if (!images.has(path)) {
      const img = new Image();
      img.src = path;
      images.set(path, img.decode().then(() => img).catch(error => {
        images.delete(path);
        throw error;
      }));
    }
    return images.get(path);
  }

  async function showFrame(key) {
    const img = await image(key);
    const ctx = el(key).getContext('2d');
    ctx.drawImage(img, 0, 0);
    ctx.strokeStyle = '#78e4cd';
    ctx.lineWidth = 3;
    ctx.strokeRect(...current.boxes[key]);
    const crop = el(`crop-${key}`);
    const local = crop.getContext('2d');
    const [x, y, w, h] = current.boxes[key];
    const scale = Math.min(crop.width / w, crop.height / h);
    local.clearRect(0, 0, crop.width, crop.height);
    local.imageSmoothingEnabled = false;
    local.drawImage(img, x, y, w, h, (crop.width - w*scale)/2, 0, w*scale, h*scale);
  }

  function fuse(reads) {
    const candidates = [...new Set(reads.map(read => read.text))];
    let best = candidates[0], peak = -Infinity;
    for (const text of candidates) {
      const ids = Array.from(text, char => alphabet.indexOf(char));
      const score = reads.reduce((sum, read) => sum + Math.log(Math.max(Number.MIN_VALUE, ctcSequenceProbability(read.frames, ids))), 0);
      if (score > peak) { best = text; peak = score; }
    }
    return best;
  }

  function renderNumbers(id, text, reveal) {
    const letters = Array.from(text || '∅', (letter, i) => {
      const span = document.createElement('span');
      span.textContent = letter;
      if (reveal && letter !== current.truth[i]) span.className = 'gap-miss';
      return span;
    });
    el(id).replaceChildren(...letters);
  }

  async function compare() {
    const reader = await loadReader();
    const reads = [];
    for (const key of ['a', 'c', 'i']) {
      reads.push(await recognizePlate(reader, await image(key), current.boxes[key], true));
    }
    result = {base: fuse(reads.slice(0, 2)), extra: fuse(reads)};
    renderNumbers('base', result.base, false);
    renderNumbers('extra', result.extra, false);
    el('votes').textContent = `逐帧读数　A：${reads[0].text || '空串'}　C：${reads[1].text || '空串'}　AI：${reads[2].text || '空串'}`;
    el('results').hidden = false;
  }

  function zoom(key, img) {
    const canvas = el(`zoom-${key}`);
    let [x, y, w, h] = current.boxes[key];
    const focus = el('focus').value;
    if (focus !== 'full') { x += Number(focus) * w / 3; w /= 3; }
    canvas.width = 576;
    canvas.height = 184;
    const ctx = canvas.getContext('2d');
    const scale = Math.min(canvas.width / w, canvas.height / h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, x, y, w, h, (canvas.width-w*scale)/2, (canvas.height-h*scale)/2, w*scale, h*scale);
  }
  let revealImages;
  function drawZoom() {
    if (revealImages) { zoom('i', revealImages[0]); zoom('b', revealImages[1]); }
  }
  async function reveal() {
    revealImages = await Promise.all([image('i'), image('b')]);
    drawZoom();
    const baseOK = result.base === current.truth, extraOK = result.extra === current.truth;
    const change = Number(extraOK) - Number(baseOK);
    verdicts.set(current.id, change);
    const description = change > 0 ? '加入补帧后，整牌由错变对。' : change < 0 ? '加入补帧后，整牌由对变错。' : baseOK ? '两组都读对了整牌。' : '两组都没有读对整牌。';
    el('verdict').textContent = `人工核验号码　${current.truth}。${description}`;
    renderNumbers('base', result.base, true);
    renderNumbers('extra', result.extra, true);
    const tally = [...verdicts.values()];
    el('tally').textContent = `已揭晓 ${tally.length} / ${cases.length} 组　·　由错变对 ${tally.filter(v => v > 0).length}　·　由对变错 ${tally.filter(v => v < 0).length}　·　整牌对错未变 ${tally.filter(v => !v).length}`;
    el('answer').hidden = false;
  }

  async function begin() {
    if (!cases) {
      const response = await fetch(`${dataRoot}cases.json`);
      if (!response.ok) throw new Error('载入片段目录失败');
      cases = await response.json();
    }
    current = cases.find(item => item.id === el('case').value);
    const [a,,c] = current.frames;
    const [ax,ay,aw,ah] = current.boxes.a, [cx,cy,cw,ch] = current.boxes.c;
    const dx = cx + cw/2 - ax - aw/2, dy = cy + ch/2 - ay - ah/2;
    el('meta').textContent = `帧 ${a} → ${c}　·　约 ${Math.round((c-a)*1000/30)} ms　·　牌心位移 ${Math.round(Math.hypot(dx,dy))} px`;
    await Promise.all([showFrame('a'), showFrame('c')]);
  }
  function reset() {
    step = 0;
    result = revealImages = null;
    el('focus').value = 'full';
    for (const key of ['results', 'answer', 'i']) el(key).hidden = true;
    el('crop-i').hidden = true;
    el('seal').hidden = false;
    el('mid-label').textContent = '中间时刻';
  }
  const captions = ['载入片段', '查看 AI 补帧', '运行 OCR 对照', '揭晓真实中帧', '重看这个片段'];
  async function advance() {
    if (step === 4) reset();
    el('next').disabled = el('case').disabled = true;
    el('status').textContent = step === 2 ? '正在本机识别三个画面…' : '正在读取画面…';
    try {
      if (step === 0) await begin();
      if (step === 1) {
        await showFrame('i');
        el('i').hidden = false; el('crop-i').hidden = false; el('seal').hidden = true;
        el('mid-label').textContent = 'AI 推算的中帧 Î';
      }
      if (step === 2) await compare();
      if (step === 3) await reveal();
      step++;
      el('status').textContent = [ '', observation[current.id], '补帧由 RIFE 离线生成。观察笔画后，再让模型读一遍。', '两个读数已锁定。揭晓真帧和人工核验号码即可判分。','可以切换车牌局部，或选另一辆车继续盲测。'][step];
      if (step >= 3) el(step === 3 ? 'results' : 'answer').scrollIntoView({block:'nearest'});
      el('next').textContent = captions[step];
    } catch (error) {
      console.error(error);
      el('status').textContent = '载入或识别未完成，请重试。';
      el('next').textContent = `重试：${captions[step]}`;
    } finally { el('next').disabled = el('case').disabled = false; }
  }
  el('next').addEventListener('click', advance);
  el('case').addEventListener('change', () => { reset(); advance(); });
  el('focus').addEventListener('change', drawZoom);
  return () => { if (!started) { started = true; reset(); advance(); } };
})();
