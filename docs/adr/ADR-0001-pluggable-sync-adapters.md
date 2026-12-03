# ADR-0001: Pluggable sync adapters

## Status

Accepted

## Date

2026-12-03

## Context

开源扩展要让不同服务承载同一组设备的导航和备忘。用户选择 OpenViking 作为个人后端。

## Decision

扩展拥有数据模型、合并和恢复规则。可替换的本机 JavaScript 脚本实现 read 和 write，负责对同源服务作版本读取与原子条件写入。凭据由各设备单独提供。仓库维护通用 HTTP 示例，个人后端脚本单独分发。

## Rationale

同一数据契约允许替换服务，保留冲突处理与历史恢复语义，也允许后端维护按站点或日期检索的附加视图。

## Alternatives

- 内置固定服务客户端会让其他服务的用户依赖一次扩展发版。
- 直接上传覆盖整份 JSON 会丢失并发提交。

## Consequences

- 服务须支持原子条件更新。兼容性变更应通过版本化的快照和明示迁移处理。
- 各设备需要分别配置服务授权和受信任的脚本。

## Related Issues

- [ISSUE-0002](../issues/ISSUE-0002-issue.md)

## Sources

- docs/issues/ISSUE-0002-issue.md
- docs/sync-adapters.md

## Supersedes

None.
