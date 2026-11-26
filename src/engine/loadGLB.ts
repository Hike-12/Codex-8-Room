import { LoadingManager } from 'three'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import decoder from 'three/addons/libs/draco/gltf/draco_decoder.wasm?url'
import wrapper from 'three/addons/libs/draco/gltf/draco_wasm_wrapper.js?url'

export async function loadGLB(buffer: ArrayBuffer) {
  if (buffer.byteLength < 12 || new DataView(buffer).getUint32(0, true) !== 0x46546c67) {
    throw new Error('The file is not a valid binary glTF.')
  }
  const assets = new LoadingManager()
  assets.setURLModifier(url => {
    if (/^(blob:|data:)/.test(url)) return url
    throw new Error('GLB resources must be embedded in the file.')
  })
  const decoderAssets = new LoadingManager()
  decoderAssets.setURLModifier(url => url.endsWith('.wasm') ? decoder : wrapper)
  const draco = new DRACOLoader(decoderAssets).setWorkerLimit(2)
  try {
    const loader = new GLTFLoader(assets).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder)
    const gltf = await loader.parseAsync(buffer, '')
    return gltf.scene
  } finally {
    draco.dispose()
  }
}
