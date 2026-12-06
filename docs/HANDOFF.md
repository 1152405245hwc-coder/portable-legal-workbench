# 交接说明（v1.0 FDE 改版，2026-12-05）

给接手的开发者 / 模型：先读这份，再读 `README.md`。

## 1. 产品定位（不要偏离）

**我们做底座，不做具体工作流。** 目标用户是企业法务：他们投入自己的制度，校对规则，得到自己的审查工作流，并能导出、在团队内流转。
内置的五个包（金融 / 对外材料 / AI 产品 / 医药 / 智能汽车）只是**示例模板**，用于演示和作为起点，不是产品本身。

判断一个改动是否对路：它是否让「企业法务自己搭、自己改、自己带走」更容易？

## 2. 用户流程与对应代码

| 流程 | 入口 | 代码 |
| --- | --- | --- |
| 首页 | 首次打开；之后自动回到上次位置 | `src/ui/views/LandingPage.tsx`，`store.ts` 的 `lastLocation` |
| 搭建工作流（一页三步：投入制度 → 校对规则 → 试审材料 → 保存） | 侧栏「搭建工作流」 | `src/ui/views/BuilderView.tsx` |
| 审查（问题清单 + 原文高亮，双向定位） | 侧栏「审查」或点某条工作流 | `src/ui/views/ReviewView.tsx` |
| 工作流库（我的工作流增删改导入导出、示例模板、知乎连接、实施说明） | 侧栏「工作流库」 | `src/ui/views/LibraryView.tsx` |
| 抽屉：换材料 / 问题详情 / 知乎连接 | — | `src/ui/sheets.tsx` |
| 外壳、全局状态、路由 | — | `src/ui/App.tsx` |

## 3. 数据模型

- `SavedWorkflow`（`src/lib/workflowFile.ts`）：`{ id, name, draft, trialMaterial, createdAt, updatedAt, basedOn }`
  - `draft: CompiledPlaybookDraft`（`docCompiler.ts`）：规则卡 + 源制度原文 `sourceDocs`
  - `workflowToPack(wf)` → 引擎可运行的 `LoadedPack`（id 即工作流 id）
  - `renderWorkflowFile` / `parseWorkflowFile`：`.plw.yaml` 导出导入，格式标记 `format: plw-workflow/v1`
- 本地存储键（`src/ui/store.ts`）：`plw.workflows.v1`、`plw.lastLocation.v1`、`plw.zhihu.v1`。旧版 `plw.workspace.v9` / `plw.customPack.v9` 已不再读取。
- 规则类型 `detect`：`problem`（禁用表达）/ `require`（必备表述）/ `citation`（人工复核）。
  - 企业自建的 `citation` 规则带 `origin`：有触发词时命中才提醒，无触发词时每份材料都提醒（`review.ts`）。
  - 内置包的 `citation` 规则仍表示「材料自填条号，需人工核对」。
- `ChecklistItem.origin` / `WorkCard.origin`：规则出自哪份制度哪句原文。`WorkCard.hits`：材料中全部命中词（用于高亮）。

## 4. 本次（v1.0）相对 0.9.1 的改动

- 信息架构：导航收敛为「搭建工作流 / 审查 / 工作流库」；侧栏分「我的工作流」「示例模板」；去掉重复的规则包按钮和「接入公司 / 投入文档配新台 / 热加载」等多重叫法。
- 搭建：两套平行模式（文档编译 + 三支柱四步）合并为一条线；规则卡可编辑（改名 / 类型 / 阻断与注意 / 检查词 / 增删）；可从示例模板起步；改了制度会提示重新拆解；保存前校验空检查词。
- 去掉自证循环：示例制度各配一份独立撰写的待审稿（`DEMO_POLICY_*.trialMaterial`）；保存时必须有试审材料。合成样本只作为库层兜底，界面会标「冒烟样本」。
- 解释溯源：`guidanceForCard` 对企业自建规则引用其制度原文，不再输出统一模板话。
- 引擎：高亮每条规则的**全部**命中词（原来只标第一个）；「缺少必备表述」从「未核验」改为「注意」；删除「其他法域降级」分支；状态文案「未核验」→「需人工复核」；界面不再出现 `ZHIHU_ACCESS_SECRET`、「夹具」等工程用语。
- 审查页：原文去掉 Markdown 符号；点原文标色处 → 左侧定位并展开对应问题（去掉了遮挡正文的浮层）；手机端「问题 / 原文」切换。
- 视觉：辅助文字色统一为 `#766D62`（满足 AA 对比度），减少重复的「点击查看」提示。
- 工程：`App.tsx` 从 2342 行拆为多个视图文件；新增 4 个测试（共 18 个）。

