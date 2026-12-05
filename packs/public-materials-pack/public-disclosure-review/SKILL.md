---
name: "public-disclosure-review"
description: "对照虚构的对外发布稿，标出绝对化用语、代言、个人信息对外提供和自填条号。只产出供人工复核的例外清单，不给出违法结论，不填写法条条号。"
license: "MIT"
compatibility: "可平移法务台 0.1。Mike 读取本文件时忽略同目录 checklist.yaml。"
metadata:
  version: "0.1.0"
  author: "1152405245hwc-coder"
  language: "Chinese"
  mike-display-name: "对外材料合规审查"
  mike-type: "assistant"
  mike-availability: "add-on"
  practice: "Advertising and consumer disclosure"
  jurisdictions: "People's Republic of China"
  workbench-engine: "full"
---

# 对外材料合规审查

这个工作流只处理已经标明虚构的公开文案。它不接收公司内部材料，也不把清单命中写成违法结论。

## 步骤

1. 确认样本标题里能看出这是演示材料，主体名称是虚构的。
2. 按 `checklist.yaml` 的顺序看绝对化用语、代言、隐私承诺、把内容交给合作伙伴、自填条号，以及样本里是否写了住所。
3. 每一条例外都保留材料原句，并附上官方法源入口。知乎检索和直答只作为可点回的社区依据。
4. 材料里如果自己写了条号，状态固定为未完成自动核验，需人工复核。不要把那个数字抄进结论，也不要换成另一个数字。
5. 通过项可以收起。底稿交给人决定改不改、发不发。

## 边界

工作流不发送、不发布、不盖章。官方法源入口是法律文本的起始页或数据库首页，不是自动定位到某一条。
