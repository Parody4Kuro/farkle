# 玛拉的窗边桌 · 实机验收

2026-12-30，游戏源码 `2a587a8`，对照版本 `1666092`。本次仅为冒险第一桌制作专属场景和人物。保留现有计分、随机结果、AI、存档路径和其他三桌的人物资源。样板的美术风格仍需玩家评审。

## 画面评审

在本地打开[五组实机对照](../artifacts/window/review.html)，选择镜头后拖动分隔线。下表也可直接查看。不同录制的落点和动作取帧可能稍有差异。

| 镜头 | 旧版 | 样板 | 检查重点 |
|---|---|---|---|
| 对视 | [原图](../artifacts/window/before/mara-1080.png) | [抬头看玛拉](../artifacts/realism/mara-1080.png) | 窗在左，壁炉在右。深色发丝有冷色轮廓，暖光照亮侧脸和衣料。 |
| 握杯 | [原图](../artifacts/window/before/cup-contact.png) | [握杯动作](../artifacts/realism/cup-contact.png) | 手指、杯口和袖口在投掷中的相对位置。 |
| 俯视 | [原图](../artifacts/window/before/table-1920.png) | [选骰](../artifacts/realism/table-1920.png) | 手背、杯沿和桌面延续两个方向的光线，目标分有独立深色衬底。 |
| 收骰 | [原图](../artifacts/window/before/collect-contact.png) | [入盘](../artifacts/realism/collect-contact.png) | 选中骰从投掷区到托盘的动作。 |
| 记账 | [原图](../artifacts/window/before/bank-credit.png) | [落袋](../artifacts/realism/bank-credit.png) | 账页、封蜡、入账数字和比分更新。 |

[原版录像](../artifacts/window/before/first-table.webm) · [正常演出](../artifacts/realism/first-table.webm) · [快速演出](../artifacts/window/fast.webm) · [爆骰](../artifacts/realism/bust-sequence.webm) · [热骰](../artifacts/realism/hot-sequence.webm) · [胜负](../artifacts/realism/victory-sequence.webm)

**视觉边界**　[酒馆远景](../artifacts/art-source/window.png)为 ImageGen 生成的静态场景贴图，窗外雨滴与远处炉火不会独立运动。木柱、人物、骰桌、杯子、烛光与骰子由 Three.js 实时渲染。镜头沿用入座和关键事件的自动切换，手动看向对手时玛拉短暂转头并眨眼。视线由骨骼姿态表现，未实现逐颗骰子的眼球追踪。现有动作进入静止状态后按需渲染。

**人物核对**　[正面、侧脸和闭眼对照](../artifacts/window/model-review.png)是独立光照下的模型检查图。可用 `node scripts/check-portrait.mjs` 重现。眉毛改用曲线，深绿披肩搭配铜币吊坠。近看仍可辨出发片边缘，侧面发带与发丝有细小空隙。极端角度和每一帧的布料穿插没有逐帧验收。检查了 53 个骨骼关节、9 条动作、眨眼形变、GLB 的 8 张内嵌贴图及可编辑源文件的贴图打包状态。见[模型制作和素材来源](../artifacts/art-source/README.md)。

**音频核对**　窗边增加程序化雨声。物理碰撞携带落点与碰撞对象，木桌声、骨骰互撞和入盘采用不同声音。测试覆盖左右声像、限频、静音、用户手势、暂停与异常降级。Playwright 录制的 WebM 只有画面，听感需在游戏中评审。

## 功能与性能

单元测试共 198 项，静态检查与生产构建通过。Vite 仍提示 Three.js 场景和 Rapier Worker 分包超过 500 kB。首次 Chrome 回归中，暂停投掷测试曾在点击生效前进入选骰状态。恢复中的 3D 渲染器现在可以在就绪后继续使用完整演出时限。另一次并行测试记录到点击送达延迟约 3 秒，独立复测通过。

[高画质对视](../artifacts/window/high-portrait.png) · [低画质对视](../artifacts/window/low-portrait.png) · [高画质七骰](../artifacts/window/high-dice.png) · [低画质七骰](../artifacts/window/low-dice.png) · [Mac 实机](../artifacts/realism/mac-1080.png)

