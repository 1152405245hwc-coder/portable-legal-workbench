# 可平移法务台（Portable Legal Workbench）

> 知乎黑客松 S3 参赛作品 · 赛道：**AI × 知识与探索** · 队伍名：**可平移法务台**  
> 本项目为公开演示作品，全部采用虚构机构与虚构样本，不构成法律意见，不自动确认法条条号。

**核心命题：** 我们不替企业写审查规则。可平移法务台是一个**企业对接（FDE）底座**：任何一家公司的法务，把自己已有的制度、红线清单或合同审阅要点投进来，校对系统拆出的规则卡，就得到一条属于自己的、可反复使用、可导出带走的审查工作流。

## 在线体验与桌面运行

- **在线体验链接（GitHub Pages）：** <https://1152405245hwc-coder.github.io/portable-legal-workbench/>
- **本机桌面窗口（Electron）：** 下载 Release 便携包，或在仓库目录执行 `npm install && npm run desktop`

## 核心流程

1. **搭建工作流**（主线，一页三步）
   - ① 投入制度：上传多份 **`.docx`（Word）** / `.txt` / `.md`（纯本地解析，跳过 Word 修订删文，不上传任何文档）或直接粘贴条文；也可从示例制度或示例模板起步。
   - ② 校对规则：系统拆出「禁用表达 / 必备表述 / 人工复核」三类规则卡（兼容带引号与无引号条文），法务可改名、改类型、调阻断/注意、增删检查词、配置**例外排除词**（如「不承诺保本」防误报）与**知乎实务检索词**，或手动新增规则。每张卡都标明出自哪份制度的哪句原文。
   - ③ 试审材料：放一份业务部门交来的真实待审稿（支持 `.docx` / `.txt` / `.md`；示例制度配有独立撰写的待审稿，不是从规则反推的）。
2. **审查**：左侧问题清单、右侧原文高亮（每条规则的全部有效命中词都会标出，例外语境不误标），两侧点击互相定位；企业自建规则的解释直接引用其制度原文。可导出带**制度原句溯源、白话原因与改稿建议**的 Word（`.doc`）/ Markdown 审查底稿。
3. **工作流库**：管理「我的工作流」（审查 / 编辑 / 导出 / 删除 / 导入），浏览「示例模板」并以其为起点搭建；知乎依据连接设置；给实施工程师的五个可替换接口说明。

## 诚实边界

- 内置的金融 / 对外材料 / AI 产品 / 医药 / 智能汽车包只是**示例模板**，用于演示底座能力。
- 统一结果字段：`status`、`severity`、`evidence`、`source_anchor`、`artifacts`（另有 `detect`、`hits`、`origin`）。
- 接入知乎开放平台 `zhihu_search` 与 `zhida`；只发送规则里的检索词，不发送待审材料原文；代码层拦截任何法条条号。未配置密钥时明确标注「演示数据」。
- 材料与工作流只保存在本机（浏览器本地存储 / 桌面端本地）。

## 工作流文件（`.plw.yaml`）

在「工作流库 → 导出」得到单个文件：
- `deploy` 段：标准工作流包（`pack` + `checklist.items`），可落到 `packs/<id>/` 随桌面版分发；
- `editable` 段：规则卡、源制度原文、试审材料，可在另一台电脑「导入工作流文件」后继续编辑。

## 本地开发与构建

需要 Node.js 22+：

```bash
npm install
npm run typecheck
npm test
npm run dev       # 启动 Web 开发版
npm run desktop   # 启动 Electron 本机窗口
npm run pack:win  # 打出 Windows x64 便携包
```

### 可选：配置知乎实时检索凭证

复制 `.env.example` 为 `.env.local`（已被 `.gitignore` 忽略，请勿提交），填入你的 `ZHIHU_ACCESS_SECRET`；也可以在界面「工作流库 → 知乎依据连接 → 设置」中填入（仅保存在本机）。

## 目录结构

```text
packs/                  # 示例模板工作流包（pack.yaml + SKILL.md + checklist.yaml）
samples/                # 虚构演示样本
src/lib/                # 跨 Web / Node 共用：审查引擎、Word (.docx) 本地解析、制度拆解（docCompiler）、工作流文件（workflowFile）、知乎连接器、底稿渲染
src/ui/                 # React 界面：App.tsx（外壳与状态）、views/（首页 / 搭建 / 审查 / 工作流库）、sheets.tsx、store.ts（本地存储）
docs/HANDOFF.md         # 交接说明：架构、已知问题与下一步
desktop/                # Electron 主进程、preload 与引擎打包入口
tests/                  # Vitest 单元测试
```

## 许可与署名

- Author: `1152405245hwc-coder`
- License: MIT
