# opencode-token-usage

OpenCode 令牌用量面板：终端侧边栏 + 桌面标题栏胶囊、窗口底栏和审查栏面板。

周期可选 **年 / 月 / 周 / 天**，显示当前周期内的总量、输入、输出、缓存、花费，以及按 token 排序的 Top 模型（含供应商标签与花费）。TUI 直接读本地 OpenCode 数据库；Desktop 走 `experimental.session.stats` 接口，不需要数据库权限。

## 环境要求

- OpenCode 2.6.x（在 2.6.3 上验证）；Desktop 的 GUI 部分依赖 Psychoscript `plugin.toml` 清单
- Git（Git 直装需要）
- 运行时依赖由 OpenCode 安装插件时自动拉取，无需单独构建

## 安装

通过 Git 安装并 pin 到 tag：

```bash
opencode plugin add 'github:JelawatIHPC/opencode-token-usage#0.2.1'
```

或直接写入 `opencode.jsonc`（GUI 部分从全局配置加载）：

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "opencode-token-usage@git+https://github.com/JelawatIHPC/opencode-token-usage.git#0.2.0"
  ]
}
```

本地开发时也可以让 `plugins` 指向仓库目录（必须是**目录**，不能指向单个文件；Windows 下写绝对路径，`~` 不会被展开）：

```jsonc
{
  "plugins": ["C:\\path\\to\\opencode-token-usage"]
}
```

验证：

```bash
opencode plugin list
```

注：`plugin list` 只枚举本地 `plugins/` 目录，不会列出由 `plugins` 配置项安装的 Git 插件；请以配置文件和实际面板行为为准。

卸载：

```bash
opencode plugin remove opencode-token-usage
```

也可以直接删除 `opencode.jsonc` 中对应的条目。

## 使用

### TUI

侧边栏显示当前周期：

- 标题行：`Monthly tokens 2026-11` 之类的周期名
- 指标：`total / input / output / cached / spent / cache rate / user typed char`
- `Top models`：模型名 + 供应商标签 + token 数 + 花费

点击周期标题循环切换 `monthly → weekly → daily → collapsed → yearly`，`collapsed` 只保留标题行。周期选择保存在 TUI 的插件存储里，跨重启有效。

### Desktop

- **标题栏胶囊**：`Tokens 12.3M · $1.50`，跟随当前周期；点击打开用量面板。
- **窗口底栏**：右侧对齐，依次是 `周期 | 总量·花费 | Top1 模型 · tokens·花费`，模型名与数字按模型色染色（数字暗一档）。
- **审查栏面板**：与 TUI 相同的指标网格和 Top 模型列表，供应商标签显示为独立药丸；顶部 `Period` 下拉切换年/月/周/天，标题栏与底栏同步跟随。

桌面侧的周期保存在 GUI 插件存储（`period`），同一窗口内的标题栏、底栏与面板共享，跨窗口同步；与 TUI 的周期相对独立。数据每 60 秒刷新一次，并在 `session.usage.updated`、`session.idle` 事件上立即刷新。

### 启动扫描

TUI 的用量来自本地数据库。`session_message` 里的 `data` 字段内嵌整条消息（正文 + 工具调用），一次全量读取要解析数百 MB JSON。

早期的做法是每次启动都全量扫一遍，因为聚合结果和水位线都只在内存里。实测在 91k 条 assistant 行、735 MB JSON 的库上，冷缓存要 **23.7 秒**，期间磁盘占用顶满、界面卡死。

现在：

- **聚合结果与水位线落地保存**（按天汇总约 12 KB，加上重叠窗口内的去重指纹约 5 KB），启动时直接装回，首帧立刻有数；
- 之后只扫水位线往前 5 分钟的重叠窗口，实测 **约 300 ms**；
- 扫描**按 rowid 分页**（每页 1000 行），每页之间主动让出事件循环 —— 实测单页中位 15 ms、最长连续阻塞 **46 ms**，不再是 23 秒的一口气；
- 调度器**单飞 + 退避**：同一时刻只有一个扫描，期间到来的请求只置脏标记、跑完补一次；连续失败按 1s、2s、4s… 退避，上限 60 秒。

「会话被删了，花过的钱依然算数」直接由只增不减的聚合保证，不再需要单独登记失踪指纹的账本。

首次安装（没有快照）仍需要一次全量，但同样是分页让出的，界面不会卡死。

### 缓存

桌面侧不再缓存周期数据：切换周期后立即请求，旧周期的数字先清空，避免新标题下显示旧数值。只有周期选择（`period`）与模型显示名（`names`）落在 GUI 插件存储里，跨重启有效。

## 统计口径

与 TUI 一致：

| 指标 | 计算 |
|---|---|
| `output` | `tokens.output + tokens.reasoning` |
| `cached` | `tokens.cache.read + tokens.cache.write` |
| `spent` | 会话累计花费 |
| `cache rate` | `cached / (input + cached)`，即缓存命中占全部 prompt token 的比例 |
| `user typed char` | 用户消息正文的字符总数（**独立口径**，不进 `total`） |

`user typed char` 统计的是「用户自己打了多少字」，与 token 完全不同源：数据库里的 `user` 消息没有 `tokens` 字段，只有 `text`，所以只能按字符量衡量。`length()` 在 SQLite 里按 Unicode 码点计数，一个汉字算 1 个字符。它**不参与** `total`——字符不是 token，混算会毁掉总量指标。

只统计根会话：`session_v2.parent_id` 非空的是子代理会话，里面的 `user` 消息是主代理派活时写的任务描述，不是用户输入。升级到这一口径时，旧的字符账会做一次对账，把子代理行扣掉（token 聚合不受影响）。

去重口径与 token 侧一致：fork 会把 fork 点之前的消息连 `time.created` 一起复制到新会话，按 `time.created + 正文长度` 折叠，避免用户只打一次的字被算两次。V1 迁移遗留的极少数 `part` 行不计入。

**账本落地保存**，与 token 侧的 `retired` 同一语义：会话被删了，里面打过的字依然算数。账本存消息指纹（`tc|chars`）而不是「按天累加值」——累加值一旦裁剪掉旧条目，下一次全量扫描会把还活着的老行再算一遍，总量静默虚高；指纹天然幂等，重扫、重启、跨实例都不会算重。

TUI 读本地库并把账本存进 TUI 的插件存储；Desktop 窗口进程没有 `bun:sqlite`，改由服务端入口执行同一套扫描、经 RPC（`opencode-token-usage.usage.userChars`）回答，账本存进服务端存储（`plugin:<id>:typedChars`）。两端各有一份，扫的是同一个库，结果收敛到同一个值。这条 RPC 是附加指标：取不到时该项显示 0，不会让整个面板变成「不可用」。

模型按 `model.id` 合并，切换供应商不会裂成两行；同一模型由多个供应商提供时，标签显示 token 最多的供应商并附 `+N`。桌面面板取全局统计，不按当前会话过滤。

模型**显示名**来自模型目录（`GET /api/model`），不是从 id 反推。数据库里只记录 `{ id, providerID }`，从 `gpt-6.2-astra` 推导只能得到 `Gpt 6.2 Astra`，配置里写的 `GPT-6.2 Astra` 大小写和连字符都会丢。目录里查不到的历史模型才退回 id 推导。

名字缓存**只增不减**并落地保存：TUI 存插件 storage，Desktop 存 GUI 插件存储（`names`），两端用同一套编解码（最多 2000 条，超出丢最老的）。所以**删掉配置里的模型定义、或模型下架，面板仍显示上次确认过的名字**；只有从头就没见过名字的 id 才退回推导。

## 开发

仓库根目录就是插件包根目录：

```
src/index.ts        Server part（插件身份 + 用户字符 RPC）
src/rpc.ts          RPC 契约：GUI 需要的用户字符统计
src/tui.tsx         TUI part
src/core.ts         TUI/GUI 共用的纯逻辑
gui/plugin.toml     Desktop GUI 清单（contract、capabilities、Store）
gui/init.js         Desktop GUI 实现（标题栏、面板、底栏、dialog）
gui/core.js         由 src/core.ts 生成的 CommonJS（已提交）
tests/              纯逻辑测试与 GUI 冒烟检查
```

```bash
bun install
bun run typecheck   # TUI 与 GUI 两套 tsconfig
bun run build:core  # src/core.ts -> gui/core.js
bun test            # 纯逻辑测试
bun run test:gui    # 不启动 OpenCode，检查 GUI 注册项与渲染
```

`gui/core.js` 必须先构建再提交：Git 安装的包不能现场构建，Desktop 直接读这份 CommonJS。GUI 的其他文件由宿主直接加载，改完 `gui/init.js` 后重载插件即可生效。

插件在宿主里的 GUI 目标由 `package.json` 的 `./gui-experimental` 导出指向 `gui/plugin.toml`，宿主据此发现标题栏、面板、底栏与 dialog。

## 兼容性

| OpenCode | Plugin |
|---|---|
| 2.6.x | 0.2.x |
| 2.2.x | 0.1.x |

## License

Public domain, see [LICENSE](LICENSE) (Unlicense).
