import React from "react";
import { Building2, Search, Shuffle, X } from "lucide-react";
import type { Domain, Question, QuestionProgress, QuestionType } from "../types";

export type StatusFilter = "all" | "unanswered" | "wrong" | "correct" | "bookmarked" | "noted";
export type TypeFilter = "all" | QuestionType | "casestudy";

interface NavigatorRailProps {
  questions: Question[];
  filteredQuestions: Question[];
  domains: Domain[];
  activeQuestionId: number;
  progress: Record<number, QuestionProgress>;
  bookmarks: number[];
  domainFilter: string;
  statusFilter: StatusFilter;
  typeFilter: TypeFilter;
  searchQuery: string;
  onSelectQuestion: (id: number) => void;
  onDomainFilterChange: (domainId: string) => void;
  onStatusFilterChange: (f: StatusFilter) => void;
  onTypeFilterChange: (f: TypeFilter) => void;
  onSearchChange: (q: string) => void;
  onShufflePick: () => void;
  onCloseMobile?: () => void;
}

export const NavigatorRail: React.FC<NavigatorRailProps> = ({
  questions,
  filteredQuestions,
  domains,
  activeQuestionId,
  progress,
  bookmarks,
  domainFilter,
  statusFilter,
  typeFilter,
  searchQuery,
  onSelectQuestion,
  onDomainFilterChange,
  onStatusFilterChange,
  onTypeFilterChange,
  onSearchChange,
  onShufflePick,
  onCloseMobile,
}) => {
  const bookmarkSet = new Set(bookmarks);
  const totalCorrect = questions.filter((q) => progress[q.id]?.status === "correct").length;
  const totalWrong = questions.filter((q) => progress[q.id]?.status === "wrong").length;
  const masteryPct = Math.round((totalCorrect / Math.max(1, questions.length)) * 100);

  return (
    <div className="flex h-full flex-col gap-3.5 overflow-y-auto p-4">
      {/* Mobile close header */}
      {onCloseMobile && (
        <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: "var(--border)" }}>
          <span className="font-display text-sm font-bold text-[var(--ink)]">
            题库导航 · 174 题
          </span>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Mastery Summary Card */}
      <div
        className="rounded-xl border p-3"
        style={{
          background: "var(--surface-subtle)",
          borderColor: "var(--border)",
        }}
      >
        <div className="flex items-baseline justify-between">
          <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">
            总体掌握进度
          </span>
          <span className="font-mono-tech text-[15px] font-bold text-[var(--azure)]">
            {masteryPct}%
          </span>
        </div>
        <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-[var(--border)]">
          <div
            className="transition-all duration-300"
            style={{
              width: `${(totalCorrect / Math.max(1, questions.length)) * 100}%`,
              background: "var(--teal)",
            }}
          />
          <div
            className="transition-all duration-300"
            style={{
              width: `${(totalWrong / Math.max(1, questions.length)) * 100}%`,
              background: "var(--crimson)",
            }}
          />
        </div>
        <div className="font-mono-tech mt-2 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
          <span className="text-[var(--teal)]">✓ {totalCorrect} 掌握</span>
          <span className="text-[var(--crimson)]">✗ {totalWrong} 错题</span>
          <span>○ {questions.length - totalCorrect - totalWrong} 未做</span>
        </div>
      </div>

      {/* Search Box */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="搜索题号 / KQL / pgvector / Key Vault..."
          className="w-full rounded-xl border py-2 pl-8.5 pr-7 text-[12.5px] text-[var(--ink)] outline-none transition focus:border-[var(--azure)]"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border)",
          }}
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Domain Filter List */}
      <div className="space-y-1">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
          考纲领域 Domains
        </div>
        <button
          type="button"
          onClick={() => onDomainFilterChange("all")}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12.5px] font-medium transition"
          style={
            domainFilter === "all"
              ? { background: "var(--azure-soft)", color: "var(--azure)" }
              : { color: "var(--ink-secondary)" }
          }
        >
          <span>全部 4 个领域</span>
          <span className="font-mono-tech text-[11px]">{questions.length}</span>
        </button>
        {domains.map((d) => {
          const domQs = questions.filter((q) => q.domainId === d.id);
          const domDone = domQs.filter((q) => progress[q.id]?.status === "correct").length;
          const active = domainFilter === d.id;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => onDomainFilterChange(d.id)}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] transition"
              style={
                active
                  ? { background: "var(--azure-soft)", color: "var(--azure)", fontWeight: 600 }
                  : { color: "var(--ink-secondary)" }
              }
            >
              <span className="truncate">
                D{d.order} · {d.shortZh}
              </span>
              <span className="font-mono-tech shrink-0 text-[11px] text-[var(--ink-muted)]">
                {domDone}/{d.questionCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* Status & Type Filters */}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-1">
          {(
            [
              ["all", "全部"],
              ["unanswered", "未做"],
              ["wrong", "错题"],
              ["correct", "已掌握"],
              ["bookmarked", "收藏"],
              ["noted", "有笔记"],
            ] as Array<[StatusFilter, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onStatusFilterChange(id)}
              className="rounded-md px-2 py-1 text-[11.5px] font-medium transition"
              style={
                statusFilter === id
                  ? { background: "var(--ink)", color: "var(--surface)" }
                  : {
                      background: "var(--surface-subtle)",
                      color: "var(--ink-secondary)",
                      border: "1px solid var(--border)",
                    }
              }
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1">
          {(
            [
              ["all", "全题型"],
              ["single", "单选"],
              ["multi", "多选"],
              ["hotspot", "热点"],
              ["dragdrop", "拖放"],
              ["casestudy", "案例题"],
            ] as Array<[TypeFilter, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onTypeFilterChange(id)}
              className="rounded-md px-2 py-1 text-[11.5px] font-medium transition"
              style={
                typeFilter === id
                  ? { background: "var(--azure)", color: "#ffffff" }
                  : {
                      background: "var(--surface-subtle)",
                      color: "var(--ink-secondary)",
                      border: "1px solid var(--border)",
                    }
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Question Matrix Grid */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            题号矩阵 ({filteredQuestions.length})
          </span>
          <button
            type="button"
            onClick={onShufflePick}
            disabled={filteredQuestions.length === 0}
            className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--azure)] hover:underline disabled:opacity-40"
          >
            <Shuffle className="h-3 w-3" />
            随机抽一题
          </button>
        </div>

        {filteredQuestions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-center text-[12px] text-[var(--ink-muted)]">
            当前筛选条件下暂无题目
          </div>
        ) : (
          <div className="grid grid-cols-6 gap-1.5 pb-4">
            {filteredQuestions.map((q) => {
              const p = progress[q.id];
              const active = q.id === activeQuestionId;
              const isBookmarked = bookmarkSet.has(q.id);
              let bg = "var(--surface)";
              let color = "var(--ink-secondary)";
              let borderColor = "var(--border)";

              if (p?.status === "correct") {
                bg = "var(--teal-soft)";
                color = "var(--teal)";
                borderColor = "var(--teal-border)";
              } else if (p?.status === "wrong") {
                bg = "var(--crimson-soft)";
                color = "var(--crimson)";
                borderColor = "var(--crimson-border)";
              }

              if (active) {
                bg = "var(--azure)";
                color = "#ffffff";
                borderColor = "var(--azure)";
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    onSelectQuestion(q.id);
                    onCloseMobile?.();
                  }}
                  title={`#${q.id} · ${q.type.toUpperCase()}${q.caseStudyId ? " · Case Study" : ""}`}
                  className="font-mono-tech relative flex h-8 items-center justify-center rounded-lg border text-[11.5px] font-semibold transition hover:border-[var(--azure)]"
                  style={{ background: bg, color, borderColor }}
                >
                  {q.id}
                  {isBookmarked && (
                    <span
                      className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full"
                      style={{ background: active ? "#fde047" : "var(--amber)" }}
                    />
                  )}
                  {q.caseStudyId && (
                    <Building2
                      className="absolute bottom-0.5 left-0.5 h-2 w-2 opacity-65"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
