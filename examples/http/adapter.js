// HTTP JSON 适配器。添加普通变量 SYNC_URL；需要鉴权时添加敏感变量 TOKEN。
// @connect $SYNC_URL
async function read({ request, vars }) {
  const secret = vars.TOKEN
  const headers = secret ? { Authorization: "Bearer " + secret } : {}
  const response = await request(vars.SYNC_URL, { headers })
  if (response.status === 404) return { revision: null, document: null }
  if (response.status !== 200 || !response.headers.etag)
    throw Error("读取失败或缺少 ETag")
  return {
    revision: response.headers.etag,
    document: JSON.parse(response.text)
  }
}

async function write({ request, vars }, document, revision) {
  const headers = { "Content-Type": "application/json" }
  if (vars.TOKEN) headers.Authorization = "Bearer " + vars.TOKEN
  if (revision === null) headers["If-None-Match"] = "*"
  else headers["If-Match"] = revision
  const response = await request(vars.SYNC_URL, {
    method: "PUT",
    headers,
    body: JSON.stringify(document)
  })
  if (response.status === 409 || response.status === 412) return false
  if (response.status < 200 || response.status >= 300)
    throw Error("写入失败 (" + response.status + ")")
  return true
}
