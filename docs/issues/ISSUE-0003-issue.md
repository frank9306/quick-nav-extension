---
id: ISSUE-0003
title: "默认壁纸图库与同步配置变量"
status: done
priority: medium
created: 2026-12-03
updated: 2026-12-03
closed: 2026-12-03
related_adrs: []
depends_on: []
---

# ISSUE-0003: 默认壁纸图库与同步配置变量

## Problem

现有内置壁纸仅两张。同步页服务地址和密钥是固定字段，无法用变量迁移连接。

## Desired outcome

离线可用的六张风景壁纸；变量驱动的适配器配置可在设备之间导入和导出。

## Acceptance criteria

- [x] 六张随包壁纸可离线打开、逐张预览和切换；已有自选壁纸的顺序、优先级和轮播间隔仍有效。
- [x] 同步页可增删改命名变量，脚本通过 ctx.vars 读取；旧连接和脚本兼容，上次同步的历史仍可读取。
- [x] 完整配置和仅变量 JSON 可往返，默认遮去敏感值，可显式导出含值文件；无效导入不改变配置，导入后手动启用并保存。
- [x] 完成单元测试、类型检查、生产构建、真实浏览器界面及实际沙箱读写验证。

- [x] 新标记覆盖扩展工具栏、新标签页、收藏弹窗和设置页，核验 16px 和 128px 输出。

## Out of scope

个人数据迁移、服务端部署及远端数据模型改动。

## Decisions

沿用 ADR-0001 的脚本沙箱与同源访问。sync/settings-model.ts 负责命名变量、旧设置读取、脚本上下文、配置文件解析与导出。设置页编辑草稿；后台统一验证和保存；密钥只进入本机上下文。ENDPOINT 和 API_KEY 保留旧脚本的 endpoint 和 secret 别名。仅含系统变量时沿用旧端点基线，自定义普通变量参与分组，密钥轮换沿用原基线。导入的普通配置不能改写保存中的连接或立即执行脚本。

主人补充要求重设计标志。assets/quicknav-mark.svg 作为统一图形母版，assets/icon.png 提供 Plasmo 工具栏多尺寸生成输入，页面复用 SymbolMark。

launcher/wallpapers.ts 维护唯一有序图库和自选优先规则，设置页与新标签页共用；现有在线每日壁纸接在本地图后。增加四张可再分发的风景 WebP。模型测试覆盖旧设置与配置交换；浏览器加载最终扩展，检查离线图片、变量编辑、导入草稿、实际适配器及配置持久化。项目未配置独立架构或 lint 检查。

## Implementation notes

新增四张本地 WebP，统一新标签页和设置预览的图库。连接变量经过同一模型校验后交给脚本沙箱；文件交换默认隐藏敏感值，显式导出时可携带明文。所有页面和扩展图标使用同一新标记。

## Verification

实际运行项目本地 Vitest（46 项全部通过）、TypeScript --noEmit、Plasmo 生产构建及 git diff --check。模型测试先观察到缺失行为的失败，再验证旧连接映射、导入导出、错误处理、分组和六张壁纸。

Chrome 158 隔离配置测试覆盖六张随包图片离线逐张解码、循环切换和自选优先，三个页面使用同一标记。以合成旧 IndexedDB 配置验证无损读取；编辑新增变量，调用实际沙箱和真实鉴权 HTTP 服务进行读写。实际下载检查默认脱敏与明确包含密钥两种结果，实际文件导入检查草稿隔离、变量文件保留脚本、无效文件保护、刷新后持久化和窄屏宽度。构建的 16/48/128px 图标均已与新母版对照。[浏览器断言和图标指纹](evidence/ISSUE-0003/acceptance.json) · [壁纸设置](evidence/ISSUE-0003/wallpapers.jpg) · [同步变量](evidence/ISSUE-0003/variables.jpg) · [小图标](evidence/ISSUE-0003/icons.jpg)

Ego 最初将扩展显示为已停用。经用户明确同意启用后，确认本机已有 OV 地址、密钥和启用状态仍在，手动同步返回「同步完成。」，状态「已同步」。用户可见的壁纸设置页有六张预览，未导出个人凭据。项目没有独立 lint 或架构检查命令。

## Activity log

### 2026-12-03 — Created

Issue created from the supplied project input.

### 2026-12-03 — Status changed from proposed to ready.

### 2026-12-03 — Status changed from ready to in-progress.

### 2026-12-03 — Status changed from in-progress to done.

## Completion summary

默认壁纸扩充到六张，QuickNav 图标与页面品牌标志已更新。同步支持命名变量和 JSON 导入导出，旧脚本和原有连接继续可用。
