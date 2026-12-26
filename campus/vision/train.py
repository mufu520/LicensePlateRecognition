"""Rebuild the campus glyph classifier in-place. No vehicle or camera data is read.
Requires Python 3.10+, NumPy, OpenCV, PyTorch, Playwright and Edge (or Chromium).
"""

import base64
import json
import random
from pathlib import Path

import cv2
import numpy as np
import torch
from playwright.sync_api import sync_playwright
from torch import nn

HERE = Path(__file__).resolve().parent
CHARS = '京沪津渝冀晋蒙辽吉黑苏浙皖闽赣鲁豫鄂湘粤桂琼川贵云藏陕甘青宁新0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'
SEED = 29113
RNG = np.random.default_rng(SEED)
torch.set_num_threads(4)
torch.manual_seed(SEED)
cv2.setNumThreads(1)
random.seed(SEED)


def render_symbols():
    # Match the simulator's font metrics. Keep only one sample of each character.
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(channel='msedge', headless=True)
        except Exception:
            browser = p.chromium.launch(headless=True)
        page = browser.new_page()
        png = page.evaluate("""chars => {
            const strip = document.createElement('canvas')
            strip.width = 500 * 10
            strip.height = 520 * Math.ceil(chars.length/10)
            const c = strip.getContext('2d')
            c.scale(4,4)
            c.textAlign = 'center'
            c.textBaseline = 'middle'
            c.fillStyle = 'white'
            c.font = 'bold 86px Arial, Microsoft YaHei, sans-serif'
            for (let i=0;i<chars.length;i++) {
                c.fillText(chars[i],62+i%10*125,65+Math.floor(i/10)*130,44)
            }
            return strip.toDataURL().split(',')[1]
        }""", CHARS)
        browser.close()
    atlas = cv2.imdecode(np.frombuffer(base64.b64decode(png), np.uint8), -1)[:, :, 3]
    glyphs = []
    for i in range(len(CHARS)):
        x, y = (i % 10) * 500, (i // 10) * 520
        glyphs.append(cv2.resize(atlas[y:y+520, x:x+500], (125, 130), interpolation=cv2.INTER_AREA))
    return glyphs


def make_images(glyphs, n):
    frames, labels = [], []
    for label, glyph in enumerate(glyphs):
        for _ in range(n):
            # Simulate imperfect rectification, pixels lost on distant plates, rain and blur.
            a, b = RNG.uniform(.92, 1.08, 2)
            p, q = RNG.uniform(-.095, .095, 2)
            dx, dy = RNG.normal(0, (2.3, 3.5))
            inv = np.float32([[a, p, 62 - 27*a - 40*p + dx],
                              [q, b, 65 - 27*q - 40*b + dy]])
            image = cv2.warpAffine(glyph, inv, (54, 80), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
            lw = int(RNG.integers(6, 21))
            lh = max(6, round(lw * RNG.uniform(1.05, 1.6)))
            image = cv2.resize(image, (lw, lh), interpolation=cv2.INTER_AREA)
            image = cv2.resize(image, (12, 16), interpolation=cv2.INTER_LINEAR)
            x = image.astype('float32') + RNG.normal(0, RNG.uniform(0, 12), image.shape)
            if RNG.random() < .13:
                side = -1 if RNG.random() < .5 else 0
                x[:, side] += RNG.uniform(0, 80)
            frames.append(((x - x.mean()) / max(1, x.std())).ravel())
            labels.append(label)
    return torch.tensor(np.asarray(frames), dtype=torch.float32), torch.tensor(labels)


if __name__ == '__main__':
    chars = render_symbols()
    assert len(set(CHARS)) == len(CHARS) == 65
    print('Rasterized all 65 symbols.', flush=True)
    train, labels = make_images(chars, 512)
    valid, targets = make_images(chars, 64)
    print('Training:', len(train), 'validation:', len(valid), flush=True)
    net = nn.Sequential(nn.Linear(192, 96), nn.ReLU(), nn.Dropout(.08), nn.Linear(96, len(CHARS)))
    opt = torch.optim.AdamW(net.parameters(), lr=.003)
    loss = nn.CrossEntropyLoss()
    for epoch in range(18):
        net.train()
        for idx in torch.randperm(len(train)).split(256):
            opt.zero_grad()
            loss(net(train[idx]), labels[idx]).backward()
            opt.step()
        net.eval()
        with torch.no_grad():
            correct = int((net(valid).argmax(1) == targets).sum())
        print('Epoch', epoch + 1, 'validation correct:', correct, flush=True)
    dst = HERE / 'models'
    dst.mkdir(exist_ok=True)
    with (dst / 'glyphs.f32').open('wb') as fp:
        for param in net.parameters():
            param.detach().numpy().astype('<f4').tofile(fp)
    data = dict(seed=SEED, classes=CHARS, architecture=[192,96,65], epochs=18,
                train=len(train), validation=len(valid), correct=correct,
                scope='单个合成字符。训练与验证共用同一套字体，验证样本独立随机生成。')
    (dst / 'training.json').write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
