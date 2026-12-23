import React, { useEffect, useState } from "react";
import { Building2, X, Layers } from "lucide-react";
import type { CaseStudy, LangMode } from "../types";
import { BilingualText } from "./RichText";

interface CaseStudyDrawerProps {
  caseStudy: CaseStudy | null;
  open: boolean;
  langMode: LangMode;
  onClose: () => void;
  variant?: "inline" | "overlay";
}

export const CaseStudyDrawer: React.FC<CaseStudyDrawerProps> = ({
  caseStudy,
  open,
  langMode,
  onClose,
  variant = "overlay",
}) => {
  const [activeTab, setActiveTab] = useState<string>("");

  useEffect(() => {
    if (caseStudy && caseStudy.sections.length > 0) {
      setActiveTab(caseStudy.sections[0].id);
    }
  }, [caseStudy?.id]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !caseStudy) return null;

  const currentSection =
    caseStudy.sections.find((s) => s.id === activeTab) ?? caseStudy.sections[0];

  const panel = (
    <div className="studio-card flex h-full flex-col overflow-hidden rounded-xl">
      {/* Header */}
      <div
        className="flex items-start justify-between gap-3 border-b px-4 py-3.5"
        style={{
          borderColor: "var(--border)",
          background: "var(--surface-subtle)",
        }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide"
              style={{
                background: "var(--azure-soft)",
                color: "var(--azure)",
              }}
            >
              <Building2 className="h-3 w-3" />
              Case Study · 案例背景
            </span>
          </div>
          <h3 className="font-display mt-1.5 text-[16px] font-bold text-[var(--ink)]">
            {langMode === "zh"
              ? caseStudy.nameZh
              : langMode === "en"
              ? caseStudy.nameEn
              : `${caseStudy.nameEn} · ${caseStudy.nameZh}`}
          </h3>
          <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
            {langMode === "zh" ? caseStudy.subtitleZh : caseStudy.subtitleEn}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-[var(--ink-muted)] transition hover:bg-[var(--border)]/40 hover:text-[var(--ink)]"
          title="关闭案例面板 (C)"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Section Tabs (authentic Pearson VUE style) */}
      <div
        className="flex flex-wrap gap-1.5 border-b px-3 py-2.5"
        style={{ borderColor: "var(--border)" }}
      >
        {caseStudy.sections.map((sec) => {
          const active = sec.id === currentSection?.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveTab(sec.id)}
              className="rounded-md px-2.5 py-1 text-[12px] font-medium transition"
              style={
                active
                  ? {
                      background: "var(--azure)",
                      color: "#ffffff",
                    }
                  : {
                      background: "var(--surface-subtle)",
                      color: "var(--ink-secondary)",
                      border: "1px solid var(--border)",
                    }
              }
            >
              {langMode === "en"
                ? sec.titleEn
                : langMode === "zh"
                ? sec.titleZh
                : `${sec.titleZh}`}
            </button>
          );
        })}
      </div>

      {/* Section Content */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {currentSection && (
          <div>
            <div className="mb-3 flex items-center gap-2 border-b pb-2" style={{ borderColor: "var(--border)" }}>
              <Layers className="h-4 w-4 text-[var(--azure)]" />
              <span className="font-display text-sm font-bold text-[var(--ink)]">
                {langMode === "en"
                  ? currentSection.titleEn
                  : langMode === "zh"
                  ? currentSection.titleZh
                  : `${currentSection.titleEn} / ${currentSection.titleZh}`}
              </span>
            </div>
            <BilingualText
              en={currentSection.paragraphsEn}
              zh={currentSection.paragraphsZh}
              langMode={langMode}
              compact
            />
          </div>
        )}
      </div>
    </div>
  );

  if (variant === "inline") {
    return <aside className="sticky top-[72px] h-[calc(100vh-92px)] w-[390px] shrink-0">{panel}</aside>;
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-950/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="h-full w-full max-w-[500px] p-3"
        onClick={(e) => e.stopPropagation()}
      >
        {panel}
      </div>
    </div>
  );
};
