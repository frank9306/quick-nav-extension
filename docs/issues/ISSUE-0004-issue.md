---
id: ISSUE-0004
title: "同步脚本按需使用变量"
status: done
priority: medium
created: 2026-12-03
updated: 2026-12-03
closed: 2026-12-03
related_adrs: ["ADR-0001"]
depends_on: []
---

# ISSUE-0004: 同步脚本按需使用变量

## Problem

同步设置将 ENDPOINT 和 API_KEY 显示为各适配器必需的固定字段。

## Desired outcome

任意同步脚本可配置零个或多个自定义变量并导入导出，原有 OV 连接继续可用。

## Acceptance criteria

- [x] 新配置以零变量启用、保存和运行脚本，旧字段在编辑器中可改名或移除。
- [x] 完整和仅变量 JSON 均支持空列表与任意顺序，敏感值按选择导出。
- [x] 自定义名称及零变量网络脚本可同源读写，旧 OV 配置和历史继续工作。

## Out of scope

远端数据格式、同步合并和备忘管理。

## Decisions

设置模型只校验变量结构；新配置使用空列表，旧版非空字段按原名称映射。设置页对所有变量提供相同的改名、敏感标记与移除操作。网络主机按脚本声明或已配置的公开 URL 选择唯一请求来源，保留同源请求限制。无旧地址的设备基线按脚本和非敏感变量隔离。

## Implementation notes

设置页以折叠的变量列表取代固定控件。旧接口仍读取原变量名。新增网络适配器可以用普通 URL 变量或在脚本声明同源地址。普通字段按名称排序，通用脚本的基线标识忽略源码的跨平台换行差异。

旧测试总是在已经包含固定字段的配置上添加变量，漏过了空列表、仅有自定义变量以及不同无地址脚本使用同一历史的问题。已用回归用例在旧实现重现，并覆盖敏感值轮换、固定来源与任意 URL 数据并存。

## Verification

50 项测试、类型检查、生产构建、Chromium 两类脚本真实读写及 Ego 现有 OV 同步均通过。

## Activity log

### 2026-12-03 — Created

Issue created from the supplied project input.

### 2026-12-03 — Status changed from proposed to ready.

### 2026-12-03 — Status changed from ready to in-progress.

### 2026-12-03 — Status changed from in-progress to done.

## Completion summary

同步脚本可使用零个或多个自定义变量，旧连接保留其配置和历史。
