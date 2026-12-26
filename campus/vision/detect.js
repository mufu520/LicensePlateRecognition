// No scene graph or camera calibration is queried here. The only input is an
// RGB frame. This detector deliberately specializes in *blue*, single-line plates.
let mask, queue;

// Fit a line y = a*x+b. Reject outliers once, e.g. a nearby blue reflection.
function line(points) {
  let a = 0, b = 0;
  for (let pass = 0; pass < 2; pass++) {
    let n = 0, x = 0, y = 0, xy = 0, xx = 0;
    for (const [u, v] of points) {
      if (pass && Math.abs(v - a*u - b) > 1.7) continue;
      x += u; y += v; xy += u*v; xx += u*u; n++;
    }
    if (n < 3 || n*xx === x*x) break;
    a = (n*xy - x*y) / (n*xx - x*x);
    b = (y - a*x) / n;
  }
  return [a, b];
}

function intersection([a, b], [c, d]) {
  const x = (c*b + d) / (1 - a*c);
  return [x, a*x + b];
}

// Bin the blue pixels along the major axis. In these local coordinates the
// two long edges are close to horizontal even when the camera is tilted.
function outline(size, width) {
  let x = 0, y = 0, xx = 0, yy = 0, xy = 0;
  for (let k = 0; k < size; k++) {
    const a = queue[k] % width, b = (queue[k] / width) | 0;
    x += a; y += b; xx += a*a; yy += b*b; xy += a*b;
  }
  x /= size; y /= size;
  const theta = .5 * Math.atan2(2*(xy/size-x*y), xx/size-x*x-yy/size+y*y);
  if (Math.abs(theta) > 1.22) return null;
  const c = Math.cos(theta), s = Math.sin(theta);
  let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
  const u = new Float32Array(size), v = new Float32Array(size);
  for (let k = 0; k < size; k++) {
    const a = (queue[k] % width) - x, b = ((queue[k]/width)|0) - y;
    u[k] = a*c + b*s; v[k] = b*c - a*s;
    minU = Math.min(minU,u[k]); maxU = Math.max(maxU,u[k]);
    minV = Math.min(minV,v[k]); maxV = Math.max(maxV,v[k]);
  }
  const w = maxU-minU+1, h = maxV-minV+1;
  if (w < 23 || h < 6 || w/h < 1.32 || w/h > 6 || size < w*h*.33) return null;
  function edges(us, vs, start, length, trim) {
    const low = new Float32Array(Math.ceil(length)).fill(Infinity);
    const high = new Float32Array(low.length).fill(-Infinity);
    for (let i = 0; i < size; i++) {
      const j = Math.round(us[i] - start);
      low[j] = Math.min(low[j], vs[i]); high[j] = Math.max(high[j], vs[i]);
    }
    const left = [], right = [];
    for (let j = Math.floor(trim*length); j < length*(1-trim); j++) {
      if (low[j] === Infinity || low[j] === undefined) continue;
      left.push([j+start,low[j]-.5]); right.push([j+start,high[j]+.5]);
    }
    return [line(left), line(right)];
  }
  const [top, bottom] = edges(u,v,minU,w,.16);
  const [left, right] = edges(v,u,minV,h,.23);
  if (Math.abs(top[0])>.33 || Math.abs(bottom[0])>.33 || Math.abs(left[0])>1.4 || Math.abs(right[0])>1.4) return null;
  const corners = [
    intersection(top, left), intersection(top, right),
    intersection(bottom, right), intersection(bottom, left)
  ].map(([a,b]) => [x+a*c-b*s, y+a*s+b*c]);
  const lengths = corners.map(([a,b],i) => Math.hypot(a-corners[(i+1)%4][0],b-corners[(i+1)%4][1]));
  if (lengths[0] < w*.66 || lengths[2] < w*.66 || lengths[1] < h*.48 || lengths[3] < h*.48) return null;
  const ratio = (lengths[0]+lengths[2]) / (lengths[1]+lengths[3]);
  if (ratio < 1.45 || ratio > 5.7) return null;
  return { corners, ratio, size, w, h };
}

