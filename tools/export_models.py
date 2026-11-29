"""Build the two inference graphs from upstream weights listed in README."""
import argparse
import sys
from pathlib import Path

import torch
from ultralytics import YOLO

parser = argparse.ArgumentParser()
parser.add_argument('sources', type=Path, help='directory with yolov8n.pt, ocr.pth and plateNet.py')
paths = parser.parse_args().sources.resolve()
sys.path.insert(0, str(paths))
from plateNet import myNet_ocr_color

out = Path(__file__).resolve().parents[1] / 'models'
out.mkdir(exist_ok=True)
torch.set_num_threads(2)
backbone = YOLO(str(paths / 'yolov8n.pt')).model.model[:5].float().eval()
torch.onnx.export(backbone, torch.zeros(1, 3, 224, 360), str(out / 'yolo-p3.onnx'),
                  input_names=['image'], output_names=['features'], opset_version=13)
checkpoint = torch.load(paths / 'ocr.pth', map_location='cpu', weights_only=True)
net = myNet_ocr_color(cfg=checkpoint['cfg'], num_classes=checkpoint['state_dict']['newCnn.weight'].shape[0], export=True)
net.load_state_dict({k:v for k,v in checkpoint['state_dict'].items() if k in net.state_dict()}, strict=True)
torch.onnx.export(net.eval(), torch.zeros(1, 3, 48, 168), str(out / 'plate-ocr.onnx'),
                  input_names=['crop'], output_names=['logits'], opset_version=13)
