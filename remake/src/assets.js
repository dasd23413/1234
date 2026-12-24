// assets.js — 《金匠小铺》V3 GLB 资产接口（默认全程序化，无外部付费资源）
// loadModelAsset(THREE, url, fallbackFactory[, opts]) -> Promise<Group>
//   url 为空 / 加载失败 / 超时 -> fallbackFactory() 程序化模型（同步或异步均可）。
//   GLTFLoader 从仓库根目录动态 import（../../GLTFLoader.js），只加载一次并缓存；
//   加载失败后记住失败状态，后续直接走 fallback，不反复卡顿。
// ASSET_SLOTS：槽位注册表，url 可空（空=程序化）。将来放入自有 GLB 时
//   只需填 url（如 'assets/smith.glb'），调用方代码不变。

export const ASSET_SLOTS = {
  smith:         { url: '', description: '金匠角色模型（程序化 characters.js 兜底）' },
  customer:      { url: '', description: '顾客角色模型（程序化 characters.js 兜底）' },
  bench:         { url: '', description: '工作台（程序化 workshop.js 兜底）' },
  furnace:       { url: '', description: '熔炉（程序化 workshop.js 兜底）' },
  polishMachine: { url: '', description: '抛光机（程序化兜底）' },
  displayCase:   { url: '', description: '展示柜（程序化兜底）' },
  toolWall:      { url: '', description: '工具墙（程序化兜底）' },
  jewelry:       { url: '', description: '首饰展示模型（程序化 jewelry.js 兜底）' },
};

let loaderPromise = null;
let loaderFailed = false;

function loadGLTFLoaderClass() {
  if (loaderFailed) return Promise.reject(new Error('GLTFLoader unavailable'));
  if (!loaderPromise) {
    loaderPromise = import('../../GLTFLoader.js')
      .then((mod) => {
        const Loader = mod.GLTFLoader || mod.default;
        if (!Loader) throw new Error('GLTFLoader export not found');
        return Loader;
      })
      .catch((err) => {
        loaderFailed = true;
        loaderPromise = null;
        throw err;
      });
  }
  return loaderPromise;
}

async function runFallback(fallbackFactory, THREE) {
  if (typeof fallbackFactory !== 'function') {
    // 无兜底工厂时返回空 Group，保证调用方永远拿到可挂载对象
    return THREE && THREE.Group ? new THREE.Group() : null;
  }
  const obj = await fallbackFactory();
  if (obj && obj.userData) obj.userData.assetSource = 'procedural-fallback';
  return obj;
}

/**
 * 加载 GLB 模型，失败/超时回退程序化模型。
 * @param THREE three.js 命名空间
 * @param url   GLB 地址（空字符串直接走 fallback）
 * @param fallbackFactory () => Group | Promise<Group>
 * @param opts  { timeoutMs=8000, slot } slot 写入 userData.assetSlot
 * @returns Promise<Group>
 */
export async function loadModelAsset(THREE, url, fallbackFactory, opts) {
  const o = opts || {};
  const timeoutMs = o.timeoutMs != null ? o.timeoutMs : 8000;
  if (!url) {
    const obj = await runFallback(fallbackFactory, THREE);
    if (obj && obj.userData && o.slot) obj.userData.assetSlot = o.slot;
    return obj;
  }
  try {
    const GLTFLoader = await loadGLTFLoaderClass();
    const loader = new GLTFLoader();
    const gltf = await Promise.race([
      typeof loader.loadAsync === 'function'
        ? loader.loadAsync(url)
        : new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject)),
      new Promise((_, reject) => setTimeout(
        () => reject(new Error(`asset load timeout: ${url}`)), timeoutMs)),
    ]);
    const obj = (gltf && (gltf.scene || gltf.scenes?.[0])) || gltf;
    if (!obj || typeof obj !== 'object') throw new Error(`invalid GLB: ${url}`);
    if (obj.userData) {
      obj.userData.assetSource = 'glb';
      obj.userData.assetUrl = url;
      if (o.slot) obj.userData.assetSlot = o.slot;
      if (gltf.animations) obj.userData.animations = gltf.animations;
    }
    if (obj.traverse) {
      obj.traverse((node) => {
        if (node.isMesh) { node.castShadow = true; node.receiveShadow = true; }
      });
    }
    return obj;
  } catch (err) {
    const obj = await runFallback(fallbackFactory, THREE);
    if (obj && obj.userData) {
      obj.userData.assetError = String(err && err.message ? err.message : err);
      if (o.slot) obj.userData.assetSlot = o.slot;
    }
    return obj;
  }
}

/** 按槽位名加载：url 取 ASSET_SLOTS[slot].url（可空）。 */
export function loadAssetSlot(THREE, slot, fallbackFactory, opts) {
  const entry = ASSET_SLOTS[slot];
  const url = entry ? entry.url : '';
  return loadModelAsset(THREE, url, fallbackFactory,
    Object.assign({}, opts, { slot }));
}

/** 运行时注册/更新槽位（例如设置页选择本地模型后）。 */
export function registerAssetSlot(slot, url, description) {
  ASSET_SLOTS[slot] = {
    url: url || '',
    description: description || (ASSET_SLOTS[slot] && ASSET_SLOTS[slot].description) || '',
  };
  return ASSET_SLOTS[slot];
}

export default loadModelAsset;
