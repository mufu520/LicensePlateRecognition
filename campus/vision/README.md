# 东门实验的本地识别模块

识别入口为 `recognize(canvas, {model: 'campus'})`。模块在读取完整画面后才异步加载模型，可选的预热接口为 `prepare('campus')` 或 `prepare('original')`。返回值包含读数 `text`、图像坐标 `box = [x,y,width,height]`、模型名、包含检测在内的耗时 `ms`。检测到候选蓝牌时还返回校正图 `crop` 和角点 `corners`。没有候选时 `box` 为空，`text` 为空串。模型资源不可用时入口抛出错误。

两条识别路线共用一套按颜色和形状筛选的蓝牌检测器。它搜索整幅帧，提取蓝色连通区域，通过主轴、边缘拟合和四角透视映射，生成 220 × 70 的车牌裁图。由框内的字符对比度协助排除纯色物体。相机坐标、车牌号码与三维模型中的标注均不传入识别模块。限制包括车牌过小、遮挡、强烈倾斜、背景蓝色、反光和失去蓝白对比度时的漏检或误检。

## 合成字符 MLP

根据仿真使用的七位蓝牌排版划分字符区。每个字符的 12 × 16 个归一化采样值依次经过全连接层、ReLU 与输出层。使用统一的微小位移和缩放候选来处理车牌边框，按七个字符的分类间隔选取同一对齐方式。首位限 31 个省级简称，第二位限字母，余下五位为数字或字母。间隔太小或对比不足显示问号。

模型以 65 种字符各 512 张独立合成变体训练 18 轮。字体与车辆模型的排版一致，通过位移、轻度形变、随机降采样和噪声等方式生成样本。训练与独立随机生成的验证样本共用同一套字体。验证对象为单个字符，验证结果不衡量整牌识别、人工构造的场景帧或现实道路表现。

`models/training.json` 记录训练次数、字符集和验证计数。权重 `models/glyphs.f32` 按两层的权重、偏置顺序存储为小端 float32。可在已安装 Python、PyTorch、OpenCV、NumPy、Playwright 与 Edge 的机器上运行 `python train.py` 重建当前目录下的权重和训练信息。重建会覆盖这两个文件，操作系统字体或软件版本不同会影响结果。

## 原站中文车牌 OCR

复用原课程网站的中文车牌模型。校正图缩放为 168 × 48，按 BGR 通道送入网络，最后以贪心 CTC 解码。此路线不套用第一条路线的七字符分类约束。两种方法的差异也包含预处理和解码，实验无法单独推断某类训练数据的影响。

使用相对路径和本地静态 HTTP 服务，浏览时无需外网。上游文件均取自 [原站固定版本](https://github.com/mufu520/LicensePlateRecognition/tree/45188e207e498c02e5769934fb8e7725eabb9ce8)。

* 仓库根目录的 [models/plate-ocr.onnx](../../models/plate-ocr.onnx) 来自 [原版识别网络](https://github.com/we0091234/Chinese_license_plate_detection_recognition/tree/670b765c09fff11850a7b1c542787ad66c24ae50) 的识别分支，许可见 [plate-ocr.txt](../../licenses/plate-ocr.txt)。
* 根目录的 [vendor/](../../vendor/) 中的 ONNX Runtime Web 1.17.3 使用单线程 WASM。许可及第三方声明见 [onnxruntime.txt](../../licenses/onnxruntime.txt) 和 [onnxruntime-notices.txt](../../licenses/onnxruntime-notices.txt)。
