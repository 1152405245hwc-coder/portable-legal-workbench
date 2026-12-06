# 交接说明（v1.0.0 FDE 正式版，2026-12-06）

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

- **v1.0.0 收尾增强（2026-12-06）**：
  - **防崩溃加固**：`zhihu.ts` 同步对实时知乎搜索标题做条号脱敏（防止标题含条号触发 `assertNoArticleNumbers` 崩溃）；自定义规则/文件名含条号自动脱敏；修复 `ConnectorSheet` 断开密钥后的表单残留；加固 `parseWorkflowFile` 对外部精简 YAML 的缺省字段容错。
  - **法务实用度升级**：新增纯本地零依赖 Word 解析器 `src/lib/docx.ts`（支持 `.docx` 制度与待审材料上传/拖放，自动跳过 Word 修订删文 `<w:del>`）；规则卡新增可选**例外排除词**（`excludePatterns`，如「不承诺保本」防否定语境误报）与自定义**知乎实务检索词**；增强无引号中文制度条文的顿号/枚举拆解；升级 `.doc` / `.md` 审查底稿，输出制度原句溯源、白话原因与改稿建议并统一「需人工复核」口径。
  - **工程与发版**：按视图 `React.lazy` 懒加载 + Vite `manualChunks` 拆分，主包由 758 kB 降至 381 kB（零构建告警）；移除未使用的 `@floating-ui/react`；单元测试扩充至 23 项并完成 Playwright 端到端走查。

## 5. 后续演进建议（赛后方向）

1. **接大模型/直答辅助制度拆解**：`compilePolicyDocuments` 目前已支持带引号及常见顿号枚举条文；赛后可接大模型或知乎直答做复杂长段落结构化抽取，输出仍走 `CompiledRuleCard` 并保留「法务逐条校对」。
2. **PDF 文本提取**：当前已原生支持 `.docx` / `.txt` / `.md`，赛后可补 PDF 文本提取与 OCR 对接。
3. **工作流目录化部署**：`.plw.yaml` 的 `deploy` 段目前可直接落到 `packs/<id>/`；赛后可补桌面端一键从本地目录热加载企业包。
4. **团队协作**：工作流目前存在本机，多人共用时可接入企业网盘目录、Git 仓库或内网轻服务。
5. **遗留模块**：`src/lib/grill.ts`（仅剩智能汽车预览包与测试）与 `src/lib/treeBuilder.ts`（仅给 `LivingSeedTree` 提供类型与测试）可按需进一步收敛。

## 6. 验证方式

```bash
npm run typecheck && npm test      # 23 个测试
npm run dev                        # http://localhost:5173
npm run build                      # Web（分包懒加载）+ 桌面引擎
npm run pack:win                   # 生成 Windows x64 便携包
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
