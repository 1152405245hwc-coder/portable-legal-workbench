---
name: "ai-product-review"
description: "对照虚构的 AI 产品说明，标出替代专业人士的承诺、过度读取个人信息、缺少生成合成标识和自填条号。只产出供人工复核的例外，不填写法条条号。"
license: "MIT"
compatibility: "可平移法务台 0.1。Mike 读取本文件时忽略同目录 checklist.yaml。"
metadata:
  version: "0.1.0"
  author: "1152405245hwc-coder"
  language: "Chinese"
  mike-display-name: "AI 产品合规审查"
  mike-type: "assistant"
  mike-availability: "add-on"
  practice: "AI product disclosure"
  jurisdictions: "People's Republic of China"
  workbench-engine: "full"
---

# AI 产品合规审查

这个工作流阅读一份已经标明虚构的产品说明。它不连接真实模型备案系统，也不判断某家公司是否已经完成备案。

## 步骤

1. 先看产品有没有把自己说成可以替代律师或其他持证人士。
2. 再看默认开启的数据读取，以及说明是否承认训练数据「无需另行说明」。
3. 如果文案写明不做生成合成标识，把它标成需要先看的例外。
4. 文案里自填的条号一律不确认。状态写成未完成自动核验，需人工复核。
5. 投诉渠道如果只有一句「故意留空」，不要替样本编造邮箱或电话。

## 边界

通过项只说明这一条清单没有命中。底稿不能写成「产品可以上线」或「已经符合某部办法」。
