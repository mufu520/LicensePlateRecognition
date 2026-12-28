// Run node build-offline.cjs from Windows or another machine with esbuild.
// All transformations are in memory. The editable campus directory is read-only.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {deflateSync} = require('node:zlib');
const shared=fs.existsSync(path.join(__dirname,'world','compact.bin'));
const root = shared?__dirname:path.join(__dirname, 'campus');
const repo = path.dirname(root);
const destination = path.join(repo, '下一辆请进-未来校区.html');
function diskPath(p){
  // The editable package has the full delivery master. The public repository
  // carries the streaming encode and the older, lower-bitrate intro.mp4.
  if(shared&&p==='media/intro.mp4')return path.join(root,'media/web-intro.mp4')
  if(shared&&(/^vision\/(vendor|licenses)\//.test(p)||p==='vision/models/plate-ocr.onnx'))return path.join(repo,p.slice(7))
  return path.join(root,p)
}
const read = p => fs.readFileSync(diskPath(p),'utf8').replace(/\r\n/g,'\n');
const esbuild = require(require.resolve('esbuild', {
  paths:[__dirname, repo, path.join(repo,'工作记录','工具')]
}));

const files = [
  'media/intro.mp4','media/poster.webp', 'world/compact.bin', 'world/runtime.zip',
  ...fs.readdirSync(path.join(root,'frames')).filter(f=>/\.(webp|mp4|png)$/.test(f)).map(f=>'frames/'+f),
  'vision/models/glyphs.f32', 'vision/models/training.json',
  'vision/models/plate-ocr.onnx',
  'vision/vendor/ort-wasm-simd.wasm', 'vision/vendor/ort-wasm.wasm'
];
const notices = [
  'world/three-LICENSE.txt','world/fflate-LICENSE.txt',
  'vision/README.md','vision/licenses/onnxruntime.txt',
  'vision/licenses/onnxruntime-notices.txt','vision/licenses/plate-ocr.txt'
];

// Keep the large binary assets out of the JavaScript parser. WASM modules are
// zlib-compressed and only the one chosen by ONNX Runtime gets expanded.
function embedded(name) {
  let bytes = fs.readFileSync(diskPath(name));
  const compress = /\.(wasm|onnx)$/.test(name);
  if (compress) bytes = deflateSync(bytes, {level:9});
  return '<script type="application/octet-stream" id="asset:' + name + '"' +
    (compress ? ' data-zlib="1"' : '') + '>' + bytes.toString('base64') + '</script>';
}
const runtime = `
import {unzlibSync} from './world/decompress.js';
const wasmUrls = new Map();
export function bytes(filename) {
  const asset = document.getElementById('asset:' + filename);
  if (!asset) throw Error('离线资源缺失 · ' + filename);
  let binary;
  if (Uint8Array.fromBase64) binary = Uint8Array.fromBase64(asset.textContent);
  else {
    const raw = atob(asset.textContent);
    binary = new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++) binary[i] = raw.charCodeAt(i);
  }
  return asset.dataset.zlib ? unzlibSync(binary) : binary;
}
export const wasmPaths = {};
for (const name of ['ort-wasm.wasm','ort-wasm-simd.wasm']) {
  Object.defineProperty(wasmPaths, name, {
    enumerable: true,
    get() {
      if (!wasmUrls.has(name)) {
        const contents = new Blob([bytes('vision/vendor/' + name)], {type: 'application/wasm'});
        wasmUrls.set(name, URL.createObjectURL(contents));
      }
      return wasmUrls.get(name);
    }
  });
}
`;

function change(input, match, value) {
  const output = input.replace(match, () => value);
  if (output === input) throw Error('入口格式已变，需要更新离线构建器 · ' + match);
  return output;
}

// Adapt only the original URL loading boundaries. Detection, neural network
// inference and 3D shaders remain the same as the HTTP version.
const assetsPlugin = {
  name:'campus-assets',
  setup(build) {
    build.onResolve({filter:/^offline-assets$/}, () => ({path:'runtime',namespace:'embedded'}));
    build.onLoad({filter:/.*/,namespace:'embedded'}, () => ({contents:runtime,resolveDir:root}));
    build.onLoad({filter:/[\\/]world[\\/]index\.js$/}, () => {
      let contents = read('world/index.js');
      for (const file of ['compact.bin','runtime.zip','runtime-mobile.zip','runtime-web.zip']) {
        contents = change(contents, "new URL('./" + file + "', import.meta.url)", "'world/" + file + "'");
      }
      contents = change(contents, /async function readBinary\(url, progress\)\s*\{[\s\S]*?\n\}/,
        'async function readBinary(name) { return offlineBytes(name); }');
      return {contents:"import {bytes as offlineBytes} from 'offline-assets';\n" + contents};
    });
    build.onLoad({filter:/[\\/]vision[\\/]index\.js$/}, () => {
      let contents = read('vision/index.js');
      if(shared)contents=contents.replace(/^const shared = .*;\r?$/m,'').replace(/\bshared\('/g,"url('");
      contents = change(contents, /const url\s*=\s*path\s*=>\s*new URL\(path,\s*import\.meta\.url\)\.href;/,
        "import {bytes as offlineBytes, wasmPaths} from 'offline-assets';");
      contents = change(contents, /await fetch\(url\(path\)\)/, "new Response(offlineBytes('vision/' + path))");
      contents = change(contents, /if\s*\(!globalThis\.ort\)\s*await new Promise\([\s\S]*?\n\s*\}\);/,
        "if (!globalThis.ort) throw Error('无法加载本地 ONNX Runtime');");
      contents = change(contents, "url('vendor/')", "wasmPaths");
      contents = change(contents, "url('models/plate-ocr.onnx')", "offlineBytes('vision/models/plate-ocr.onnx')");
      return {contents};
    });
  }
};

function safeScript(text) {
  return text.replace(/<\/script/gi,'<\\/script');
}
async function buildStandalone() {
  const result = await esbuild.build({
    absWorkingDir:root, entryPoints:['entry.js'], bundle:true, platform:'browser',
    alias:{three:'./world/three.module.js'}, format:'esm', target:'es2022',
    charset:'utf8', minify:true, legalComments:'inline', write:false, plugins:[assetsPlugin]
  });
  if (result.outputFiles.length !== 1) throw Error('预期只有一个页面脚本');
  const source = result.outputFiles[0].text;
  const onnx = read('vision/vendor/ort.wasm.min.js').replace(/^\/\/# sourceMappingURL=.*$/gm,'');
  const boot = [
    ...notices.map(name => '<script type="text/plain" data-license="'+name+'">\n'+
      safeScript(read(name))+'\n</script>'),
    ...files.map(embedded),
    '<script>\n' + safeScript(onnx) + '\n</script>',
    '<script type="module">\n(async()=>{\n' + safeScript(source) + '\n})().catch(err=>{',
    '  console.error(err);document.querySelector("#opening").hidden=true;const box=document.querySelector("#loading");box.hidden=false;',
    '  box.querySelector("span").textContent="加载失败，请检查浏览器的 WebGL 2 支持。"+err.message;',
    '  box.querySelector("progress").hidden=true;',
    '});\n</script>'
  ].join('\n');
  const icon = 'data:image/svg+xml;base64,' + Buffer.from(read('car.svg')).toString('base64');
  let html = read('index.html');
  html = change(html, /(?:\.\/)?car\.svg/g, icon);
  html = change(html, /<link rel="stylesheet" href="\.\/site\.css"\s*\/?>/, '<style>\n'+read('site.css')+'\n</style>');
  html = change(html, /<link rel="stylesheet" href="\.\/network\.css"\s*\/?>/, '<style>\n'+read('network.css')+'\n</style>');
  html = change(html, /<link rel="stylesheet" href="\.\/pages\.css"\s*\/?>/, '<style>\n'+read('pages.css')+'\n</style>');
  html = change(html, /<link rel="stylesheet" href="\.\/journey\.css"\s*\/?>/, '<style>\n'+read('journey.css')+'\n</style>');
  html = change(html, /<script type="importmap">[\s\S]*?<\/script>/,'');
  html = change(html, /<script type="module">[\s\S]*?<\/script>/,boot);
  fs.writeFileSync(destination,html,'utf8');
  console.log(destination, (Buffer.byteLength(html)/1048576).toFixed(2)+' MiB');
}
buildStandalone().catch(error=>{console.error(error);process.exitCode=1});
