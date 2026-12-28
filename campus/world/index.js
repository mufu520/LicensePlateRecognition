import { skyDome, surfaceVertex, surfaceFragment, shadowFrag } from './exterior.js';
import { textureSet } from './textures.js';
import { decode } from './model.js';
import {trafficClearance} from './roads-fit.js';

// The original Blender export is already in metres. Keep the campus origin,
// elevation and northing intact, including the 8.6 cm eastern driveway.
const assets = {
  model: new URL('./compact.bin', import.meta.url),
  textures: new URL('./runtime.zip', import.meta.url),
  standard: new URL('./runtime-web.zip', import.meta.url),
  mobile: new URL('./runtime-mobile.zip', import.meta.url)
};
const lighting = {
  day:   { period: 0, sun: [ .87, -.414, .758], sky: 0xe2efff, fill: 0x948676, hemi: 1.75, key: 0xfff3d8, power: 2.15 },
  dusk:  { period: 1, sun: [-.857, .556, .288], sky: 0xd1d1e4, fill: 0x896451, hemi: 1.33, key: 0xffb45e, power: 2.26 },
  night: { period: 2, sun: [-.831, .542, .322], sky: 0x9ab2e4, fill: 0x566383, hemi: .67, key: 0xffcf96, power: .34 }
};

async function readBinary(url, progress) {
  const controller = new AbortController();
  let timeout;
  const watchdog=()=>{clearTimeout(timeout);timeout=setTimeout(()=>controller.abort(),45000)};
  try {
    watchdog();
    const response = await fetch(url, {signal:controller.signal});
    if (!response.ok) throw new Error('校园资源加载失败 ' + response.status + ' · ' + url.pathname);
    if (!response.body?.getReader) return new Uint8Array(await response.arrayBuffer());
    const reader = response.body.getReader(), chunks=[];
    let total=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      chunks.push(value);total+=value.length;watchdog();progress(total);
    }
    const data = new Uint8Array(total);
    let offset=0;
    for(const part of chunks){data.set(part,offset);offset+=part.length}
    return data;
  } catch(e) {
    if (controller.signal.aborted) throw Error('校园资源传输中断，请稍后重试。');
    throw e;
  } finally { clearTimeout(timeout) }
}

/**
 * Load the same mesh, lettering and texture atlas as the outdoor viewer.
 * HTML, photographic gallery and Blender project archive are not required.
 * Set scene.fog to THREE.FogExp2 or THREE.Fog to affect both campus and car.
 */
