// Local-file transport for the bundled HTML. Binary payloads are only
// decoded when needed. The audio model is never loaded for MIDI or JSON.
const portable = (() => {
  function bytes(path) {
    const node = document.getElementById('data-' + path.split('?')[0])
    if (!node) throw new Error('离线资源缺失，请重新解压完整项目。')
    const data = node.textContent
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(data)
    const out = new Uint8Array(data.length / 4 * 3 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0))
    let pos = 0
    for (let i = 0; i < data.length; i += 65536) {
      const block = atob(data.slice(i,i+65536))
      for (let k = 0; k < block.length; k++) out[pos++] = block.charCodeAt(k)
    }
    return out
  }
  let workerURL
  function spawn() {
    if (!workerURL) {
      const source = 'self.bundledWorker=true;\n' + document.getElementById('workerSource').textContent
      workerURL = URL.createObjectURL(new Blob([source], {type:'text/javascript'}))
    }
    return new Worker(workerURL)
  }
  function send(worker, data, transfer) {
    if (data.vocal) {
      data.localModel = bytes('mask.onnx')
      data.localWasm = bytes('ort-wasm-simd.wasm')
      transfer.push(data.localModel.buffer, data.localWasm.buffer)
    }
    worker.postMessage(data, transfer)
  }
  return {bytes, spawn, send}
})()
