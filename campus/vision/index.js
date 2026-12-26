import { detect } from './detect.js';

const url = path => new URL(path, import.meta.url).href;
// Both experiments use the same ONNX model and runtime at the repository root.
const shared = path => new URL('../../' + path, import.meta.url).href;
const networkClasses = '#京沪津渝冀晋蒙辽吉黑苏浙皖闽赣鲁豫鄂湘粤桂琼川贵云藏陕甘青宁新学警港澳挂使领民航危0123456789ABCDEFGHJKLMNPQRSTUVWXYZ险品';
const methods = { campus: '合成字符 MLP', original: '原站 OCR · CTC' };
const loads = new Map();
const models = new Map();

async function local(path, type) {
  const res = await fetch(url(path));
  if (!res.ok) throw new Error('无法读取 ' + path);
  return res[type]();
}
async function load(model) {
  if (model === 'campus') {
    const [info, bytes] = await Promise.all([
      local('models/training.json','json'), local('models/glyphs.f32','arrayBuffer')
    ]);
    const weights = new Float32Array(bytes);
    if (weights.length !== 96*193 + 65*97 || info.classes.length !== 65) {
      throw new Error('合成字符模型文件不完整');
    }
    models.set(model,{classes:info.classes,weights});
  } else if (model === 'original') {
    if (!globalThis.ort) await new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = shared('vendor/ort.wasm.min.js');
      script.onload = resolve;
      script.onerror = () => reject(new Error('ONNX Runtime 加载失败'));
      document.head.append(script);
    });
    const ort = globalThis.ort;
    ort.env.wasm.wasmPaths = shared('vendor/');
    ort.env.wasm.numThreads = 1;
    const session = await ort.InferenceSession.create(shared('models/plate-ocr.onnx'), {executionProviders:['wasm']});
    models.set(model, session);
  } else {
    throw new Error('未知的识别模型');
  }
  return { ready:true, model };
}

export function prepare(model = 'campus') {
  if (!loads.has(model)) loads.set(model,load(model).catch(error => {
    loads.delete(model);
    throw error;
  }));
  return loads.get(model);
}

function readImage(canvas) {
  const { width, height } = canvas;
  let ctx = canvas.getContext('2d', {willReadFrequently:true});
  if (!ctx) {
    // A WebGL canvas can be copied immediately after a render, before presenting.
    const tmp = document.createElement('canvas');
    tmp.width = width; tmp.height = height;
    ctx = tmp.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(canvas,0,0);
  }
  return ctx.getImageData(0,0,width,height);
}

// The 7 boxes describe the *layout* of a standard single-line blue plate.
// No list of allowed plate numbers is maintained.
const centers = [38,97,177,233,289,345,401];
function classify(data, {weights:w,classes}, pos, offsetX, offsetY, zoom) {
  const x = new Float32Array(192), h = new Float32Array(96);
  let sum = 0, sum2 = 0;
  const cx = 220 + (centers[pos]-220)*zoom + offsetX;
  for (let j = 0, idx = 0; j < 16; ++j) {
    const v = (73+offsetY+(j-7.5)*5)*.5-.5, y0 = v|0, p = v-y0;
    for (let i = 0; i < 12; ++i,idx++) {
      const u = (cx+(i-5.5)*4.5)*.5-.5, x0 = u|0, q = u-x0;
      const a = 4*(x0+y0*220), b = a+880;
      const red = (1-p)*((1-q)*data[a]+q*data[a+4])+p*((1-q)*data[b]+q*data[b+4]);
      x[idx] = red; sum += red; sum2 += red*red;
    }
  }
  const mean = sum / 192, sd = Math.max(1, Math.sqrt(Math.max(0,sum2/192-mean*mean)));
  for (let i = 0; i < 192; i++) x[i] = (x[i]-mean)/sd;
  for (let i = 0, k = 0; i < 96; i++) {
    let value = w[192*96+i];
    for (let j = 0; j < 192; j++) value += x[j]*w[k++];
    h[i] = Math.max(0,value);
  }
  const start = pos === 0 ? 0 : pos === 1 ? 41 : 31;
  const end = pos === 0 ? 31 : 65;
  let best = -Infinity, second = -Infinity, symbol = '?';
  for (let i = start; i < end; i++) {
    let value = w[96*(193+65)+i];
    for (let j = 0, k = 96*(193+i); j < 96; j++) value += h[j]*w[k++];
    if (value > best) { second = best; best = value; symbol = classes[i]; }
    else if (value > second) second = value;
  }
  return {symbol, margin:best-second, contrast:sd};
}
function campusRead(plate, model) {
  // The blue region may end on the inner or the outer edge of the printed
  // white rim. Select one common alignment using all seven classifier margins.
  let best = -Infinity, choice = [];
  for (const [dx,dy,z] of [[0,0,1],[0,0,1.026],[0,0,.984],[-3,0,1],[3,0,1],[0,-4,1],[0,4,1]]) {
    const chars = centers.map((_,i) => classify(plate.data,model,i,dx,dy,z));
    const score = chars.reduce((n,c) => n + Math.min(8,c.margin),0);
    if (score > best) { best = score; choice = chars; }
  }
  return choice.map(c => c.contrast < 5 || c.margin < .16 ? '?' : c.symbol).join('');
}

async function originalRead(crop, session) {
  const tmp = document.createElement('canvas');
  tmp.width = 168; tmp.height = 48;
  const ctx = tmp.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(crop,0,0,168,48);
  const rgb = ctx.getImageData(0,0,168,48).data;
  const plane = 168*48, input = new Float32Array(plane*3);
  for (let ch = 0; ch < 3; ch++) {
    for (let i = 0; i < plane; i++) input[ch*plane+i] = (rgb[i*4+2-ch]/255-.588)/.193;
  }
  const {logits} = await session.run({crop:new globalThis.ort.Tensor('float32',input,[1,3,48,168])});
  const [, steps, classes] = logits.dims;
  let prev = -1, text = '';
  for (let t = 0; t < steps; t++) {
    let c = 0;
    for (let i = 1; i < classes; i++) if (logits.data[t*classes+i] > logits.data[t*classes+c]) c = i;
    if (c && c !== prev) text += networkClasses[c] || '?';
    prev = c;
  }
  return text;
}

export async function recognize(canvas, {model='campus'} = {}) {
  const start = performance.now();
  // Take a snapshot synchronously. Slow initial model loads must not change the frame.
  const image = readImage(canvas);
  await prepare(model);
  const detected = detect(image);
  const result = {text:'', box:null, model, method:methods[model]};
  if (detected) {
    const {plate,box,corners} = detected;
    const crop = document.createElement('canvas');
    crop.width = plate.width; crop.height = plate.height;
    crop.getContext('2d').putImageData(plate,0,0);
    const text = model === 'campus' ? campusRead(plate,models.get(model)) : await originalRead(crop,models.get(model));
    Object.assign(result,{text,box,crop,corners});
  }
  result.ms = Math.round((performance.now()-start)*10)/10;
  return result;
}
