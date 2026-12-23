import React, { useEffect, useState } from "react";
import {
  Bookmark,
  Building2,
  Check,
  CheckCircle2,
  Columns2,
  ExternalLink,
  Eye,
  FileText,
  Maximize2,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import type {
  CaseStudy,
  Domain,
  LangMode,
  Question,
  QuestionProgress,
} from "../types";
import { BilingualText } from "./RichText";
import { assetUrl } from "../utils/assetUrl";

interface QuestionCardProps {
  question: Question;
  domain: Domain | undefined;
  caseStudy: CaseStudy | null;
  langMode: LangMode;
  reciteMode?: boolean;
  examMode?: boolean;
  examSubmitted?: boolean;
  progress?: QuestionProgress;
  examSelected?: string[];
  bookmarked: boolean;
  note: string;
  caseStudyOpen?: boolean;
  onToggleCaseStudy?: () => void;
  onToggleBookmark: () => void;
  onSaveNote: (note: string) => void;
  onSubmitAnswer: (isCorrect: boolean, selectedOptions?: string[]) => void;
  onExamSelectChange?: (selected: string[]) => void;
  onResetQuestion?: () => void;
  onZoomImage: (src: string, caption: string) => void;
}

const TYPE_META: Record<
  Question["type"],
  { labelZh: string; labelEn: string; bg: string; color: string; border: string }
> = {
  single: {
    labelZh: "单选题",
    labelEn: "Single Choice",
    bg: "var(--azure-soft)",
    color: "var(--azure)",
    border: "var(--azure-border)",
  },
  multi: {
    labelZh: "多选题",
    labelEn: "Multi-Select",
    bg: "var(--amber-soft)",
    color: "var(--amber)",
    border: "var(--amber-border)",
  },
  hotspot: {
    labelZh: "HOTSPOT 热点",
    labelEn: "Hotspot",
    bg: "var(--teal-soft)",
    color: "var(--teal)",
    border: "var(--teal-border)",
  },
  dragdrop: {
    labelZh: "DRAG DROP 拖放",
    labelEn: "Drag & Drop",
    bg: "var(--azure-soft)",
    color: "var(--azure)",
    border: "var(--azure-border)",
  },
};

export const QuestionCard: React.FC<QuestionCardProps> = ({
  question,
  domain,
  caseStudy,
  langMode,
  reciteMode = false,
  examMode = false,
  examSubmitted = false,
  progress,
  examSelected,
  bookmarked,
  note,
  caseStudyOpen = false,
  onToggleCaseStudy,
  onToggleBookmark,
  onSaveNote,
  onSubmitAnswer,
  onExamSelectChange,
  onResetQuestion,
  onZoomImage,
}) => {
  const isMcq = question.type === "single" || question.type === "multi";
  const [selected, setSelected] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [compareView, setCompareView] = useState<"answer" | "prompt" | "split">("answer");
  const [noteOpen, setNoteOpen] = useState(Boolean(note));

  // Sync local state when switching questions
  useEffect(() => {
    if (examMode) {
      setSelected(examSelected ?? []);
      setSubmitted(examSubmitted);
      setRevealed(examSubmitted);
    } else {
      const answered = progress && progress.status !== "unanswered";
      setSelected(progress?.selectedOptions ?? []);
      setSubmitted(Boolean(answered));
      setRevealed(Boolean(answered) || reciteMode);
    }
    setCompareView("answer");
    setNoteOpen(Boolean(note));
  }, [question.id, examMode, examSubmitted]);

  useEffect(() => {
    if (!examMode && reciteMode) {
      setRevealed(true);
    }
  }, [reciteMode, examMode]);

  useEffect(() => {
    if (examMode && examSelected) {
      setSelected(examSelected);
    }
  }, [examMode, examSelected]);

  const showSolution = examMode ? examSubmitted : submitted || revealed || reciteMode;

  const evaluateMcq = (keys: string[]) => {
    const sortedSel = [...keys].sort().join("");
    const sortedAns = [...question.correctAnswers].sort().join("");
    return sortedSel === sortedAns;
  };

  const handleOptionClick = (key: string) => {
    if (!examMode && (submitted || reciteMode)) return;
    if (examMode && examSubmitted) return;

    if (question.type === "single") {
      const next = [key];
      setSelected(next);
      if (examMode) {
        onExamSelectChange?.(next);
      } else {
        setSubmitted(true);
        setRevealed(true);
        onSubmitAnswer(evaluateMcq(next), next);
      }
    } else {
      const exists = selected.includes(key);
      const next = exists
        ? selected.filter((k) => k !== key)
        : [...selected, key].sort();
      setSelected(next);
      if (examMode) {
        onExamSelectChange?.(next);
      }
    }
  };

  const handleMultiSubmit = () => {
    if (!selected.length) return;
    setSubmitted(true);
    setRevealed(true);
    onSubmitAnswer(evaluateMcq(selected), selected);
  };

  const handleSelfGrade = (isCorrect: boolean) => {
    setSubmitted(true);
    setRevealed(true);
    onSubmitAnswer(isCorrect, [isCorrect ? "SELF_OK" : "SELF_WRONG"]);
  };

  // Keyboard shortcuts for MCQ options (A-F / 1-6) & Enter to submit/reveal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      if (isMcq && !showSolution) {
        const upper = e.key.toUpperCase();
        const optKeys = question.options.map((o) => o.key);
        if (optKeys.includes(upper)) {
          e.preventDefault();
          handleOptionClick(upper);
          return;
        }
        const numIdx = Number(e.key) - 1;
        if (numIdx >= 0 && numIdx < question.options.length && /^[1-8]$/.test(e.key)) {
          e.preventDefault();
          handleOptionClick(question.options[numIdx].key);
          return;
        }
        if (e.key === "Enter" && question.type === "multi" && !examMode && selected.length > 0) {
          e.preventDefault();
          handleMultiSubmit();
        }
      } else if (!isMcq && !examMode && !revealed && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        setRevealed(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isMcq, showSolution, question, selected, revealed, examMode]);

  const typeInfo = TYPE_META[question.type];
  const isCorrectNow = isMcq
    ? showSolution && selected.length > 0 && evaluateMcq(selected)
    : progress?.status === "correct";

  return (
    <article className="studio-card overflow-hidden rounded-2xl">
      {/* Top Question Meta Strip */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5"
        style={{
          borderColor: "var(--border)",
          background: "var(--surface-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono-tech text-sm font-bold text-[var(--ink)]">
            #{String(question.id).padStart(3, "0")}
          </span>
          <span
            className="inline-flex items-center rounded-md px-2 py-0.5 text-[11.5px] font-semibold"
            style={{
              background: typeInfo.bg,
              color: typeInfo.color,
              border: `1px solid ${typeInfo.border}`,
            }}
          >
            {typeInfo.labelZh}
            {question.type === "multi" && question.selectCount > 0
              ? ` · 选 ${question.selectCount} 项`
              : ""}
          </span>
          {domain && (
            <span className="hidden rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--ink-secondary)] sm:inline-flex">
              D{domain.order} · {langMode === "en" ? domain.shortEn : domain.shortZh}
            </span>
          )}
          <span className="font-mono-tech text-[11.5px] text-[var(--ink-muted)]">
            {question.sourceSet} · Q{question.sourceNum}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {caseStudy && onToggleCaseStudy && (
            <button
              type="button"
              onClick={onToggleCaseStudy}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition"
              style={
                caseStudyOpen
                  ? {
                      background: "var(--azure)",
                      color: "#ffffff",
                    }
                  : {
                      background: "var(--azure-soft)",
                      color: "var(--azure)",
                      border: "1px solid var(--azure-border)",
                    }
              }
              title="查看案例研究背景 (快捷键 C)"
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>案例：{caseStudy.nameEn.replace(" Inc.", "")}</span>
            </button>
          )}

          {!examMode && progress && progress.status !== "unanswered" && onResetQuestion && (
            <button
              type="button"
              onClick={() => {
                onResetQuestion();
                setSelected([]);
                setSubmitted(false);
                setRevealed(reciteMode);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-[12px] text-[var(--ink-muted)] transition hover:text-[var(--ink)]"
              title="重做本题"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">重做</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleBookmark}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition"
            style={
              bookmarked
                ? {
                    background: "var(--amber-soft)",
                    borderColor: "var(--amber-border)",
                    color: "var(--amber)",
                  }
                : {
                    background: "var(--surface)",
                    borderColor: "var(--border)",
                    color: "var(--ink-muted)",
                  }
            }
            title="收藏 / 标记本题 (快捷键 B)"
          >
            <Bookmark className={`h-3.5 w-3.5 ${bookmarked ? "fill-current" : ""}`} />
            <span className="hidden sm:inline">{bookmarked ? "已收藏" : "收藏"}</span>
          </button>
        </div>
      </div>

      {/* Main Content Body */}
      <div className="space-y-6 p-5 sm:p-6">
        {/* Case Study Banner Hint */}
        {caseStudy && !caseStudyOpen && onToggleCaseStudy && (
          <button
            type="button"
            onClick={onToggleCaseStudy}
            className="flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition hover:border-[var(--azure)]"
            style={{
              background: "var(--azure-soft)",
              borderColor: "var(--azure-border)",
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Building2 className="h-4 w-4 shrink-0 text-[var(--azure)]" />
              <div className="min-w-0 truncate text-[13px]">
                <span className="font-semibold text-[var(--azure)]">
                  案例研究题 · {caseStudy.nameEn}
                </span>
                <span className="ml-2 hidden text-[var(--ink-secondary)] md:inline">
                  {caseStudy.subtitleZh}
                </span>
              </div>
            </div>
            <span className="shrink-0 text-[12px] font-semibold text-[var(--azure)]">
              展开背景 →
            </span>
          </button>
        )}

        {/* Question Stem */}
        <BilingualText
          en={question.stemEn}
          zh={question.stemZh}
          langMode={langMode}
        />

        {/* Stem / Exhibit Images (for 10 questions with code/diagram exhibits before options/Hot Area) */}
        {question.stemImages.length > 0 && (
          <div className="space-y-3">
            {question.stemImages.map((img, i) => {
              const resolved = assetUrl(img);
              return (
                <div key={img + i} className="exam-figure-frame group relative">
                  <img
                    src={resolved}
                    alt={`Exhibit ${i + 1}`}
                    loading="lazy"
                    className="mx-auto block max-h-[460px] w-auto max-w-full cursor-zoom-in p-2 object-contain"
                    onClick={() => onZoomImage(resolved, `#${question.id} 题干附件图 ${i + 1}`)}
                  />
                  <button
                    type="button"
                    onClick={() => onZoomImage(resolved, `#${question.id} 题干附件图 ${i + 1}`)}
                    className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2 py-1 text-[11px] font-medium text-white opacity-85 transition group-hover:opacity-100"
                  >
                    <Maximize2 className="h-3 w-3" />
                    放大
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* ===================== MCQ OPTIONS AREA ===================== */}
        {isMcq && (
          <div className="space-y-2.5">
            {question.options.map((opt) => {
              const isSelected = selected.includes(opt.key);
              const isAnswer = question.correctAnswers.includes(opt.key);

              let borderColor = "var(--border)";
              let bg = "var(--surface)";
              let badgeBg = "var(--surface-subtle)";
              let badgeColor = "var(--ink-secondary)";

              if (showSolution) {
                if (isAnswer && isSelected) {
                  borderColor = "var(--teal)";
                  bg = "var(--teal-soft)";
                  badgeBg = "var(--teal)";
                  badgeColor = "#ffffff";
                } else if (isAnswer) {
                  borderColor = "var(--teal)";
                  bg = "var(--teal-soft)";
                  badgeBg = "var(--teal)";
                  badgeColor = "#ffffff";
                } else if (isSelected && !isAnswer) {
                  borderColor = "var(--crimson)";
                  bg = "var(--crimson-soft)";
                  badgeBg = "var(--crimson)";
                  badgeColor = "#ffffff";
                }
              } else if (isSelected) {
                borderColor = "var(--azure)";
                bg = "var(--azure-soft)";
                badgeBg = "var(--azure)";
                badgeColor = "#ffffff";
              }

              return (
                <button
                  key={opt.key}
                  type="button"
                  disabled={showSolution}
                  onClick={() => handleOptionClick(opt.key)}
                  className={`group flex w-full items-start gap-3.5 rounded-xl border-[1.5px] p-3.5 text-left transition ${
                    showSolution
                      ? "cursor-default"
                      : "cursor-pointer hover:border-[var(--azure)] hover:bg-[var(--surface-subtle)]"
                  }`}
                  style={{ borderColor, background: bg }}
                >
                  <span
                    className="font-mono-tech mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[13px] font-bold transition"
                    style={{ background: badgeBg, color: badgeColor }}
                  >
                    {opt.key}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1">
                    {opt.image ? (
                      <div
                        className="exam-figure-frame inline-block p-1.5"
                        onClick={(e) => {
                          if (showSolution) {
                            e.stopPropagation();
                            onZoomImage(assetUrl(opt.image!), `#${question.id} 选项 ${opt.key}`);
                          }
                        }}
                      >
                        <img
                          src={assetUrl(opt.image)}
                          alt={`Option ${opt.key}`}
                          className="max-h-36 w-auto max-w-full object-contain"
                        />
                      </div>
                    ) : (
                      <>
                        {langMode !== "zh" && (
                          <div className="text-[14.5px] leading-snug text-[var(--ink)]">
                            {opt.textEn}
                          </div>
                        )}
                        {langMode !== "en" && opt.textZh && (
                          <div
                            className={
                              langMode === "zh"
                                ? "text-[14.5px] leading-snug text-[var(--ink)]"
                                : "text-[13.5px] leading-snug text-[var(--ink-secondary)]"
                            }
                          >
                            {opt.textZh}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {showSolution && isAnswer && (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--teal)]" />
                  )}
                  {showSolution && isSelected && !isAnswer && (
                    <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--crimson)]" />
                  )}
                </button>
              );
            })}

            {/* Multi-select submit bar (Practice mode) */}
            {question.type === "multi" && !examMode && !showSolution && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-[13px] text-[var(--ink-muted)]">
                  本题为多选题，请选择{" "}
                  <strong className="font-mono-tech text-[var(--ink)]">
                    {question.selectCount}
                  </strong>{" "}
                  项（当前已选{" "}
                  <strong className="font-mono-tech text-[var(--azure)]">
                    {selected.length}
                  </strong>{" "}
                  项）
                </span>
                <button
                  type="button"
                  disabled={selected.length === 0}
                  onClick={handleMultiSubmit}
                  className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-45"
                  style={{ background: "var(--azure)" }}
                >
                  <Check className="h-4 w-4" />
                  提交答案 (Enter)
                </button>
              </div>
            )}

            {/* Instant MCQ Verdict Banner */}
            {showSolution && !reciteMode && (
              <div
                className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm"
                style={
                  isCorrectNow
                    ? {
                        background: "var(--teal-soft)",
                        borderColor: "var(--teal-border)",
                      }
                    : {
                        background: "var(--crimson-soft)",
                        borderColor: "var(--crimson-border)",
                      }
                }
              >
                <div className="flex items-center gap-2 font-semibold">
                  {isCorrectNow ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-[var(--teal)]" />
                      <span className="text-[var(--teal)]">回答正确！</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 text-[var(--crimson)]" />
                      <span className="text-[var(--crimson)]">
                        {selected.length ? "回答有误，已自动记入错题本" : "未作答"}
                      </span>
                    </>
                  )}
                </div>
                <div className="font-mono-tech text-[13px] font-bold text-[var(--ink)]">
                  标准答案：{question.correctAnswers.join(", ")}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===================== HOTSPOT / DRAG DROP AREA ===================== */}
        {!isMcq && (
          <div className="space-y-4">
            {/* Before reveal OR during active Mock Exam: show crisp Prompt screenshot */}
            {!showSolution ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    {question.type === "hotspot"
                      ? "Hot Area · 热点作答区（请先自行思考选项）"
                      : "Select and Place · 拖放作答区（请先自行思考顺序/映射）"}
                  </span>
                  <span className="text-[11.5px] text-[var(--ink-muted)]">点击图片可放大查看</span>
                </div>
                {question.promptImages.map((img, i) => {
                  const resolved = assetUrl(img);
                  return (
                    <div key={img + i} className="exam-figure-frame group relative">
                      <img
                        src={resolved}
                        alt={`Prompt ${i + 1}`}
                        className="mx-auto block w-full max-w-[820px] cursor-zoom-in p-2 object-contain"
                        onClick={() => onZoomImage(resolved, `#${question.id} 原题作答区`)}
                      />
                      <button
                        type="button"
                        onClick={() => onZoomImage(resolved, `#${question.id} 原题作答区`)}
                        className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2.5 py-1 text-[11.5px] font-medium text-white opacity-85 transition group-hover:opacity-100"
                      >
                        <Maximize2 className="h-3 w-3" />
                        全屏放大
                      </button>
                    </div>
                  );
                })}

                {!examMode ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-[12.5px] text-[var(--ink-muted)]">
                      思考完成后点击核对官方标准答案图与 Box 逐项解析
                    </span>
                    <button
                      type="button"
                      onClick={() => setRevealed(true)}
                      className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
                      style={{ background: "var(--azure)" }}
                    >
                      <Eye className="h-4 w-4" />
                      查看标准答案图 (Enter)
                    </button>
                  </div>
                ) : (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-[13px]"
                    style={{
                      background: "var(--surface-subtle)",
                      borderColor: "var(--border)",
                    }}
                  >
                    <span className="text-[var(--ink-secondary)]">
                      模拟考模式下不显示答案；可标记“已完成思考”，交卷后可一键对照标准答案图自评得分。
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const marked = selected.includes("DONE");
                        const next = marked ? [] : ["DONE"];
                        setSelected(next);
                        onExamSelectChange?.(next);
                      }}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold transition"
                      style={
                        selected.includes("DONE")
                          ? { background: "var(--teal)", color: "#fff" }
                          : {
                              background: "var(--surface)",
                              border: "1px solid var(--border-strong)",
                              color: "var(--ink)",
                            }
                      }
                    >
                      {selected.includes("DONE") ? "✓ 已标记作答" : "标记为已作答"}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* Revealed: Signature Blueprint Answer Comparator */
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--teal)]">
                    <Sparkles className="h-4 w-4" />
                    官方标准答案对比视图
                  </span>
                  <div
                    className="inline-flex rounded-lg border p-0.5 text-[12px] font-medium"
                    style={{
                      borderColor: "var(--border)",
                      background: "var(--surface-subtle)",
                    }}
                  >
                    {(
                      [
                        { id: "answer", label: "答案图" },
                        { id: "prompt", label: "原题图" },
                        { id: "split", label: "并排对比" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCompareView(tab.id)}
                        className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition"
                        style={
                          compareView === tab.id
                            ? { background: "var(--azure)", color: "#ffffff" }
                            : { color: "var(--ink-secondary)" }
                        }
                      >
                        {tab.id === "split" && <Columns2 className="h-3 w-3" />}
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {compareView === "split" ? (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <div className="text-[11.5px] font-semibold text-[var(--ink-muted)]">
                        原题图 Prompt
                      </div>
                      {question.promptImages.map((img, i) => {
                        const resolved = assetUrl(img);
                        return (
                          <div key={img + i} className="exam-figure-frame">
                            <img
                              src={resolved}
                              alt="Prompt"
                              className="w-full cursor-zoom-in p-1.5 object-contain"
                              onClick={() => onZoomImage(resolved, `#${question.id} 原题图`)}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[11.5px] font-semibold text-[var(--teal)]">
                        标准答案图 Correct Answer
                      </div>
                      {question.answerImages.map((img, i) => {
                        const resolved = assetUrl(img);
                        return (
                          <div
                            key={img + i}
                            className="exam-figure-frame"
                            style={{ borderColor: "var(--teal)" }}
                          >
                            <img
                              src={resolved}
                              alt="Answer"
                              className="w-full cursor-zoom-in p-1.5 object-contain"
                              onClick={() => onZoomImage(resolved, `#${question.id} 标准答案图`)}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  (compareView === "answer" ? question.answerImages : question.promptImages).map(
                    (img, i) => {
                      const resolved = assetUrl(img);
                      return (
                        <div
                          key={img + i}
                          className="exam-figure-frame group relative"
                          style={
                            compareView === "answer"
                              ? { borderColor: "var(--teal)", borderWidth: "1.5px" }
                              : undefined
                          }
                        >
                          <img
                            src={resolved}
                            alt={compareView === "answer" ? "Correct Answer" : "Prompt"}
                            className="mx-auto block w-full max-w-[820px] cursor-zoom-in p-2 object-contain"
                            onClick={() =>
                              onZoomImage(
                                resolved,
                                `#${question.id} ${
                                  compareView === "answer" ? "标准答案图" : "原题图"
                                }`
                              )
                            }
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onZoomImage(
                                resolved,
                                `#${question.id} ${
                                  compareView === "answer" ? "标准答案图" : "原题图"
                                }`
                              )
                            }
                            className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2.5 py-1 text-[11.5px] font-medium text-white opacity-85 transition group-hover:opacity-100"
                          >
                            <Maximize2 className="h-3 w-3" />
                            全屏放大
                          </button>
                        </div>
                      );
                    }
                  )
                )}

                {/* Structured Box Summary Pills */}
                {question.boxes.length > 0 && (
                  <div
                    className="rounded-xl border p-3.5"
                    style={{
                      background: "var(--teal-soft)",
                      borderColor: "var(--teal-border)",
                    }}
                  >
                    <div className="mb-2 text-[12px] font-bold uppercase tracking-wide text-[var(--teal)]">
                      答案速览 · Answer Key
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {question.boxes.map((b) => (
                        <div
                          key={b.label}
                          className="flex items-start gap-2 rounded-lg bg-[var(--surface)] px-3 py-2 text-[13px]"
                          style={{ border: "1px solid var(--border)" }}
                        >
                          <span className="font-mono-tech shrink-0 rounded bg-[var(--teal-soft)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--teal)]">
                            {b.label}
                          </span>
                          <div className="min-w-0">
                            {langMode !== "zh" && (
                              <div className="font-semibold text-[var(--ink)]">{b.valueEn}</div>
                            )}
                            {langMode !== "en" && b.valueZh && (
                              <div className="text-[12.5px] text-[var(--ink-secondary)]">
                                {b.valueZh}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Self-Grading Bar so Hotspot/DragDrop tracks mastery & wrong bank */}
                {!examMode && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
                    style={{
                      background: "var(--surface-subtle)",
                      borderColor: "var(--border)",
                    }}
                  >
                    <span className="text-[13px] font-medium text-[var(--ink-secondary)]">
                      对照答案自评（计入掌握度与错题本）：
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelfGrade(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition"
                        style={
                          progress?.status === "correct"
                            ? { background: "var(--teal)", color: "#fff" }
                            : {
                                background: "var(--surface)",
                                border: "1px solid var(--teal-border)",
                                color: "var(--teal)",
                              }
                        }
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        做对了 · 已掌握
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelfGrade(false)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition"
                        style={
                          progress?.status === "wrong"
                            ? { background: "var(--crimson)", color: "#fff" }
                            : {
                                background: "var(--surface)",
                                border: "1px solid var(--crimson-border)",
                                color: "var(--crimson)",
                              }
                        }
                      >
                        <XCircle className="h-4 w-4" />
                        做错了 · 记入错题
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ===================== EXPLANATION & REFERENCES ===================== */}
        {showSolution && (
          <div
            className="space-y-4 border-t pt-5"
            style={{ borderColor: "var(--border)" }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display flex items-center gap-2 text-[15px] font-bold text-[var(--ink)]">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ background: "var(--azure)" }}
                />
                官方解析与参考 · Explanation & References
              </h3>
              {!examMode && (
                <button
                  type="button"
                  onClick={() => setNoteOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-[12px] font-medium text-[var(--ink-secondary)] transition hover:border-[var(--azure)] hover:text-[var(--azure)]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {note ? "查看/编辑笔记" : "添加个人笔记"}
                </button>
              )}
            </div>

            {question.explanationEn.length > 0 || question.explanationZh.length > 0 ? (
              <BilingualText
                en={question.explanationEn}
                zh={question.explanationZh}
                langMode={langMode}
              />
            ) : (
              <div
                className="rounded-lg border px-3.5 py-2.5 text-[13px] text-[var(--ink-muted)]"
                style={{
                  background: "var(--surface-subtle)",
                  borderColor: "var(--border)",
                }}
              >
                原题库未附带本题文字解析，请直接对照上方标准答案图中的绿色高亮选项复习。
              </div>
            )}

            {/* Inline Explanation Images (e.g., Q#108 CLI breakdown snippets) */}
            {question.explanationImages.length > 0 && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {question.explanationImages.map((img, i) => {
                  const resolved = assetUrl(img);
                  return (
                    <div key={img + i} className="exam-figure-frame p-2">
                      <img
                        src={resolved}
                        alt={`Explanation figure ${i + 1}`}
                        loading="lazy"
                        className="mx-auto max-h-40 w-auto max-w-full cursor-zoom-in object-contain"
                        onClick={() => onZoomImage(resolved, `#${question.id} 解析配图 ${i + 1}`)}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {/* Microsoft Learn / Official References */}
            {question.references.length > 0 && (
              <div
                className="rounded-xl border p-3.5"
                style={{
                  background: "var(--surface-subtle)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="mb-2 text-[11.5px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                  官方文档参考 · References
                </div>
                <div className="flex flex-col gap-1.5">
                  {question.references.map((url) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 break-all text-[12.5px] font-medium text-[var(--azure)] hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      <span>{url}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Personal Study Notes */}
            {!examMode && noteOpen && (
              <div className="space-y-1.5">
                <label className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                  我的备考笔记（自动保存至本地）
                </label>
                <textarea
                  value={note}
                  onChange={(e) => onSaveNote(e.target.value)}
                  rows={3}
                  placeholder="记录本题易错点、口诀或 Azure 服务核心区别..."
                  className="w-full rounded-xl border p-3 text-[13.5px] text-[var(--ink)] outline-none transition focus:border-[var(--azure)]"
                  style={{
                    background: "var(--surface-subtle)",
                    borderColor: "var(--border)",
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
};