export async function loadWorld(THREE, renderer, scene, onProgress = () => {}) {
  const T = THREE, V = (...p) => new T.Vector3(...p), u = value => ({ value });
  const up = V(0, 0, 1);
  const centre = V(143, 4, .1);
  const small = renderer.capabilities.maxTextureSize < 8192 ||
    (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
    matchMedia('(max-width: 700px)').matches;
  // Keep the local shadow centred on the current sector rather than
  // regenerating the whole campus for each video frame.
  const farSize = small ? 1024 : 2048, nearSize = small ? 1280 : 2048;
  function depth(size) {
    const depthTexture = new T.DepthTexture(size, size, T.UnsignedIntType);
    depthTexture.minFilter = depthTexture.magFilter = T.NearestFilter;
    return new T.WebGLRenderTarget(size, size, {
      format: T.RedFormat, depthTexture, minFilter: T.NearestFilter, magFilter: T.NearestFilter
    });
  }
  onProgress(.04);
  const profile=typeof assets.model==='string'||new URLSearchParams(location.search).get('quality')==='full'?'textures':small?'mobile':'standard'
  const totals=[817542,{textures:9071784,standard:5673069,mobile:1543417}[profile]],received=[0,0]
  const [data, assetsZip] = await Promise.all([assets.model, assets[profile]].map(async (url,i) => {
    const update=n=>{
      received[i]=n
      const current=received[0]+received[1],size=totals[0]+totals[1]
      onProgress(.04+.47*Math.min(1,current/size),current,size)
    }
    const bytes = await readBinary(url,update);
    update(bytes.length);
    return bytes;
  }));
  const { maps, skies } = await textureSet(assetsZip, small);
  onProgress(.55);
  const campusDepth = depth(farSize), driveDepth = depth(nearSize), topDepth = depth(small ? 1024 : 1536);
  const sunDir = V();
  const uniforms = {
    ...maps, ...T.UniformsUtils.clone(T.UniformsLib.fog),
    depth0: u(campusDepth.depthTexture), depth1: u(driveDepth.depthTexture), depthTop: u(topDepth.depthTexture),
    sunM: u(new T.Matrix4()), focusM: u(new T.Matrix4()), clay: u(0), crisp: u(small ? 0 : 1), hi: u(0),
    globalTexel: u(1 / farSize), localTexel: u(1 / nearSize), sunDir: u(sunDir),
    cloudYaw: u(0), period: u(0), clockSec: u(0),
    probe: u(null), useCube: u(0), probePos: u(V()), waterMap: u(null), waterOn: u(0), facadeMap: u(null), facadeOn: u(0),
    waterM: u(new T.Matrix4()), facadeM: u(new T.Matrix4()), clipIt: u(new T.Vector4()), front: u(new T.Vector4()),
    pass: u(0), glow: u(null), wet: u(0)
  };
  const base = {uniforms, vertexShader: surfaceVertex, fragmentShader: surfaceFragment, side: T.DoubleSide, fog: true};
  const surface = new T.ShaderMaterial(base);
  const decal = new T.ShaderMaterial({...base, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2});
  const glazing = new T.ShaderMaterial({...base, defines:{GLAZED_SCREEN:1}, transparent: true, depthWrite: false});
  glazing.forceSinglePass = true;
  const opaqueDepth = new T.MeshDepthMaterial({side: T.DoubleSide});
  const foliageDepth = new T.ShaderMaterial({
    uniforms: {leaf: maps.leaf, clockSec: uniforms.clockSec},
    vertexShader: surfaceVertex, fragmentShader: shadowFrag, side: T.DoubleSide
  });
  const {root, meshes, trees, glow} = decode(data, surface, false);
  trafficClearance(root)
  root.name = '苏州大学未来校区 · 建筑外景';
  uniforms.glow.value = glow;
  const dome = skyDome(uniforms);
  dome.name = '天空';
  const skyFill = new T.HemisphereLight();
  skyFill.position.copy(up);
  const key = new T.DirectionalLight();
  key.target.position.copy(centre);
  scene.add(root, dome, skyFill, key, key.target);
  onProgress(.8);

  // Keep distant instanced trees in the low-poly form. Use the high detail
  // variant for the entrance only, where both camera and vehicle move.
  function detail(){
    for (const tree of trees) {
      const a = tree.userData;
      const d = a.box.distanceToPoint(centre);
      if (a.bike) tree.visible = d < (small ? 36 : 94);
      else if (a.shrub) tree.visible = d < (small ? 65 : 148);
      else if (a.lod) tree.visible = (a.lod > 0) === (d < (small ? 29 : 56));
    }
  }
  detail()
  const isDecal = m => m.name === '_graphics' || m.name === 'wsigns';
  const isGlass = m => m.name.startsWith('_skin_');
  function projectLight(target, halfWidth, near, far, position, anchor, matrix) {
    const view = new T.OrthographicCamera(-halfWidth, halfWidth, halfWidth, -halfWidth, near, far);
    if (matrix) view.up.copy(up);
    view.position.copy(position);
    view.lookAt(anchor);
    view.updateMatrixWorld(true);
    if (matrix) matrix.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(root, view);
  }
  let active = '';
  function setLight(mode,x=143,y=4,driving=false) {
    const config = lighting[mode] || lighting.day;
    const updateAll=active!==mode
    if (!updateAll&&Math.hypot(x-centre.x,y-centre.y)<(driving?23:.15)) return;
    centre.set(x,y,.1);key.target.position.copy(centre);detail()
    sunDir.set(...config.sun).normalize();
    uniforms.period.value = config.period;
    uniforms.sky.value = skies[config.period];
    uniforms.cloudYaw.value = config.period === 0 ? .024 : .506;
    skyFill.color.set(config.sky);
    skyFill.groundColor.set(config.fill);
    skyFill.intensity = config.hemi;
    key.color.set(config.key);
    key.intensity = config.power;
    key.position.copy(centre).addScaledVector(sunDir, 185);
    const before = renderer.getRenderTarget();
    const previousScissor = renderer.getScissorTest();
    renderer.setScissorTest(false);
    for (const mesh of meshes) {
      mesh.material = opaqueDepth;
      mesh.visible = !isGlass(mesh) && !isDecal(mesh) && !mesh.userData.context;
    }
    for (const tree of trees) tree.material = foliageDepth;
    try {
      if (!active) projectLight(topDepth, 450, 0, 140, V(-140,0,120), V(-140,0,0));
      const middle = V(-140,0,0);
      if(updateAll)projectLight(campusDepth, 596, 1, 1751, middle.clone().addScaledVector(sunDir, 886), middle, uniforms.sunM.value);
      projectLight(driveDepth, 48, .2, 380, key.position, centre, uniforms.focusM.value);
      active = mode;
    } finally {
      renderer.setRenderTarget(before);
      renderer.setScissorTest(previousScissor);
      for (const mesh of meshes) {
        mesh.visible = true;
        mesh.material = isDecal(mesh) ? decal : isGlass(mesh) ? glazing : surface;
      }
      for (const tree of trees) tree.material = surface;
    }
  }
  setLight('day');
  onProgress(1);
  return {
    root,
    setLight,
    setWet(enabled) { uniforms.wet.value = enabled ? 1 : 0; },
    setClock(seconds) { uniforms.clockSec.value = seconds; },
    dispose() {
      scene.remove(root, dome, skyFill, key, key.target);
      const geometries = new Set([dome.geometry]);
      for (const mesh of [...meshes, ...trees]) {
        geometries.add(mesh.geometry);
        if (mesh.isInstancedMesh) mesh.dispose();
      }
      for (const geometry of geometries) geometry.dispose();
      for (const resource of [surface, decal, glazing, opaqueDepth, foliageDepth, dome.material,
         campusDepth, driveDepth, topDepth, glow, ...skies, maps.leaf.value, maps.ink.value,
         maps.signs.value, maps.tiles.value]) resource.dispose();
    }
  };
}
