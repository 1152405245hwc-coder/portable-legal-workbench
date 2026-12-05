---
name: "finance-compliance-review"
description: "对照虚构金融资管推介材料，排查保本收益承诺、选择性业绩宣传、流动性夸大、合格投资者声明缺失与自填条号。只产出供人工复核的例外清单，不给出违法结论，不填写法条条号。"
license: "MIT"
compatibility: "可平移法务台 0.9。"
metadata:
  version: "0.9.0"
  author: "1152405245hwc-coder"
  language: "Chinese"
  mike-display-name: "金融资管宣传与推介审查"
  mike-type: "assistant"
  mike-availability: "system"
  practice: "Financial asset management compliance"
  jurisdictions: "People's Republic of China"
  workbench-engine: "full"
---

# 金融资管宣传与推介审查

本样板工作流只处理标明虚构的金融推介演示文本，展示强监管行业在通用审查底座上的深度口径配置。

## 步骤

1. 核对材料主体与场景边界，严禁将任何宣传口径直接定性为生效合规结论。
2. 按清单逐项排查保本/保底收益、选择性业绩披露、流动性与锁定期冲突、私下补充协议及合格投资者门槛声明缺失。
3. 所有外部条号或监管指引入口保留官方法规数据库起始页，不自动填充具体条号。
