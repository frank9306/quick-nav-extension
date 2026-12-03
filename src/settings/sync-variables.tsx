import type { SyncVariable } from "../sync/settings-model"

export function SyncVariables({
  variables,
  onChange
}: {
  variables: SyncVariable[]
  onChange: (next: SyncVariable[]) => void
}) {
  function edit(index: number, change: Partial<SyncVariable>) {
    onChange(variables.map((v, i) => (i === index ? { ...v, ...change } : v)))
  }
  return (
    <div className="variable-list">
      <details>
        <summary>脚本变量（{variables.length}）</summary>
        <div className="variable-list">
          <small>
            按脚本需要添加，通过 <code>ctx.vars.变量名</code> 读取。
          </small>
          <button
            type="button"
            onClick={() =>
              onChange([
                ...variables,
                { name: "", value: "", sensitive: false }
              ])
            }>
            添加变量
          </button>
          {variables.map((v, i) => (
            <div className="custom-variable" key={i}>
              <label>
                变量名
                <input
                  aria-label={"变量名 " + (i + 1)}
                  value={v.name}
                  spellCheck={false}
                  placeholder="COLLECTION"
                  onChange={(e) => edit(i, { name: e.target.value })}
                />
              </label>
              <label>
                变量值
                {v.sensitive ? (
                  <input
                    aria-label={"变量值 " + (i + 1)}
                    type="password"
                    autoComplete="new-password"
                    value={v.value}
                    onChange={(e) => edit(i, { value: e.target.value })}
                  />
                ) : (
                  <textarea
                    aria-label={"变量值 " + (i + 1)}
                    rows={1}
                    value={v.value}
                    onChange={(e) => edit(i, { value: e.target.value })}
                  />
                )}
              </label>
              <div className="between variable-actions">
                <label className="inline">
                  <input
                    type="checkbox"
                    checked={v.sensitive}
                    onChange={(e) => edit(i, { sensitive: e.target.checked })}
                  />
                  敏感值
                </label>
                <button
                  type="button"
                  aria-label={"移除变量 " + (v.name || i + 1)}
                  onClick={() => onChange(variables.filter((_, j) => j !== i))}>
                  移除
                </button>
              </div>
            </div>
          ))}
        </div>
      </details>
    </div>
  )
}
