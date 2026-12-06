import { z } from "zod";

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(64);

export const packSchema = z
  .object({
    $schema: z.string().optional(),
    id: slug,
    title: z.string().min(1),
    description: z.string().min(1),
    publisher: z
      .object({
        name: z.string().min(1),
        url: z.string().nullable().optional(),
      })
      .strict(),
    license: z.string().min(1),
    version: z.string().regex(/^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/),
    practice: z.string().min(1).optional(),
    jurisdiction: z.string().min(1).optional(),
    source: z
      .object({
        repo: z.string().min(1).optional(),
        ref: z.string().min(1).optional(),
        path: z.string().min(1).optional(),
        url: z.string().min(1).optional(),
      })
      .strict()
      .nullable()
      .optional(),
    workflows: z.array(slug).min(1),
    required_connectors: z.array(z.string().min(1)).optional(),
  })
  .strict();

export const skillFrontmatterSchema = z
  .object({
    name: slug,
    description: z.string().min(1).max(1024),
    license: z.string().min(1),
    compatibility: z.string().min(1).max(500).optional(),
    metadata: z
      .object({
        version: z.string().regex(/^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/),
        author: z.string().min(1),
        language: z.string().min(1),
        "mike-display-name": z.string().min(1),
        "mike-type": z.enum(["assistant", "tabular"]),
        "mike-availability": z.enum(["system", "add-on"]),
        practice: z.string().min(1),
        jurisdictions: z.string().min(1),
      })
      .catchall(z.string()),
    "allowed-tools": z.string().min(1).optional(),
  })
  .strict();

export const checklistSourceSchema = z
  .object({
    sourceClass: z.enum([
      "official_law",
      "zhihu_community",
      "zhida_answer",
      "user_document",
      "unverified",
    ]),
    title: z.string().min(1),
    url: z.string().min(1),
    note: z.string().min(1),
    instrument: z.string().min(1).optional(),
    query: z.string().min(1).optional(),
  })
  .strict();

export const checklistItemSchema = z
  .object({
    id: slug,
    title: z.string().min(1),
    prompt: z.string().min(1),
    detect: z.enum(["problem", "require", "citation"]),
    severity: z.enum(["block", "caution"]).optional(),
    patterns: z.array(z.string().min(1)).optional(),
    excludePatterns: z.array(z.string().min(1)).optional(),
    focus: z
      .enum(["absolute-claims", "personal-info", "ai-label", "medical-claims"])
      .optional(),
    sources: z.array(checklistSourceSchema).min(1),
  })
  .strict()
  .superRefine((item, ctx) => {
    if (item.detect === "problem" && !item.severity) {
      ctx.addIssue({
        code: "custom",
        message: `${item.id} 缺少 severity`,
        path: ["severity"],
      });
    }
    if (item.detect !== "citation" && (!item.patterns || item.patterns.length === 0)) {
      ctx.addIssue({
        code: "custom",
        message: `${item.id} 缺少 patterns`,
        path: ["patterns"],
      });
    }
  });

export const checklistSchema = z
  .object({
    sample: z.string().min(1).optional(),
    items: z.array(checklistItemSchema).min(1),
  })
  .strict();
