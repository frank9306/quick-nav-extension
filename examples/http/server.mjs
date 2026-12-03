// Single-process example. Terminate TLS at your reverse proxy for remote devices.
import { createHash, timingSafeEqual } from "node:crypto"
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { dirname, resolve } from "node:path"

const filepath = resolve(process.env.QUICKNAV_FILE || "quicknav-snapshot.json")
const secret = process.env.QUICKNAV_TOKEN
if (!secret) throw Error("Set QUICKNAV_TOKEN before starting the service.")
const hash = (data) => createHash("sha256").update(data).digest()
function current() {
  try {
    return readFileSync(filepath)
  } catch (e) {
    if (e.code === "ENOENT") return null
    throw e
  }
}
const server = createServer(async (req, res) => {
  function reply(code, body = "", headers = {}) {
    res.writeHead(code, { "Cache-Control": "no-store", ...headers })
    res.end(body)
  }
  try {
    if (req.url !== "/snapshot") return reply(404)
    if (
      !timingSafeEqual(
        hash(req.headers.authorization || ""),
        hash("Bearer " + secret)
      )
    )
      return reply(401)
    if (req.method === "GET") {
      const bytes = current()
      return bytes
        ? reply(200, bytes, {
            "Content-Type": "application/json",
            ETag: '"' + hash(bytes).toString("hex") + '"'
          })
        : reply(404)
    }
    if (req.method !== "PUT") return reply(405)
    const chunks = []
    let length = 0
    for await (const chunk of req) {
      length += chunk.length
      if (length > 32 * 1024 * 1024) return reply(413)
      chunks.push(chunk)
    }
    const input = Buffer.concat(chunks)
    try {
      JSON.parse(input.toString("utf8"))
    } catch {
      return reply(400)
    }
    // Compare and replace without yielding between the check and atomic rename.
    const bytes = current()
    if (
      bytes
        ? req.headers["if-match"] !== '"' + hash(bytes).toString("hex") + '"'
        : req.headers["if-none-match"] !== "*"
    )
      return reply(412)
    mkdirSync(dirname(filepath), { recursive: true })
    writeFileSync(filepath + ".tmp", input)
    renameSync(filepath + ".tmp", filepath)
    return reply(204)
  } catch {
    return reply(500)
  }
})
server.listen(Number(process.env.PORT || 8916), "127.0.0.1", () =>
  console.log("QuickNav HTTP adapter ready on", server.address().port)
)
