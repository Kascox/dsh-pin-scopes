# 两级置顶（Pin scopes）

[GitHub 仓库](https://github.com/Kascox/dsh-pin-scopes) · MIT License

给 DSH 的会话菜单加上两种**互斥**的置顶范围，参照 Qoder 的交互：

- **全局置顶**：会话固定显示在侧栏「工作区」上方的「全局置顶」区域，跨工作区可见；同时从原工作区分组中隐藏，避免重复。
- **工作区内置顶**：沿用 DSH 原生的 `pinnedSessionIds`，会话只在所属工作区分组顶部显示。

一个会话同一时刻只属于一种置顶范围。切换范围就是替换：晋升为全局置顶会先取消它的工作区置顶；改为工作区内置顶会先移除全局记录。

## 菜单

在侧栏会话行打开右键菜单或「…」菜单：

| 当前状态 | 菜单项 |
| --- | --- |
| 未置顶 | 全局置顶 · 工作区内置顶 |
| 已工作区内置顶 | 全局置顶 · 取消工作区内置顶 |
| 已全局置顶 | 工作区内置顶 · 取消全局置顶 |

插件显示这两个显式入口时，会隐藏原生单入口的「置顶会话 / 取消置顶」菜单项，避免同一菜单里出现三四个含义重叠的入口。原生行内图钉按钮不变，仍然等价于工作区内置顶。

## 全局置顶区

- 位于侧栏「工作区」标题上方，显示置顶图标、标题和数量；按最近置顶排序。
- 每行显示会话标题和所属工作区，点击打开会话；悬停、键盘聚焦或菜单打开时显示操作栏，包含与原生行一致的「…」菜单，以及当前会话可用的归档、工作区内置顶和取消全局置顶按钮。右键会话行打开同一套完整会话菜单，重命名、标为未读、分叉、归档、删除以及其他插件贡献的菜单项均可用。
- 原工作区里的对应会话行被隐藏；工作区折叠时全局置顶行仍可见。
- 侧栏收成窄栏（容器宽度 ≤ 150px）时整个区域隐藏。
- 已归档、已删除、子代理、侧边会话和空白会话不会出现在全局置顶区；归档或删除时对应的全局记录也会被清理。

## 持久化

- 工作区内置顶继续使用 DSH 工作区注册表的原生 `pinnedSessionIds`。
- 全局置顶由本插件 Host 持久化到 `$DSH_HOME/session-pin-scopes/state.json`（未设置 `DSH_HOME` 时为 `~/.dsh/session-pin-scopes/state.json`），格式为 `{ "version": 1, "globalPinnedSessionIds": [...] }`，最近置顶在前。
- Browser 半区通过同源路由 `GET/POST /api/session-pin-scopes/state` 读写，复用 DSH WebServer 的认证；刷新页面或重启 DSH 后仍在。
- 互斥同步：原生置顶集合里出现某个全局置顶会话时（例如点了行内图钉），以原生工作区置顶为准并移除它的全局记录；全局置顶写成功但原生取消失败时会尝试回滚。

## 兼容性与限制

- 面向 DSH `0.3.0-rc.2` 与 `0.3.0-rc.4`。典型路径：工作区内置顶 → 全局置顶 → 全局行取消 → 工作区内置顶恢复；刷新后全局置顶仍保留；原生行内图钉恢复工作区内置顶。
- 全局置顶行在 DSH `0.3.0-rc.4` 通过原生 `contextMenu.button` Factory、`useContextMenu` 和 `contextMenus.resolve` 复用完整菜单；归档快捷按钮调用原生 `session.archive/archive` 动作，运行中的会话保留原生「停止并归档」确认流程。DSH `0.3.0-rc.2` 没有独立菜单动作解析，因此 rc.2 只显示菜单与置顶快捷按钮，归档请在「…」或右键菜单中操作。若未来 DSH 更改这些扩展点，可能影响菜单或归档快捷按钮，但全局置顶本身与「取消全局置顶」仍可用。
- 全局置顶行由插件在侧栏上方单独绘制，DSH 不向 `shell.overlay` 暴露工作区浏览器的私有行内子插槽，因此其他插件的行内快捷图标（例如通知静音）不会复制到全局行。若该插件同时提供对应菜单项（例如通知静音），可从「…」或右键菜单使用；仅提供行内图标、不提供菜单项的插件能力不会出现在全局行。
- 为了让当前版本出现 Qoder 式两个选项，插件依赖以下客户端 DOM 约定：`[data-slot="sidebar.workspaces"]`、`[data-row-key="session:<id>"]`、`[data-context-menu] button[role="menuitem"]`，以及原生置顶菜单项在各语言下的文案列表。未来 DSH 改版导致隐藏失效时，原生「置顶会话 / 取消置顶」可能重新出现在菜单里，但数据仍共享同一套原生 API，互斥同步仍生效。
- 全局置顶是**当前 DSH 安装（Host）**的账本，不是账号级同步；其他机器、其他 DSH 配置不会共享。
- 无模型侧注入：不新增系统提示词、工具或模型请求。

## 文件

- `index.js` / `host.js`：Host 入口、账本持久化与同源 HTTP 路由。
- `client.js`：菜单贡献、图标、全局置顶分组、DOM 隐藏与互斥同步。
- `locale/zh.json`、`locale/en.json`、`icon.svg`：插件页展示元数据。
- `test/*.test.mjs`：Host 与 Client 单元测试（`node --test test/*.test.mjs`）。

## 安装与卸载

- DSH Desktop：打开「插件」页，添加插件，输入 `github:Kascox/dsh-pin-scopes`（或下载 Release 的 `dsh-pin-scopes-0.1.1.tgz` 本地安装），安装并启用后刷新页面。
- DSH CLI / Web profile：`dsh plugin --profile <你的 profile> add github:Kascox/dsh-pin-scopes`。
- 没有构建步骤：仓库已经包含 `host.js`、`client.js` 等运行文件，GitHub 安装无需执行构建脚本。
- 包名 `dsh-pin-scopes`，面向 DSH `0.3.0-rc.2` 与 `0.3.0-rc.4`。
- 卸载：在「插件」页停用并移除该插件后，可删除本目录；如需清除账本，再删除 `~/.dsh/session-pin-scopes/state.json`。原生工作区置顶不受影响。

## 变更

见 [CHANGELOG.md](CHANGELOG.md)。
