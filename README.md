# 下一辆，请进！ · 校园里的车牌识别

如果只能装一台摄像头，应该选哪里？沿苏州大学未来校区的模拟车道，观察同一辆车如何被不同位置的相机看见。看完 24 秒的 1080p 片头可以进校园自己摆机位，也可以从顶部的「研究发现」选一个案例，再去「门岗决策」试试放行规则。

[看校园片头](https://mufu520.github.io/LicensePlateRecognition/) · [先猜一个位置](https://mufu520.github.io/LicensePlateRecognition/#guide) · [逐帧追查误读](https://mufu520.github.io/LicensePlateRecognition/#findings) · [体验门岗值班](https://mufu520.github.io/LicensePlateRecognition/#decision)

## 可以复查的三个问题

- **北岸弯道**　[第 20 帧](https://mufu520.github.io/LicensePlateRecognition/#findings?angle=10.7&frame=20) 中，定位框落在自行车筐。对照 [第 26 帧](https://mufu520.github.io/LicensePlateRecognition/#findings?angle=10.7&frame=26)，看看定位框和两种读数发生了什么变化。在 [15.7° 俯角](https://mufu520.github.io/LicensePlateRecognition/#findings?angle=15.7&frame=20) 时，第 20 帧读对了，但整段只读对 8 帧。可以生成同帧对照图。
- **体育馆外**　[白天](https://mufu520.github.io/LicensePlateRecognition/#weather?plate=1&weather=rain&model=m&pair=day)和[夜晚](https://mufu520.github.io/LicensePlateRecognition/#weather?plate=1&weather=wet&model=m&pair=night)分别切换有雨、无雨。在同一批 8 块虚拟车牌中，转弯后机位白天开雨景多读对 16 帧，夜间却少读对 22 帧。可以换模型检查比较结果。模拟雨景同时改变多个视觉条件。
- **东门**　[不同车速的剩余时间](https://mufu520.github.io/LicensePlateRecognition/#timing) 按连续读对三帧后的模拟路程计算。真正作决定时不知道真值，在门岗实验中改用首个完整号码、连续三个相同号码、五帧投票或双模型一致来判断。

公开记录共 122 趟模拟、4,628 帧，每帧分别用两种模型识别。页面下方可下载参数和逐帧读数。门岗示例使用有意选取的相似虚拟号码，不能由此推断真实校园识别率。数据仅用于课程讨论。不同设备的渲染、字体和材质精度可能影响本机复算。

## 自己做实验

[选址对比](https://mufu520.github.io/LicensePlateRecognition/#study) 支持三处机位、两种天气的联测。[部署实验室](https://mufu520.github.io/LicensePlateRecognition/#lab) 允许在校内道路上布设立杆或横杆。进入单机监控后，使用「用这个机位测放行」可在当前浏览器重新计算一整趟双模型读数。私人手记与已保存实验保留在本机，可以导出离线展示页。详细步骤见 [使用和实验说明](campus/使用和实验说明.md)。

校园几何来自刘燠提供的自建校区模型，片头以该模型为基础用 AI 制作。校园选址与天气问题由刘燠提出，网页实现、模拟取样和案例整理由 Codex 协助。没有使用真实门岗摄像头或真实通行名单。

## 运行与修改

已构建的网页可直接发布到 GitHub Pages。修改校园源码与更新入口的步骤见 [校园开发说明](campus/README.md)。

## 原版实验

根目录的 `app.js`、`style.css`、`vision.js` 和 `assets/` 仍供 [classic.html](classic.html) 使用。旧版的天眼觉醒入口是 [classic.html#lab](https://mufu520.github.io/LicensePlateRecognition/classic.html#lab)，新版的 `#lab` 进入部署实验室。指向 `#decode`、`#backbone`、`#record`、`#method` 和 `#frontier` 的书签仍会进入相应的旧版页面。

<details>
<summary>展开原版的课程说明、模型来源与实验记录</summary>

人工智能概论第三篇第 22 章「车牌识别」的互动课程作品。读者可以从 20 张实拍训练图中选图标注，每确认一个框，浏览器就用已有标注更新轻量检测头，并在同一张保留照片上重新定位和读牌。照片、模型和推理运行时均随网站提供。

## 第一次体验

顶部四个页签分别是首页（`#home`）、天眼觉醒（`#lab`）、零号译码室（`#decode`）和时隙追影（`#frontier`）。切换页面会保留当前标签页内的训练轮次与译码回放位置。

1. 进入「天眼觉醒」，等待「实验就绪」。此时测试图只显示照片，置信度、IoU 和 OCR 读数均为空。
2. 在左图拖出车牌框，拖动角点可缩放；也可展开坐标输入，精确调整位置。点「试读我的框」可以直接读当前裁图。
3. 点「确认标注并检测」。右图的绿色实线表示本轮结果，橙色虚线表示上轮。勾选「显示标准框」可查看青色人工参考框。
4. 继续标注其余照片。点击「轮次记录」中的按钮，比较各轮预测、裁图、读数和 IoU 曲线。
5. 再做一次有意的错误标注，例如只框住车身，观察检测分数、位置和 OCR 如何变化。可随时重画，刷新页面后实验重新开始。

## 模型怎样工作

「天眼觉醒」底部的「天眼解剖室」（`#backbone`）展示单阶段检测、卷积权重共享与感受野、困难负样本和框回归。交互图以 `scene-12.jpg` 为输入：Sobel 示范取缩小灰度图的水平梯度绝对值；两幅 P3 图使用网站自己的预处理与 ONNX 模型预计算，展示索引 6 和 60 的通道，分别按通道的最小值与最大值映射颜色。切换视图只读取静态配图。

回放下方的进阶分析用当前样本每一时间步的完整 softmax 分布绘制字符后验热力图和预测熵曲线。热力图节选空白和最终读出的字符，熵按所有类别计算。两图与回放联动。展开公式后可比较单条贪心路径概率，以及 CTC 前向算法算出的目标号码路径概率和。方法见 Graves 等人在 ICML 2006 发表的 CTC 论文。

「零号译码室」是独立的 OCR 回放页。选择一张车牌后，浏览器对 168 × 48 的输入图运行识别网络。可以播放、逐步前进，或点击轨迹中的任意一格查看该步的前三位候选及 softmax 分数。轨迹中的圆点表示 CTC 空白。解码会合并连续重复的类别、略过空白，并保留由空白分隔的相同字符。切换页面会暂停播放并保留当前位置。

- **特征提取**。浏览器将 720 × 448 的图片缩放至 360 × 224，以 RGB 输入真实 YOLOv8n 权重的前五个模块。输出保留空间位置，网格大小为 45 × 28。每张图只提取一次特征。
- **训练**。每个网格位置取三个横向特征描述。轻量检测头含一组车牌前景权重和四组框回归权重。读者提供的框决定正负位置、中心偏移和尺寸目标；训练使用梯度更新和困难负样本采样。每轮从一致的初始参数出发，只使用读者当前确认的全部标注。修正标注会替换旧样本。
- **推理**。按检测头的 sigmoid 分数选择位置，对峰值附近的候选框加权合并。低于 0.5 阈值时报告未检出。分数未经概率校准，IoU 则由预测框与独立人工参考框的面积直接计算。
- **字符识别**。对当前裁图按上游要求进行 BGR 归一化，缩放至 168 × 48，送入中文车牌 OCR 网络；对输出执行 CTC 贪心解码。训练图的试读按钮与测试图自动读数共用同一模型。

本作训练范围是自定义检测头。YOLO 特征提取层和 OCR 权重保持冻结。训练样本少、测试图固定，曲线展示单个案例的变化，无法估计道路场景上的总体准确率。分类或定位失败时，OCR 仍可能对错误裁图输出字符。试验中不保证每轮表现变好。

## 时隙追影

灵感来自游戏 AI 插帧。第四页保留 `#frontier` 地址，研究运动画面中的车牌能否因补帧而更容易识别。浏览器依次展示 A/C、离线推算的中帧、现场 OCR 对照、封存的真帧 B 与人工核验号码。读者可对两个中间帧的相同车牌区域局部放大。

素材取自 [fanghon/lpr 的 test.mp4](https://github.com/fanghon/lpr/blob/0e83b6128436d9059048378546ead1f5afbc5e73/test.mp4)，仓库许可见 `licenses/fanghon-lpr.txt`。以下帧号从 0 起，视频约 30 fps，像素位移含相机运动。每组在同一个固定的 640 × 360 窗口截取，素材随站点提供。第三组先对两个端点降采样至 320 × 180，再用 7 × 5 核沿位移方向做线性拖影，最后放大；B 保留原始取景以便核对。

| 片段 | A / B / C | 人工核验号码 |
| --- | --- | --- |
| 白色 SUV（首字细笔画） | 84 / 88 / 92 | 苏AQ2L95 |
| 白色轿车（相似字符） | 12 / 16 / 20 | 苏A53D9P |
| 灰色轿车（模拟拖影） | 198 / 204 / 210 | 苏ABD220 |

前两组分别把 640 × 360 端点裁景以 BOX 采样缩至 141 × 79、198 × 112，再加入标准差为 4 的模拟亮度噪声（8 位 RGB，各通道共用同一噪声，NumPy default_rng 种子为原视频帧号加 14581），双线性放大回原尺寸。两组有效车牌宽约 34–37 像素。处理只作用于端点，展示的 B 始终来自摄像头的单帧原图。

AI 中帧使用 [RIFE v4.6 的 ncnn 实现](https://github.com/nihui/rife-ncnn-vulkan/releases/tag/20221029) 离线生成。输入仅为两个端点，插值时刻为 0.5。图片保存在 `assets/timegap/`，每组有 a、b、c、i 四张无损 WebP；帧号、人工核验号码与车牌裁区在 `cases.json`。补帧车牌框取两个端点框的均值，不使用 B 的标注。

在线运行的是本站已有的 OCR 模型。对 A+C 和 A+Î+C 分别收集本组贪心候选，用同一 CTC 前向算法计算候选在各帧上的对数概率之和并取最大值。得分用于排序。真实 B 不参与插帧、候选生成或投票。判分使用完整号码精确匹配。

本轮以同一视频的三条车辆轨迹筛查了 53 组帧对与降采样、噪声参数组合。其中 37 组基线已对，不再补帧；16 组基线读错，对它们运行 RIFE 后找到两辆不同车辆各一组由错变对的案例便停止筛选。Chrome 整页复验：白色 SUV 的 A 为「浙AQ2L95」、C 为「苏AQZL95」，补帧为「苏AQ2L95」，融合从「浙AQ2L95」变为正确整牌；白色轿车的 A 为「苏A5309P」、C 及补帧为「苏A53D9P」，融合从误选 0 改为选对 D。原灰色轿车保留作失败对照。筛选单位是同源片段及模拟参数组合，并非 53 辆独立过车，不能用展示比例估算总体收益。

盲测下方附短文《用按需插帧复核高速车辆的车牌号码》，说明冲突触发、后台线程、限时对照实验和算力局限。高速门架流程属于研究方案；本页实际执行的是前述三组藏帧盲测。

## 本地运行与发布

在含 `classic.html` 的目录启动静态服务器，然后打开 `http://127.0.0.1:8765/classic.html`。

```sh
python -m http.server 8765 --bind 127.0.0.1
```

读者只需访问网站。使用支持 WebAssembly 的现代浏览器，首次加载会下载同源 WASM 和模型文件。直接双击本地 HTML 时，浏览器可能阻止模型资源的读取。

GitHub Pages 使用 `main` 分支的 `/(root)` 目录部署。将仓库推送到 GitHub 后可在 **Settings → Pages → Deploy from a branch** 选择该来源。以 Pages 面板给出的正式地址为准。页面使用相对路径，可部署在项目子路径下。

## 仓库内容

| 路径 | 用途 |
| --- | --- |
| `classic.html`、`style.css` | 实验台、图片画布、轮次记录和响应式布局 |
| `app.js` | 标注、训练轮次、图像裁切预览与实验界面 |
| `decoder.js` | 用于字符轨迹回放 |
| `frontier.css`、`frontier.js` | 藏帧实验布局、分阶段揭晓与 OCR 对照 |
| `sequence-analysis.js` | 联动图表、信息熵读数与 CTC 前向计算 |
| `vision.js` | YOLO 特征、检测头训练与推理、CTC 解码和 IoU |
| `assets/` | 22 张教学照片（其中 20 张供读者标注）、AI 生成的像素校门封面、小车图标和标题字体 |
| `models/` | 可直接运行的特征提取器和 OCR 的 ONNX 文件 |
| `vendor/` | ONNX Runtime Web 1.17.3 和单线程 WASM 运行时 |
| `tools/export_models.py` | 将上游权重导出为本项目使用的两个模型 |
| `licenses/`、`LICENSE` | 第三方组件许可和本项目许可 |

## 素材、权重与协作说明

训练题库保留三张原有照片，另选 17 张 CCPD 实拍照片，来自 [CCPD 公开子集](https://github.com/1gubigu/ccpd/tree/7a61f4ea777da73c96e125ddd72d063b77219b1a)。数据作者为 Zhenbo Xu 等，原论文为 [Towards End-to-End License Plate Detection and Recognition: A Large Dataset and Baseline，ECCV 2018](https://openaccess.thecvf.com/content_ECCV_2018/papers/Zhenbo_Xu_Towards_End-to-End_License_ECCV_2018_paper.pdf)。站内训练与固定测试的划分服务于教学演示。原始照片的边框仅用于准备完整保留车牌的取景，交互训练使用读者自己的标注。

<details><summary>新增训练图的逐图来源</summary>

每张从原图左边缘及下表纵坐标开始，裁取 720 × 448 像素。

| 网页编号 | 拍摄条件 | 起始纵坐标 | 固定版本来源 |
| --- | --- | ---: | --- |
| 样本 4 | 街边实拍 | 122 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_base/01-86_91-298%26341_449%26414-458%26394_308%26410_304%26357_454%26341-0_0_14_28_24_26_29-124-24.jpg) |
| 样本 5 | 街边实拍 | 78 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_base/01-90_78-181%26326_369%26395-375%26403_178%26391_165%26323_362%26335-0_0_23_25_33_30_9-94-13.jpg) |
| 样本 6 | 街边实拍 | 262 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_base/01-90_86-307%26460_498%26529-501%26530_302%26528_303%26463_502%26465-0_0_14_10_33_32_29-108-26.jpg) |
| 样本 7 | 明暗变化 | 193 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_db/02-7_1-325%26351_517%26438-507%26438_325%26414_335%26351_517%26375-0_0_11_1_29_29_24-30-25.jpg) |
| 样本 8 | 明暗变化 | 298 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_db/05-10_19-223%26481_513%26625-499%26572_223%26625_237%26534_513%26481-0_0_18_9_29_26_29-24-2.jpg) |
| 样本 9 | 拍摄距离 | 278 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_fn/08-18_45-217%26464_565%26656-517%26558_217%26656_265%26562_565%26464-0_0_13_31_29_31_23-79-32.jpg) |
| 样本 10 | 拍摄距离 | 358 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_fn/1-5_57-0%26518_576%26663-576%26663_94%26618_0%26518_448%26563-0_0_1_1_29_31_29-68-134.jpg) |
| 样本 11 | 旋转视角 | 322 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_rotate/04-18_11-431%26437_623%26611-623%26553_445%26611_431%26495_609%26437-0_0_16_32_20_30_29-108-52.jpg) |
| 样本 12 | 旋转视角 | 258 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_rotate/08-21_18-262%26397_550%26629-542%26629_262%26516_270%26397_550%26510-0_0_8_33_24_30_33-53-34.jpg) |
| 样本 13 | 旋转视角 | 124 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_rotate/1-18_16-193%26286_541%26526-537%26526_193%26409_197%26286_541%26403-0_0_7_31_25_26_21-78-85.jpg) |
| 样本 14 | 倾斜视角 | 247 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_tilt/02-22_32-248%26422_392%26538-392%26538_259%26483_248%26422_381%26477-0_0_19_17_26_26_27-90-5.jpg) |
| 样本 15 | 倾斜视角 | 325 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_tilt/04-26_16-213%26440_405%26614-405%26527_228%26614_213%26527_390%26440-0_0_23_33_24_28_7-156-24.jpg) |
| 样本 16 | 天气变化 | 248 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_weather/02-1_10-178%26467_410%26539-410%26539_189%26535_178%26467_399%26471-0_0_2_33_31_33_18-80-28.jpg) |
| 样本 17 | 天气变化 | 325 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_weather/015-3_2-220%26571_394%26643-394%26631_222%26643_220%26583_392%26571-0_0_21_25_29_33_32-65-63.jpg) |
| 样本 18 | 模糊画面 | 273 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_blur/01-2_3-306%26477_450%26535-450%26535_307%26528_306%26477_449%26484-0_0_15_32_30_29_1-131-4.jpg) |
| 样本 19 | 模糊画面 | 308 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_blur/02-4_11-250%26466_442%26553-442%26553_259%26539_250%26466_433%26480-0_12_14_30_26_24_24-38-3.jpg) |
| 样本 20 | 综合挑战 | 265 | [原图](https://raw.githubusercontent.com/1gubigu/ccpd/7a61f4ea777da73c96e125ddd72d063b77219b1a/ccpd_challenge/01-2_0-273%26491_417%26549-417%26542_276%26549_273%26498_414%26491-0_0_8_27_25_28_20-80-17.jpg) |

</details>

作品由作者与 Codex 协作开发。网页交互、轻量训练头和实验安排围绕本次课程实现。基础模型和照片由上游项目提供。

- 横屏两侧的 `assets/road-camera.webp` 和 `assets/campus-gate.webp` 由 Krill Code 接口调用 `gpt-image-2.5` 生成，去底后分成两个透明 WebP。这两幅插画用于首页。其余 12 幅同风格道具由同一接口生成，再逐幅去底裁切；宽度达到 740 像素的横屏随页签切换场景。首页配岗亭、信号灯和过闸小车；「天眼觉醒」配巡检无人机、目标框蓝车、标注平板和校准板；「零号译码室」配车牌放大镜、数码管显示器和纸带打印机；「时隙追影」配神经芯片、多帧影像和接收天线。
  <details><summary>侧栏美术提示词</summary>

  An isometric 16-bit pixel art game sprite sheet, two equal halves on solid pure magenta for chroma key. Left sprite is a tall teal roadside license plate camera on a steel post, facing right, with one yellow warning light and striped curb. Right sprite is a small yellow hatchback with blue plate beside a campus gate with raised barrier, facing left. Crisp stepped pixels, deep indigo shadows, mint scan lights. Full separated subjects with generous margins, no lettering, no scenery.

  </details>
- 首页美术 `assets/night-gate.webp` 通过附件介绍的 Krill Code 生图接口调用 `gpt-image-2.5` 生成。提示词为 “Wide horizontal pixel art of a yellow hatchback seen from behind at a rainy campus checkpoint at night. Blue car plate, glowing scanner corners, coral taillights, guard booth and barrier gate. Teal and amber reflections on deep navy asphalt. Cinematic 16-bit arcade illustration, no text.” 该图仅用于作业封面，模型实验使用下列 CCPD 照片。
- 标题使用 [缝合像素字体](https://github.com/TakWolf/fusion-pixel-font/releases/tag/2026.11.10) 的简体中文 12px 等宽版，站内附使用字符的子集。完整许可位于 `licenses/fusion-pixel/`。导航小车按像素绘制。

- 照片取自 [CCPD 的五张演示图片](https://github.com/detectRecog/CCPD/tree/02aaea15137c4d2fe662e57d257c6822356e9304/rpnet/demo)。按 0 至 4 编号分别从原图纵坐标 300、300、250、250、270 起裁取 720 × 448 区域。样本 1、2、4 供标注，样本 1、4、3 用于字符轨迹回放，样本 0 用于逐轮测试。另见 `licenses/CCPD.txt`。
- 检测特征来自 [Ultralytics YOLOv8n](https://github.com/ultralytics/assets/releases/tag/v8.3.0) 的 `yolov8n.pt`，以 Ultralytics 8.3.40 导出，保留原网络前五个模块。本项目源代码按仓库根目录的 AGPL-3.0 发布。
- OCR 来自 [Chinese License Plate Detection & Recognition](https://github.com/we0091234/Chinese_license_plate_detection_recognition/tree/670b765c09fff11850a7b1c542787ad66c24ae50)。使用 `weights/plate_rec_color.pth` 的识别分支和 `plate_recognition/plateNet.py`，裁去颜色分类分支并转换为 ONNX。上游许可见 `licenses/plate-ocr.txt`。
- 浏览器运行时来自 [ONNX Runtime Web 1.17.3](https://www.npmjs.com/package/onnxruntime-web/v/1.17.3)。许可与第三方声明见 `licenses/onnxruntime*.txt`。

重建 ONNX 文件时，将上面的 `yolov8n.pt`、上游 `plateNet.py` 和重命名为 `ocr.pth` 的 OCR 权重放入同一目录。使用 PyTorch 2.4.1、Ultralytics 8.3.40、ONNX 1.15.0，运行 `python tools/export_models.py <该目录>`。网站已附模型，访问和发布都无需重建。

</details>
