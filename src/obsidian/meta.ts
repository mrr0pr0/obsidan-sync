import { readFileSync } from "node:fs";
import matter from "gray-matter";
import path from "node:path";

export interface NoteMeta {
  /** Vault-relative path without extension. */
  slug: string;
  title: string;
  description?: string;
  tags: string[];
  aliases: string[];
  createdAt?: string;
  modifiedAt: string;
  wordCount: number;
  readingTime: number;
  pinned: boolean;
  frontmatter: Record<string, unknown>;
  /** Raw Markdown body without frontmatter. */
  content: string;
  /** SHA-256 of the original file bytes. */
  hash: string;
}

const WORDS_PER_MINUTE = 200;

/** Extract inline #tags from markdown, ignoring code blocks and inline code. */
export function extractInlineTags(markdown: string): string[] {
  const stripped = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/~~~[\s\S]*?~~~/g, " ")
    .replace(/`[^`\n]*`/g, " ");
  const tags: string[] = [];
  const re = /(^|[\s(\[{])#([\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*)/gmu;
  for (const m of stripped.matchAll(re)) {
    tags.push(m[2]);
  }
  return tags;
}

function normalizeTagList(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  if (typeof value === "string") {
    return value
      .split(",")
      .map((t) => t.trim().replace(/^#/, ""))
      .filter(Boolean);
  }
  return [];
}

function firstHeading(content: string): string | null {
  const m = content.match(/^#[ \t]+(.+?)[ \t]*#*[ \t]*$/m);
  return m ? m[1].trim() : null;
}

function firstParagraphText(content: string): string {
  const text = content
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`\n]*`/g, "")
    .replace(/!?\[\[[^\]]*\]\]/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>-]{1,}[\s>]+/g, " ")
    .replace(/[#][\p{L}\p{N}_/-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text;
}

function makeDescription(content: string): string | undefined {
  const text = firstParagraphText(content);
  if (!text) return undefined;
  const sentence = text.split(/(?<=[.!?])\s+/)[0] ?? text;
  return sentence.length > 180 ? sentence.slice(0, 177) + "…" : sentence;
}

function countWords(content: string): number {
  const text = content
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`\n]*`/g, " ")
    .replace(/!?\[\[[^\]]*\]\]/g, " ");
  const m = text.match(/[\p{L}\p{N}_'’-]+/gu);
  return m ? m.length : 0;
}

/** Read and parse a vault note: frontmatter plus derived metadata. */
export function parseNoteMeta(absPath: string, relPath: string, mtimeMs: number): NoteMeta {
  return parseNoteSource(readFileSync(absPath, "utf8"), relPath, mtimeMs);
}

/** Parse note source (raw Markdown): frontmatter plus derived metadata. */
export function parseNoteSource(raw: string, relPath: string, mtimeMs: number): NoteMeta {
  const { data, content } = matter(raw);

  const slug = relPath.replace(/\.md(?:arkdown)?$/i, "").replace(/\\/g, "/");
  const fileName = path.basename(slug);

  const fm = (data ?? {}) as Record<string, unknown>;
  const tags = [
    ...normalizeTagList(fm.tags),
    ...normalizeTagList(fm.tag),
    ...extractInlineTags(content),
  ];
  // De-duplicate case-insensitively, keep first casing seen.
  const seen = new Map<string, string>();
  for (const t of tags) {
    const key = t.toLowerCase();
    if (!seen.has(key)) seen.set(key, t);
  }
  const uniqueTags = [...seen.values()];

  const aliasesRaw = fm.aliases;
  const aliases: string[] = Array.isArray(aliasesRaw)
    ? aliasesRaw.map(String)
    : typeof aliasesRaw === "string"
      ? [aliasesRaw]
      : [];

  const modifiedAt =
    typeof fm.modified === "string" ? fm.modified : new Date(mtimeMs).toISOString();
  const createdAt =
    typeof fm.created === "string"
      ? fm.created
      : typeof fm.createdAt === "string"
        ? (fm.createdAt as string)
        : undefined;

  const wordCount = countWords(content);

  return {
    slug,
    title: (typeof fm.title === "string" && fm.title) || firstHeading(content) || fileName,
    description:
      typeof fm.description === "string" && fm.description
        ? fm.description
        : makeDescription(content),
    tags: uniqueTags,
    aliases,
    createdAt,
    modifiedAt,
    wordCount,
    readingTime: Math.max(1, Math.round(wordCount / WORDS_PER_MINUTE)),
    pinned: fm.pinned === true,
    frontmatter: fm,
    content,
    hash: "",
  };
}
