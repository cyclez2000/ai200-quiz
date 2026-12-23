import React from "react";
import type { LangMode } from "../types";

const CODE_LINE_RE =
  /^(az\s|kubectl\s|docker\s|python\s|pip\s|curl\s|--|\|\s*\w|from\s+\w|import\s+\w|def\s+\w|class\s+\w|async\s+|await\s+|const\s+|let\s+|var\s+|public\s+|SELECT\s|CREATE\s|INSERT\s|UPDATE\s|@Microsoft\.KeyVault|apiVersion:|kind:|metadata:|spec:|containers:|image:|env:|resources:|subscriptionClient|resourceGroupName=|namespaceName=|connectionString=|AppRequests|AppDependencies|\{\s*$|\}\s*$)/;

function isCodeParagraph(p: string): boolean {
  if (CODE_LINE_RE.test(p.trim())) return true;
  if (p.includes(" --") && p.startsWith("az ")) return true;
  return false;
}

interface ParagraphListProps {
  paragraphs: string[];
  variant?: "primary" | "secondary";
  compact?: boolean;
}

export const ParagraphList: React.FC<ParagraphListProps> = ({
  paragraphs,
  variant = "primary",
  compact = false,
}) => {
  if (!paragraphs.length) return null;

  // Group consecutive code lines into a single <pre> block
  const blocks: Array<{ kind: "code" | "text"; lines: string[] }> = [];
  for (const raw of paragraphs) {
    const line = raw.trim();
    if (!line) continue;
    if (isCodeParagraph(line)) {
      const last = blocks[blocks.length - 1];
      if (last && last.kind === "code") {
        last.lines.push(line);
      } else {
        blocks.push({ kind: "code", lines: [line] });
      }
    } else {
      blocks.push({ kind: "text", lines: [line] });
    }
  }

  const textColor =
    variant === "primary" ? "text-[var(--ink)]" : "text-[var(--ink-secondary)]";
  const spacing = compact ? "space-y-1.5" : "space-y-2.5";
  const textSize = compact ? "text-[13.5px] leading-relaxed" : "text-[15px] leading-[1.68]";

  return (
    <div className={spacing}>
      {blocks.map((block, idx) => {
        if (block.kind === "code") {
          return (
            <pre
              key={idx}
              className="font-mono-tech overflow-x-auto rounded-lg px-3.5 py-2.5 text-[12.5px] leading-relaxed"
              style={{
                background: "var(--code-bg)",
                color: "var(--code-ink)",
              }}
            >
              <code>{block.lines.join("\n")}</code>
            </pre>
          );
        }

        const line = block.lines[0];

        // Box N: / 框 N： structured highlight
        const boxMatch = line.match(/^(Box\s*\d+|框\s*\d+)\s*[：:]\s*(.+)$/i);
        if (boxMatch) {
          return (
            <div
              key={idx}
              className={`flex flex-wrap items-baseline gap-2 pt-1 ${textSize} ${textColor}`}
            >
              <span
                className="font-mono-tech inline-flex shrink-0 items-center rounded px-2 py-0.5 text-[11.5px] font-semibold"
                style={{
                  background: "var(--azure-soft)",
                  color: "var(--azure)",
                  border: "1px solid var(--azure-border)",
                }}
              >
                {boxMatch[1]}
              </span>
              <span className="font-semibold">{boxMatch[2]}</span>
            </div>
          );
        }

        // Bullet line
        if (line.startsWith("• ") || line.startsWith("- ") || line.startsWith("* ")) {
          const content = line.slice(2).trim();
          // Bold leading label before colon if short
          const labelMatch = content.match(
            /^([A-Za-z0-9\u4e00-\u9fff /&\(\)_-]{2,34}[：:])\s*(.+)$/
          );
          return (
            <div key={idx} className={`flex items-start gap-2.5 pl-1 ${textSize} ${textColor}`}>
              <span
                className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: "var(--azure)" }}
              />
              <span className="flex-1">
                {labelMatch ? (
                  <>
                    <strong className="font-semibold text-[var(--ink)]">{labelMatch[1]}</strong>{" "}
                    {labelMatch[2]}
                  </>
                ) : (
                  content
                )}
              </span>
            </div>
          );
        }

        // NOTE: / 注意： callout
        if (/^(NOTE:|注意[：:])/i.test(line)) {
          return (
            <div
              key={idx}
              className="rounded-lg px-3 py-2 text-[13px] font-medium"
              style={{
                background: "var(--amber-soft)",
                border: "1px solid var(--amber-border)",
                color: "var(--ink)",
              }}
            >
              {line}
            </div>
          );
        }

        // Sub-heading style (short bold label like Application architecture / Container and CI/CD)
        if (
          line.length <= 40 &&
          !line.endsWith(".") &&
          !line.endsWith("。") &&
          !line.endsWith("?") &&
          !line.endsWith("？") &&
          /^(Application architecture|Container and CI\/CD|Monitoring|应用架构|容器和 CI\/CD|监控|Correct:|Incorrect:|正确[：:]|错误[：:]|不正确[：:]|Step-by-Step.*|逐步实施指南|Note:.*)$/i.test(
            line
          )
        ) {
          return (
            <h4
              key={idx}
              className="pt-1 text-[13px] font-bold uppercase tracking-wide text-[var(--azure)]"
            >
              {line}
            </h4>
          );
        }

        return (
          <p key={idx} className={`${textSize} ${textColor}`}>
            {line}
          </p>
        );
      })}
    </div>
  );
};

interface BilingualTextProps {
  en: string[];
  zh: string[];
  langMode: LangMode;
  compact?: boolean;
}

export const BilingualText: React.FC<BilingualTextProps> = ({
  en,
  zh,
  langMode,
  compact = false,
}) => {
  if (langMode === "en") {
    return <ParagraphList paragraphs={en} variant="primary" compact={compact} />;
  }
  if (langMode === "zh") {
    return <ParagraphList paragraphs={zh.length ? zh : en} variant="primary" compact={compact} />;
  }
  return (
    <div className={compact ? "space-y-2.5" : "space-y-4"}>
      <ParagraphList paragraphs={en} variant="primary" compact={compact} />
      {zh.length > 0 && (
        <div
          className="rounded-lg border-l-[3px] py-2.5 pl-3.5 pr-3"
          style={{
            borderLeftColor: "var(--azure)",
            background: "var(--surface-subtle)",
          }}
        >
          <ParagraphList paragraphs={zh} variant="secondary" compact={compact} />
        </div>
      )}
    </div>
  );
};