## 5. 已知问题与建议的下一步（按优先级）

1. **制度拆解太依赖字面格式**：`compilePolicyDocuments` 靠「严禁 / 必须 / 审批」等关键词和引号抽词，没有引号的长段落会拆不出检查词。下一步可接大模型（或知乎直答）做结构化抽取，输出仍走 `CompiledRuleCard`，并保留「法务逐条校对」这一步——这是产品的关键，不能变成全自动。
2. **只支持 .txt / .md**：企业制度多为 Word / PDF。建议加 `.docx`（如 mammoth）与 PDF 文本提取。
3. **匹配是纯字面包含**：没有近义词、正则或否定语境（例如「不得承诺保本」也会命中「保本」）。可在规则卡上加「例外词 / 正则」字段。
4. **工作流部署**：`.plw.yaml` 的 `deploy` 段目前需手动落到 `packs/<id>/`；可做「导出为 pack 目录（zip）」和桌面端「从目录加载企业包」。
5. **团队协作**：工作流只存本机。若要多人共用，需要一个最小的共享存储（企业网盘目录、Git 仓库或内网服务）。
6. **遗留代码**：`src/lib/grill.ts`（旧 Grill Me 问诊，仅剩智能汽车预览包与测试在用）、`src/lib/treeBuilder.ts`（旧三支柱组装，界面只用到它的类型给 `LivingSeedTree`）、`@floating-ui/react` 依赖已无引用。可按需清理，清理时同步改测试。
7. **包体积**：主包约 737 kB，可按视图懒加载。
8. **未发布**：本次改动尚未重新打 Windows 便携包、未更新 GitHub Pages、版本号仍为 0.9.1。发布流程见 `../07-问题与改法/README.md`。

## 6. 验证方式

```bash
npm run typecheck && npm test      # 18 个测试
npm run dev                        # http://localhost:5173
npm run build                      # Web + 桌面引擎
```

手动走查：首页 →「开始搭建」→「示例制度：直播电商宣传红线」→ 保存 → 审查页点原文标色处 → 工作流库导出 → 删除 → 导入刚导出的文件。

## 7. 视觉与动效约定（纸墨风）

继续改界面时请沿用，不要另起一套风格：

- **色板**：宣纸 `#FAF7F2` / 象牙 `#FFFDF9` / 羊皮纸 `#F4EFE6`；墨 `#1C1915`、次级 `#4A433A`、辅助 `#766D62`（不要再用更浅的颜色当文字色）；朱砂 `#8D2F2A`。状态色：阻断 `#B8322C`、注意 `#C98A2B`、复核 `#9A9083`、通过 `#3F8F66`。
- **字体**：标题和「文书」类内容（原文阅读器、待审材料输入框）用衬线 `font-serif`，界面控件用无衬线。
- **质感**：全局极淡纸纹（`--grain`，在 `cockpit.css`）；原文阅读器是带朱砂双竖线的「稿纸」（`.manuscript`）；高亮是荧光笔式（`.ink-mark` + `data-tone` / `data-selected`），首次出现时逐个划过。
- **动效**（`motion/react`，统一缓动 `EASE_OUT_EXPO`）：
  - 导航 / 筛选 / 标签的选中底块用 `layoutId` 滑动（`nav-pill`、`rail-pill`、`filter-pill`、`mobile-tab`）。
  - 列表首次出现时依次浮入（stagger 35–60ms），展开收起用高度动画。
  - 「定案」时刻用 `SealStamp` 朱砂印章：保存工作流后盖「入库」，全部通过时盖「通过」。
  - 拆解制度时有约 0.7 秒的墨线扫描（`.scan-line`），让用户看到系统在读制度。
  - 加载用标题栏下方的墨线进度条（`.ink-progress`）和骨架屏（`.skeleton`），不用转圈。
  - 全局 `MotionConfig reducedMotion="user"`，CSS 也处理了 `prefers-reduced-motion`。新增动效要同时兼顾这两处。
- **交互细节**：审查页 ↑↓ / j k 切换问题、Enter 打开详情、Esc 收起；制度、待审材料都支持拖放文件；搭建页有未保存修改时，离开会先确认；换页面时滚动位置回到顶部。
- **按钮**：`Button` 的 `className` 里隐藏元素要用 `max-sm:hidden`，不要用 `hidden sm:inline-flex`（会被按钮自带的 `inline-flex` 覆盖）。
