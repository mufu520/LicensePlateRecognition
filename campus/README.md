# 下一辆，请进！ · 校园里的车牌识别

如果只能装一台摄像头，应该选哪里？沿苏州大学未来校区的模拟车道，观察同一辆车如何被不同位置的相机看见。看完 24 秒的 1080p 片头可以进校园自己摆机位，也可以从顶部的「研究发现」选一个案例，再去「门岗决策」试试放行规则。

[看校园片头](https://mufu520.github.io/LicensePlateRecognition/) · [先猜一个位置](https://mufu520.github.io/LicensePlateRecognition/#guide) · [逐帧追查误读](https://mufu520.github.io/LicensePlateRecognition/#findings) · [体验门岗值班](https://mufu520.github.io/LicensePlateRecognition/#decision)

## 可以复查的三个问题

- **北岸弯道**　[第 20 帧](https://mufu520.github.io/LicensePlateRecognition/#findings?angle=10.7&frame=20) 中，定位框落在自行车筐。对照 [第 26 帧](https://mufu520.github.io/LicensePlateRecognition/#findings?angle=10.7&frame=26)，看看定位框和两种读数发生了什么变化。在 [15.7° 俯角](https://mufu520.github.io/LicensePlateRecognition/#findings?angle=15.7&frame=20) 时，第 20 帧读对了，但整段只读对 8 帧。可以生成同帧对照图。
- **体育馆外**　[白天](https://mufu520.github.io/LicensePlateRecognition/#weather?plate=1&weather=rain&model=m&pair=day)和[夜晚](https://mufu520.github.io/LicensePlateRecognition/#weather?plate=1&weather=wet&model=m&pair=night)分别切换有雨、无雨。在同一批 8 块虚拟车牌中，转弯后机位白天开雨景多读对 16 帧，夜间却少读对 22 帧。可以换模型检查比较结果。模拟雨景同时改变多个视觉条件。
- **东门**　[不同车速的剩余时间](https://mufu520.github.io/LicensePlateRecognition/#timing) 按连续读对三帧后的模拟路程计算。真正作决定时不知道真值，在门岗实验中改用首个完整号码、连续三个相同号码、五帧投票或双模型一致来判断。

公开记录共 122 趟模拟、4,628 帧，每帧分别用两种模型识别。页面下方可下载参数和逐帧读数。门岗示例使用有意选取的相似虚拟号码，不能由此推断真实校园识别率。数据仅用于课程讨论。不同设备的渲染、字体和材质精度可能影响本机复算。

## 自己做实验

[选址对比](https://mufu520.github.io/LicensePlateRecognition/#study) 支持三处机位、两种天气的联测。[部署实验室](https://mufu520.github.io/LicensePlateRecognition/#lab) 允许在校内道路上布设立杆或横杆。进入单机监控后，使用「用这个机位测放行」可在当前浏览器重新计算一整趟双模型读数。私人手记与已保存实验保留在本机，可以导出离线展示页。详细步骤见 [使用和实验说明](使用和实验说明.md)。

校园几何来自刘燠提供的自建校区模型，片头以该模型为基础用 AI 制作。校园选址与天气问题由刘燠提出，网页实现、模拟取样和案例整理由 Codex 协助。没有使用真实门岗摄像头或真实通行名单。

## 开发

GitHub Pages 使用仓库根目录的 `index.html`，不需要在线构建服务。预览完整仓库可运行 `python -m http.server 8765 --bind 127.0.0.1`，在浏览器中访问 <http://127.0.0.1:8765/>。开发时打开 <http://127.0.0.1:8765/campus/> 直接预览源码。WebGL 2 仅在进入三维模式时需要，WebAssembly 用于原站 OCR。

- `entry.js` 负责八个页面的统一导航，按需加载三维场景。`journey.js`、`gym.js`、`gate.js` 和 `policy.js` 管理公开回放、复核和决策。`samples.js` 与 `frames/` 为保存的实验记录和压缩展示画面。
- `app.js`、`scene.js` 与 `world/` 管理三维实验。`world/compact.bin` 为原模型的无损重排版。网页按设备选择 `runtime-web.zip` 或 `runtime-mobile.zip`。在主网址后加 `?quality=full#lab` 可选用原始材质包。
- `vision/` 中的合成字符模型与原站共用的 [ONNX 模型](../models/plate-ocr.onnx) 都在浏览器运行。网页使用压缩的运行库副本，离线版内嵌模型。许可见 [通用许可](../licenses/)、[Three.js](world/three-LICENSE.txt)、[fflate](world/fflate-LICENSE.txt)。
- 修改源码后，在仓库根目录运行 `npm install --no-save --package-lock=false esbuild@0.28.2` 和 `node campus/build-pages.cjs`，同步生成根目录的入口、`campus/live.js` 和压缩运行库。运行 `node campus/build-offline.cjs` 可另做高清离线版。请将离线版和 node_modules 留在本地。

