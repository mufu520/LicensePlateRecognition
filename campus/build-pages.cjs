// Run "node campus/build-pages.cjs" at the repo root after editing campus source.
// The previous photo demo and the shared inference runtime remain separate.
'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib')
const root=__dirname
const repo=path.dirname(root)
const esbuild=require(require.resolve('esbuild',{paths:[root,repo,...(process.env.BUILD_TOOLS?[process.env.BUILD_TOOLS]:[])]}))
const read=name=>fs.readFileSync(path.join(root,name),'utf8').replace(/\r\n/g,'\n')
const wasm=['ort-wasm-simd.wasm','ort-wasm.wasm']
function prepareRuntime(){
  for(const filename of wasm){
    const bytes=fs.readFileSync(path.join(repo,'vendor',filename))
    const packed=zlib.deflateSync(bytes,{level:9})
    if(!bytes.equals(zlib.inflateSync(packed)))throw Error('WASM round trip failed')
    fs.writeFileSync(path.join(root,'vision',filename+'.bin'),packed)
  }
}
const compactRuntime=`
import {unzlibSync as unpackRuntime} from '../world/decompress.js'
let loadedRuntime=null
async function runtimeUrls(){
  if(loadedRuntime)return loadedRuntime
  const plain='ort-wasm.wasm',simd='ort-wasm-simd.wasm'
  try{
    const canVectorize=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]))
    const file=canVectorize?simd:plain
    const response=await fetch(url(file+'.bin'))
    if(!response.ok)throw Error('Runtime package unavailable')
    const bytes=unpackRuntime(new Uint8Array(await response.arrayBuffer()))
    if(!WebAssembly.validate(bytes))throw Error('Runtime unsupported')
    const packed=URL.createObjectURL(new Blob([bytes],{type:'application/wasm'}))
    loadedRuntime={[plain]:shared('vendor/'+plain),[simd]:shared('vendor/'+simd),[file]:packed}
    return loadedRuntime
  }catch{return shared('vendor/')}
}
`
const base={
  absWorkingDir:root,bundle:true,write:false,charset:'utf8',format:'esm',platform:'browser',target:'es2022',
  minify:true,legalComments:'inline',alias:{three:'./world/three.module.js'}
}
const boundary={
  name:'paths',
  setup(build){
    build.onLoad({filter:/[\\/]world[\\/]index\.js$/},()=>({
      contents:read('world/index.js').replaceAll("new URL('./","new URL('./world/"),resolveDir:path.join(root,'world')
    }))
    build.onLoad({filter:/[\\/]vision[\\/]index\.js$/},()=>({
      contents:compactRuntime+read('vision/index.js').replace('new URL(path, import.meta.url)',"new URL('./vision/'+path, import.meta.url)").replace("new URL('../../' + path","new URL('../' + path").replace("ort.env.wasm.wasmPaths = shared('vendor/');","ort.env.wasm.wasmPaths = await runtimeUrls();"),resolveDir:path.join(root,'vision')
    }))
    build.onLoad({filter:/[\\/](opening|entry|evidence)\.js$/},args=>({
      contents:read(path.basename(args.path)).replace(/new URL\('\.\/(frames|media)\//g,"new URL('./campus/$1/"),resolveDir:root
    }))
  }
}
async function build(){
  prepareRuntime()
  const live=(await esbuild.build({...base,entryPoints:['app.js'],plugins:[boundary]})).outputFiles[0].text
  const version=crypto.createHash('sha256').update(live).digest('hex').slice(0,10)
  const startup=(await esbuild.build({...base,entryPoints:['entry.js'],external:['./app.js'],plugins:[boundary]})).outputFiles[0].text
    .replace(/import\(["']\.\/app\.js["']\)/g,`import("./campus/live.js?v=${version}")`)
    .replace(/new URL\(["']\.\/app\.js["'],/g,`new URL("./campus/live.js?v=${version}",`)
  if(startup.includes('./app.js')||startup.split('campus/live.js?v=').length!==3)throw Error('Retry URL must use the same published module.')
  if(!startup.includes('campus/live.js?v=')||!startup.includes('campus/frames/')||!startup.includes('campus/media/')||!live.includes('world/compact.bin')||!live.includes('./vision/'))throw Error('The bundled resource paths require review.')
  const css=['site','network','pages','journey'].map(file=>read(file+'.css')).join('\n')
  const style=esbuild.transformSync(css,{loader:'css',minify:true,charset:'utf8',target:'es2022'}).code
  const launch=`<script type="module">
    if(['#frontier','#decode','#backbone','#record','#method'].includes(location.hash))location.replace('./classic.html'+location.search+location.hash)
    else{
    ${startup.replace(/<\/script/gi,'<\\/script')}
    }
  </script>`
  const svg='data:image/svg+xml;base64,'+Buffer.from(read('car.svg')).toString('base64')
  const html=read('index.html')
    .replace(/(?:\.\/)?car\.svg/g,svg)
    .replace(/<link rel="stylesheet"[^>]+>/g,'')
    .replace(/<script type="importmap">[\s\S]*?<\/script>/,()=>'<style>'+style+'</style>')
    .replace(/<script type="module">[\s\S]*?<\/script>/,()=>launch)
    .replace('https://mufu520.github.io/LicensePlateRecognition/classic.html','./classic.html')
  if(html.includes('importmap')||!html.includes('campus/live.js?v='))throw Error('Unbundled entry')
  fs.writeFileSync(path.join(root,'live.js'),live)
  fs.writeFileSync(path.join(repo,'index.html'),html)
  console.log('Pages',version,'entry:',Buffer.byteLength(html),'gzip:',zlib.gzipSync(html).length,'live gzip:',zlib.gzipSync(live).length)
}
build().catch(err=>{console.error(err);process.exitCode=1})