// Perspective mapping from the unit square to the four observed corners.
function rectify({ data, width, height }, candidate) {
  const [a,b,c,d] = candidate.corners;
  const xu = b[0]-c[0], xv = d[0]-c[0], xuv = a[0]-b[0]+c[0]-d[0];
  const yu = b[1]-c[1], yv = d[1]-c[1], yuv = a[1]-b[1]+c[1]-d[1];
  const det = xu*yv-xv*yu;
  if (Math.abs(det) < 1) return null;
  const m = (xuv*yv-xv*yuv)/det, n = (xu*yuv-xuv*yu)/det;
  const ux = b[0]*(1+m)-a[0], vx = d[0]*(1+n)-a[0];
  const uy = b[1]*(1+m)-a[1], vy = d[1]*(1+n)-a[1];
  const out = new ImageData(220, 70);
  for (let j = 0, dst = 0; j < 70; ++j) {
    for (let i = 0; i < 220; ++i, dst+=4) {
      const u = (i+.5)/220, v = (j+.5)/70;
      const q = 1 / (m*u+n*v+1);
      const x = (ux*u+vx*v+a[0])*q, y = (uy*u+vy*v+a[1])*q;
      if (x < 0 || x >= width-1 || y < 0 || y >= height-1) return null;
      const px = x|0, py = y|0, dx = x-px, dy = y-py;
      const src = 4 * (px + width*py);
      for (let ch = 0; ch < 3; ch++) {
        const k = src+ch, l = k+4*width;
        out.data[dst+ch] = (1-dy)*((1-dx)*data[k] + dx*data[k+4]) + dy*((1-dx)*data[l]+dx*data[l+4]);
      }
      out.data[dst+3] = 255;
    }
  }
  return out;
}

// Check for white strokes inside the candidate. Plain blue patches and most
// sky / glazing are excluded even when their outlines are rectangular.
function contrast({data}) {
  let dx = 0, sum = 0, square = 0;
  const columns = new Float32Array(220);
  for (let j = 13; j < 57; j++) {
    for (let i = 8; i < 212; i++) {
      const k = 4 * (j*220+i);
      const red = data[k];
      columns[i] += red / 44;
      sum += red; square += red*red;
      dx += Math.abs(red - data[k-12]);
    }
  }
  const count = 204*44, sd = Math.sqrt(Math.max(0, square/count - (sum/count)**2));
  if (sd < 9 || dx/count < 4) return 0;
  // Glass often has enough blue and overall contrast to pass the first test.
  // Real lettering leaves multiple strong vertical strokes distributed across
  // the plate, even after averaging away speckle and sensor noise.
  let active = 0;
  for (let offset = 8; offset < 210; offset += 29) {
    let variation = 0;
    for (let i = offset; i < offset+27; i++) variation += Math.abs(columns[i]-columns[i+1]);
    if (variation > 29) active++;
  }
  return active >= 5 ? sd + 2*dx/count : 0;
}

export function detect(image) {
  const { data, width:w, height:h } = image, count = w*h;
  if (!mask || mask.length !== count) {
    mask = new Uint8Array(count); queue = new Int32Array(count);
  }
  for (let i = 0, j = 0; i < count; i++, j+=4) {
    const r = data[j], g = data[j+1], b = data[j+2];
    mask[i] = +(b-r > Math.max(16, b*.23) && b-g > Math.max(10, (b-r)*.31) && g-r > -8);
  }
  // Remove a one-pixel perimeter so connected-component expansion never
  // wraps around rows. A clipped plate is intentionally not extrapolated.
  mask.fill(0,0,w); mask.fill(0,count-w);
  for (let y = 0; y < count; y+=w) mask[y] = mask[y+w-1] = 0;
  const neighbors = [-w-1,-w,-w+1,-1,1,w-1,w,w+1];
  const candidates = [];
  for (let seed = w; seed < count-w; seed++) {
    if (!mask[seed]) continue;
    mask[seed] = 0; queue[0] = seed;
    let size = 1, x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let j = 0; j < size; j++) {
      const i = queue[j], y = (i/w)|0, x = i-y*w;
      x0 = Math.min(x0,x); y0 = Math.min(y0,y); x1 = Math.max(x1,x); y1 = Math.max(y1,y);
      for (let k = 0; k < 8; k++) {
        const adj = i+neighbors[k];
        if (mask[adj]) {
          mask[adj] = 0;
          queue[size++] = adj;
        }
      }
    }
    if (size < 90 || size > count*.19 || x1-x0 < 19 || y1-y0 < 5 || x0<=1 || y0<=1 || x1>=w-2 || y1>=h-2) continue;
    const candidate = outline(size,w);
    if (candidate) {
      candidate.box = [x0,y0,x1-x0+1,y1-y0+1];
      candidates.push(candidate);
    }
  }
  let best = null, bestScore = 0;
  for (const item of candidates.sort((a,b) => b.size-a.size).slice(0,12)) {
    const plate = rectify(image,item);
    if (!plate) continue;
    const score = contrast(plate) * Math.pow(item.size,.22) * Math.exp(-.36*Math.abs(item.ratio-3.1));
    if (score <= bestScore) continue;
    best = { plate, box:item.box, corners:item.corners };
    bestScore = score;
  }
  return best;
}
