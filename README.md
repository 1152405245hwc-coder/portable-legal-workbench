# 可平移法务台（Portable Legal Workbench）

> 知乎黑客松 S3 参赛作品 · 赛道：**AI × 知识与探索** · 队伍名：**可平移法务台**  
> 本项目为公开演示作品，全部采用虚构机构与虚构样本，不构成法律意见，不自动确认法条条号。

**核心命题：** 换一个行业或客户，法务与合规工作台往往要推倒重做。本项目把工作台拆成「共用的单机/网页决策驾驶舱壳 + 可插拔 YAML 工作流包 + Grill Me 问诊定制 + 可追溯知乎开放平台依据」，证明同一套壳可以平滑切换到不同场景。

## 在线体验与桌面运行

- **在线体验链接（GitHub Pages）：** <https://1152405245hwc-coder.github.io/portable-legal-workbench/>
- **本机桌面窗口（Electron）：** 下载 Release 便携包，或在仓库目录执行 `npm install && npm run desktop`

## 已实现的核心能力

1. **同一套壳切换多垂直工作流包**
   - `public-materials-pack`：对外材料合规审查（虚构「星河示意」对外发布稿）
   - `ai-product-compliance-pack`：AI 产品合规审查（虚构「岚镜助手」产品说明）
   - `medicine-claims-pack`：医药宣称清单预览（明确标注仅展示清单、不运行审查引擎）
   - **自定义材料输入**：支持直接在界面粘贴文本或上传 `.txt` / `.md` 文件，按当前工作流包即时重跑审查。
2. **Grill Me 7 问入驻定制**
   - 根据使用者身份、所属行业、30 天高频任务、期望产出、依据来源偏好、结果展示偏好和法域边界，生成可见的工作区配置并即时应用到驾驶舱。
   - 选择「智能汽车」时可动态生成第三/四行业预览清单，验证「换行业不重做界面」。
3. **可追溯依据与诚实边界**
   - 统一结果字段：`status`、`severity`、`evidence`、`source_anchor`、`artifacts`。
   - 接入知乎开放平台 `zhihu_search`（站内检索）与 `zhida`（直答 `/v1/chat/completions`），并通过代码层规则自动隐藏并拦截任何法条条号，绝不编造依据；未配置 `ZHIHU_ACCESS_SECRET` 时诚实标记「演示夹具，非实时检索」。
4. **可带走的审查底稿导出**
   - 支持导出 **Markdown (`.md`)** 与 **Word 兼容文档 (`.doc`)**，桌面端调用系统保存对话框，Web 端直接触发下载。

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

复制 `.env.example` 为 `.env.local`（已被 `.gitignore` 忽略，请勿提交），填入你的 `ZHIHU_ACCESS_SECRET`；也可以直接在界面右上角「连接器」弹窗中填入（仅保存在当前会话/本地存储）。

## 目录结构

```text
packs/                  # 可插拔工作流包（pack.yaml + SKILL.md + checklist.yaml）
samples/                # 虚构演示样本
src/lib/                # 跨 Web / Node 共用的规则引擎、YAML 解析、Grill Me、知乎连接器与底稿渲染
src/ui/                 # React 决策驾驶舱界面与双端桥接层
desktop/                # Electron 主进程、preload 与引擎打包入口
tests/                  # Vitest 单元测试
```

## 许可与署名

- Author: `1152405245hwc-coder`
- License: MIT
