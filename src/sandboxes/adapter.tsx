// The manifest places this page in an opaque origin with no extension APIs.
const workerMain = `
  const calls = new Map()
  let seq = 0
  function rpc(kind,path, options = {}) {
    return new Promise((resolve, reject) => {
      const id = ++seq
      calls.set(id, {resolve, reject})
      self.postMessage({kind, id, path, options})
    })
  }
  const request=(path,options)=>rpc("request",path,options)
  const sha256=text=>rpc("hash",text)
  self.onmessage = async ({data}) => {
    if (data.kind === "response") {
      const pending = calls.get(data.id)
      if (!pending) return
      calls.delete(data.id)
      if (data.error) pending.reject(Error(data.error)); else pending.resolve(data.value)
      return
    }
    try {
      const api = new Function(data.script + "\\n;return {read,write}")()
      if (typeof api.read !== "function" || typeof api.write !== "function") throw Error("脚本须声明 read 和 write 函数。")
      const value = data.method === "check" ? true : await api[data.method]({request,sha256,vars:Object.freeze(data.vars),secret:data.secret,endpoint:data.endpoint}, ...data.args)
      self.postMessage({kind:"done",value})
    } catch (error) { self.postMessage({kind:"done",error:String(error?.message || "脚本未完成")}) }
  }
`
window.addEventListener("message", (event) => {
  if (
    event.source !== parent ||
    event.data !== "quicknav-adapter" ||
    !event.ports[0]
  )
    return
  const port = event.ports[0]
  const url = URL.createObjectURL(
    new Blob([workerMain], { type: "text/javascript" })
  )
  const worker = new Worker(url)
  URL.revokeObjectURL(url)
  worker.onerror = () =>
    port.postMessage({ kind: "done", error: "脚本运行失败。" })
  worker.onmessage = (e) => port.postMessage(e.data)
  port.onmessage = (e) => {
    if (e.data.kind === "stop") {
      worker.terminate()
      port.close()
    } else worker.postMessage(e.data)
  }
  port.start()
})
export default function AdapterSandbox() {
  return null
}
