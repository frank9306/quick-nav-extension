---
id: ISSUE-0002
title: "设置页与可替换的多设备同步"
status: done
priority: medium
created: 2026-12-03
updated: 2026-12-03
closed: 2026-12-03
related_adrs: ["ADR-0001"]
depends_on: []
---

# ISSUE-0002: 设置页与可替换的多设备同步

## Problem

现有管理页混合旧功能且仅能连接固定服务。

## Desired outcome

在通用设置页管理收藏和壁纸，通过可替换脚本双向同步并逐条恢复。

## Acceptance criteria

- [x] 设置页默认导航，支持搜索、增删改、排序、置顶和批量编辑。壁纸支持链接、本地图片、轮播和预览，移除旧设置入口，保留已有数据。
- [x] 可编辑及导入导出双入口 JS 适配器。凭据按设备独立配置，通用示例和文档公开，OV 脚本单独交付。
- [x] 两个独立浏览器验证自动双向合并、同时/离线修改、删除传播、同名独立备忘、访问仅本地、打开立即刷新及在线一分钟内刷新。
- [x] 数据变动才形成历史，保留三十天，可按条恢复。更换服务脚本后复验同一行为。验证个人脚本访问 OV 的权威接口、快照及检索材料。

## Out of scope

发布、迁移生产数据、上传个人浏览器数据或在开源库内附带 OV 配置。管理页移除旧的固定飞书入口和导入导出/重置面板；保留既有数据。

## Decisions

设置页面拆为 settings/navigation、wallpapers、sync。共享写入沿用 NavStorage 及 MemoStorage。background 负责自动调度；端点、密钥和代码仅本地保存。同步关闭时仍支持完整本地工作流。

sync/model 通过规范化快照比较当前本机与上次应用基线，只把实际变化叠加到最新远端版本。导航按规范化 URL 认同，备忘按独立 ID 认同。未改变的离线数据不构成写入。删除标记阻止过时修改复活。显式恢复只改所选记录。服务以原子条件写入决定修改顺序，版本冲突重读重算。history 只保留近三十天被替换/删除的记录版本，可逆向重建。快照不包含访问数据和背景设置。

sync/engine 读取严格存储、执行对比/合并/提交/应用，记录应用日志以便跨 Chrome Storage 与 IndexedDB 故障恢复。同步时仅短暂锁定本地读写；网络期间的新编辑必须保留。沙箱页面与后台权能隔离，脚本通过约定的 request、read、write 接口访问配置的服务。网络、格式错误或远端冲突不覆盖本机。

以模型测试覆盖不相干并发编辑、删除/重试/过期与恢复。以最终 MV3 构建在两个独立 Chrome 配置、两个适配脚本及独立测试数据验收。运行 vitest、tsc 和 plasmo build。本项目没有配置单独的架构或 lint 检查。审查基点 fc8d116c1f751f8f075242da20b9523df91726a5，保留上一项未提交改动。

## Implementation notes

已接入三个设置页签、脚本沙箱、同步模型与后台调度。通用服务端、参考脚本与使用说明随项目交付。个人脚本单独保存在仓库外。公开契约见 [ADR-0001](../adr/ADR-0001-pluggable-sync-adapters.md) 和[适配器文档](../sync-adapters.md)。

## Verification

在同一台主机使用互相隔离的真实 Chrome 158 配置和合成测试数据。测试分别连接真实 HTTP 示例服务和 OpenViking 0.5.5 独立租户。OV 使用测试模型端点，验证的是条件写入、读取和原文检索，未评价语义排序质量。

| 验收项 | 最终构建的观察 |
| --- | --- |
| 设置界面和兼容性 | 三页签在 1280px 和 390px 宽度可用。导航可编辑、置顶、排序、筛选、批量分类/标签/删除；本地上传与可访问的网络图片均可预览。原有收藏、点击数、轮播间隔和日期备忘可读取。真实工具栏弹窗收藏的当前页出现在设置列表。 |
| 自定义脚本 | 两种脚本的导出源码与输入逐字一致，本机密钥未随文件导出。使用同一对已配置的浏览器从 HTTP 切换到 OV，原有收藏仍可使用，新后端上的反向编辑成功。 |
| 两端自动同步 | A 编辑后，B 已打开的新标签页在 HTTP 下 29.8 秒、OV 下 26.1 秒显示变化；B 向 A 的自动同步也在 60 秒内成功。真实浏览器关闭后，以原配置重新启动并打开新标签页，自动接收删除。各端访问记录与壁纸仅留在本机。 |
| 冲突、删除和恢复 | 并发编辑不同条目均保留。同一条目的不同编辑按服务端提交顺序合并。同日同文的备忘各有独立身份。各后端均验证了仅恢复所选网站、仅恢复所选日期备忘，以及结果传播。OV 的 current 目录能查到站点和当日备忘原文，已删除网站标题不再命中。 |
| 故障与保留期 | 空同步不新增历史。远端文件丢失会保住本机数据，恢复文件后可继续。自动测试覆盖 30 天边界、删除与在途编辑、无回执重试、首次加入、同毫秒提交及服务暂时繁忙。 |

`pnpm test` 通过 42 项，`pnpm exec tsc --noEmit`、`pnpm build`、`git diff --check` 通过。最终扩展包与开源源码已扫描验收凭据，未发现混入。项目未配置单独的 lint 或架构命令。

审查范围为 `git diff fc8d116c1f751f8f075242da20b9523df91726a5 -- README.md package.json src` 及本次新增设置页、同步模块、沙箱、示例和文档；个人适配器单独核对。已针对已确认的数据丢失和并发缺口添加回归测试。无尚待处理的 P0/P1。

[浏览器断言及最终构建摘要](evidence/ISSUE-0002/acceptance.json) · [导航](evidence/ISSUE-0002/navigation.jpg) · [壁纸](evidence/ISSUE-0002/wallpapers.jpg) · [同步](evidence/ISSUE-0002/sync.jpg) · [窄屏](evidence/ISSUE-0002/mobile.jpg)

## Activity log

### 2026-12-03 — Created

Issue created from the supplied project input.

### 2026-12-03 — Status changed from proposed to ready.

### 2026-12-03 — Status changed from ready to in-progress.

### 2026-12-03 — Status changed from in-progress to done.

## Completion summary

设置页整合导航管理、壁纸和可替换的同步脚本。收藏与备忘支持多设备双向更新、冲突合并以及近 30 天的单条恢复。HTTP 与独立 OpenViking 实例均已通过真实浏览器验收。
