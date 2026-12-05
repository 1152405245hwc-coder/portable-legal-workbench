---
name: "medicine-claims-preview"
description: "预览医药和健康宣称会检查哪些问题。不阅读样本，不输出通过或阻断，不填写药品广告或器械注册的条号。"
license: "MIT"
compatibility: "可平移法务台 0.1。此工作流标记为 preview，不能当作审查引擎。"
metadata:
  version: "0.1.0"
  author: "1152405245hwc-coder"
  language: "Chinese"
  mike-display-name: "医药宣称清单预览"
  mike-type: "assistant"
  mike-availability: "add-on"
  practice: "Healthcare advertising"
  jurisdictions: "People's Republic of China"
  workbench-engine: "preview"
---

# 医药宣称清单预览

这不是审查引擎。不要用它判断一份药品、器械或健康材料能不能发布。

预览只列出六个问题：治疗承诺、批准文号、器械注册或备案表述、患者前后对比、材料自填条号、科普和广告的边界。每一项都应该回到国家法律法规数据库按名称核对，并保留人工复核。

如果材料里出现条号，仍然不要自动确认。把这条预览挂到工作区，只是为了说明同一个壳可以装下第三个行业，而不是为了交付医药意见。