在 Apple M4、16 GB、自动画质、1920×1080 内容视口、DPR 1 下测量。Mac 应用通过 CDP 设置内容尺寸，实际 3D 画布为 1920×794。冷启动样本使用独立进程和临时用户目录，未清空操作系统缓存。热加载测试在第三个进程中重载同一存档并等待 1.2 秒后掷骰。连续测试保持同一局，统计玩家和 AI 接下来的 10 次投掷。部分录制与自动化测试时间重叠，数据不能隔离后台负载影响。

| 平台及样本 | 投掷耗时中位数 | 帧间隔中位数 | 各次 P95 最大值 | 最长单帧 | 超过 100 ms |
|---|---:|---:|---:|---:|---:|
| [Chrome 原版冷启动 × 3](../artifacts/window/before/chrome.json) | 3034 ms | 16.7 ms | 16.8 ms | 166.7 ms | 3 |
| [Chrome 样板冷启动 × 3](../artifacts/window/chrome.json) | 3360 ms | 16.7 ms | 16.8 ms | 266.7 ms | 6 |
| Chrome 样板热加载 × 10 | 3324 ms | 16.7 ms | 16.8 ms | 16.8 ms | 0 |
| [Chrome 样板连续 × 10](../artifacts/window/chrome-continuous.json) | 未单独计时 | 16.7 ms | 16.8 ms | 16.8 ms | 0 |
| [Mac 原版冷启动 × 3](../artifacts/window/before/mac.json) | 3507 ms | 16.7 ms | 16.8 ms | 1566.7 ms | 3 |
| [Mac 样板冷启动 × 3](../artifacts/window/mac.json) | 3188 ms | 16.7 ms | 17.7 ms | 217.0 ms | 3 |
| Mac 样板热加载 × 10 | 3350 ms | 16.7 ms | 17.7 ms | 17.8 ms | 0 |
| [Mac 样板连续 × 10](../artifacts/window/mac-continuous.json) | 未单独计时 | 16.7 ms | 17.7 ms | 17.7 ms | 0 |

每行的帧间隔取各次中位数的中位数。热加载与冷启动从点击到 6 颗骰子可选计时，连续投掷只测演出中的 requestAnimationFrame 间隔。运行 `npm run preview -- --host 127.0.0.1 --port 4173` 后，在另一个终端执行 `WINDOW_URL=http://127.0.0.1:4173 node --import tsx scripts/window-probe.ts <新输出目录>`。只比较首投时，另设 `COLD_ONLY=1`。Mac 使用已打包的应用和临时数据目录。

**性能判断**　两个平台的稳定投掷均达到 P95 低于 20 ms 的目标。首次加载仍有卡顿。Chrome 首投耗时中位数增加 326 ms。旧版 Mac 的一次极端长帧拉大了最大值，不能据此推断新版全面提速。近景增加了材质和骨骼网格，示例帧的绘制调用从 192 增至 290，三角形计数从 334856 增至 445384。后续应优先检查合并静态配饰和预编译材质的收益。[Mac 进程样本](../artifacts/realism/mac-metrics.json)工作集合计约 940 MiB，可能重复统计共享页。[Chrome 录制样本](../artifacts/realism/browser-metrics.json)的 JS 堆约 69 MiB。Mac ZIP 比先前增加约 2.45 MiB。

**独立复测**　在两套回归均结束后，又分别启动 3 个新进程。[Chrome](../artifacts/window/isolated/chrome.json) 首投耗时中位数 3071 ms，最长帧 183.4 ms。[Mac](../artifacts/window/isolated/mac.json) 分别为 3179 ms 与 200.1 ms。每次各出现一个超过 100 ms 的长帧，仍未消除。两次测量的差异说明后台负载会影响结果，三次采样不足以断言某一项改动影响的大小。

## 交付核对

- `npm test`、`npm run lint`、`npm run build` 依次通过。最终 Chrome 构建逐文件比对一致，31 个用例全部通过，包括 1280×720、1920×1080、2560×1080，至少 42 px 的选骰热区、键盘、降级、暂停、好友与冒险四桌。Edge、Firefox、Safari 未在本轮执行。
- `npm run test:desktop` 重新构建应用，9 个用例全部通过。覆盖 WebGL、物理 Worker、离线四桌、旧进度恢复、激活、失焦、最小化、应用替换和好友直连。
- [Mac 清单](../artifacts/macos/manifest.json)与[校验文件](../artifacts/macos/SHA256SUMS.txt)对应本次分支包。脚本使用 ditto 归档并解压，验证 ad-hoc 签名、app.asar、23 个网页文件和桌面源码。此包没有 Apple 公证，也未发布新版本标签。
