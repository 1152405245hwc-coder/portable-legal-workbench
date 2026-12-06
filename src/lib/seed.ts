import { stringify as stringifyYaml } from "yaml";
import { MANUAL_REVIEW, type WorkspaceConfig } from "./types";

export interface FdeSlot {
  id: string;
  name: string;
  layer: "输入" | "引擎" | "依据" | "闸门" | "交付";
  currentState: "ready" | "live" | "preview" | "contract";
  currentBinding: string;
  enterpriseTarget: string;
  contractSummary: string;
}

export interface SeedBlueprint {
  seedVersion: string;
  soilName: string;
  industry: string;
  activePackId: string;
  engineMode: "full" | "preview";
  slots: FdeSlot[];
  workspace: WorkspaceConfig | null;
}

export function buildSeedBlueprint(
  workspace: WorkspaceConfig | null,
  activePackId: string,
  connectorMode: "live" | "fixture",
  soilName = "演示土壤（通用法务与合规底座）",
): SeedBlueprint {
  const isPreview =
    workspace?.engine === "preview" ||
    activePackId === "medicine-claims" ||
    activePackId === "auto-compliance-preview";

  const slots: FdeSlot[] = [
    {
      id: "intake-channel",
      name: "材料接入槽",
      layer: "输入",
      currentState: "ready",
      currentBinding: "界面粘贴、.docx/.txt/.md 本地上传、内置虚构样本",
      enterpriseTarget: "企业 OA / 飞书 / 钉钉审批流 / 共享文件夹监听",
      contractSummary: "IntakeDocument { title, body, sourceType, isFictional }",
    },
    {
      id: "rule-engine",
      name: "声明式工作流包引擎",
      layer: "引擎",
      currentState: isPreview ? "preview" : "ready",
      currentBinding: `YAML Pack (${activePackId}) · ${isPreview ? "预览清单模式" : "确定性规则扫描"}`,
      enterpriseTarget: "按公司制度拆分的独立 *-pack 目录（pack.yaml + SKILL.md + checklist.yaml）",
      contractSummary: "WorkCard { status, severity, evidence, source_anchor, artifacts }",
    },
    {
      id: "knowledge-connector",
      name: "外部依据与社区对照槽",
      layer: "依据",
      currentState: connectorMode === "live" ? "live" : "ready",
      currentBinding:
        connectorMode === "live"
          ? "官方法源入口 + 知乎开放平台（实时检索与直答）"
          : "官方法源入口 + 知乎演示数据（配置密钥即切实时）",
      enterpriseTarget: "知乎公开讨论对照 + 企业内部制度库 MCP / 法规数据库",
      contractSummary: "SourceAnchor { sourceClass, title, url, excerpt, fixture }",
    },
    {
      id: "human-gate",
      name: "诚实未核验与拍板闸门",
      layer: "闸门",
      currentState: "ready",
      currentBinding: `强制锁定：${MANUAL_REVIEW}（条号一律脱敏隔离）`,
      enterpriseTarget: "法务主管复核签字 / 分级审批 / 规则迭代回写",
      contractSummary: "UncertaintyGate { redactArticleNumbers: true, autoPassUnknown: false }",
    },
    {
      id: "artifact-sink",
      name: "交付底稿输出槽",
      layer: "交付",
      currentState: "ready",
      currentBinding: "一键导出 Markdown (.md) 与 Word 兼容底稿 (.doc)",
      enterpriseTarget: "企业定制 Word 母版批注回填 / 归档台账 / IM 通知卡片",
      contractSummary: "ArtifactSink { format: 'md' | 'doc', reader: 'counsel' | 'business' }",
    },
  ];

  return {
    seedVersion: "1.0.0",
    soilName: workspace?.roleLabel ? `${soilName} · ${workspace.roleLabel}` : soilName,
    industry: workspace?.customPreviewIndustry ?? activePackId,
    activePackId,
    engineMode: isPreview ? "preview" : "full",
    slots,
    workspace,
  };
}

export function renderSeedYaml(blueprint: SeedBlueprint): string {
  return stringifyYaml({
    版本协议: "可平移法务台/v1",
    配置类型: "企业土壤适配种子",
    基本信息: {
      种子版本: blueprint.seedVersion,
      目标公司土壤: blueprint.soilName,
      生成时间: new Date().toISOString(),
    },
    工作台配置: {
      默认工作流包: blueprint.activePackId,
      引擎模式: blueprint.engineMode === "preview" ? "仅预览清单" : "规则清单审查",
      不确定项策略: MANUAL_REVIEW,
      法条条号脱敏拦截: true,
      团队偏好: blueprint.workspace ?? {
        roleLabel: "通用法务复核",
        outputLabel: "风险意见底稿",
        displayPreference: "open",
        connectors: ["official-law", "zhihu-search", "zhihu-zhida"],
      },
      企业对接五大接口: blueprint.slots.map((s) => ({
        标识: s.id,
        层级: s.layer,
        状态: s.currentState,
        当前绑定: s.currentBinding,
        企业对接目标: s.enterpriseTarget,
      })),
    },
  });
}
