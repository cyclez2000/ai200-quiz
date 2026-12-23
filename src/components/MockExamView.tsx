import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Play,
  RotateCcw,
  Target,
  XCircle,
} from "lucide-react";
import type {
  CaseStudy,
  Domain,
  ExamHistoryItem,
  LangMode,
  Question,
  QuestionProgress,
} from "../types";
import { QuestionCard } from "./QuestionCard";
import { CaseStudyDrawer } from "./CaseStudyDrawer";

interface MockExamViewProps {
  questions: Question[];
  domains: Domain[];
  caseStudies: CaseStudy[];
  langMode: LangMode;
  progress: Record<number, QuestionProgress>;
  bookmarks: number[];
  notes: Record<number, string>;
  examHistory: ExamHistoryItem[];
  onRecordAnswer: (questionId: number, isCorrect: boolean, selected?: string[]) => void;
  onAddExamHistory: (item: ExamHistoryItem) => void;
  onToggleBookmark: (id: number) => void;
  onSaveNote: (id: number, note: string) => void;
  onZoomImage: (src: string, caption: string) => void;
  onJumpToMistakes: (ids: number[]) => void;
}

interface ActiveExam {
  label: string;
  questionIds: number[];
  durationSec: number;
  startedAt: number;
  answers: Record<number, string[]>;
  selfGrades: Record<number, boolean>;
  flagged: number[];
  submitted: boolean;
  elapsedSec: number;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export const MockExamView: React.FC<MockExamViewProps> = ({
  questions,
  domains,
  caseStudies,
  langMode,
  progress,
  bookmarks,
  notes,
  examHistory,
  onRecordAnswer,
  onAddExamHistory,
  onToggleBookmark,
  onSaveNote,
  onZoomImage,
  onJumpToMistakes,
}) => {
  const [exam, setExam] = useState<ActiveExam | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const [caseOpen, setCaseOpen] = useState(false);
  const [onlyMcq, setOnlyMcq] = useState(false);

  const questionMap = useMemo(
    () => new Map(questions.map((q) => [q.id, q])),
    [questions]
  );
  const domainMap = useMemo(
    () => new Map(domains.map((d) => [d.id, d])),
    [domains]
  );
  const caseMap = useMemo(
    () => new Map(caseStudies.map((c) => [c.id, c])),
    [caseStudies]
  );

  // Countdown tick
  useEffect(() => {
    if (!exam || exam.submitted) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [exam?.startedAt, exam?.submitted]);

  // Auto-submit when timer hits 0
  useEffect(() => {
    if (exam && !exam.submitted && remainingSec === 0 && exam.durationSec > 0) {
      finalizeExam();
    }
  }, [remainingSec]);

  const startExam = (label: string, pool: Question[], count: number, durationMin: number) => {
    const filtered = onlyMcq
      ? pool.filter((q) => q.type === "single" || q.type === "multi")
      : pool;
    const picked = shuffle(filtered)
      .slice(0, Math.min(count, filtered.length))
      .map((q) => q.id);
    if (!picked.length) return;
    setExam({
      label: onlyMcq ? `${label} (仅客观选择题)` : label,
      questionIds: picked,
      durationSec: durationMin * 60,
      startedAt: Date.now(),
      answers: {},
      selfGrades: {},
      flagged: [],
      submitted: false,
      elapsedSec: 0,
    });
    setCurrentIndex(0);
    setRemainingSec(durationMin * 60);
    setCaseOpen(false);
  };

  const startWeightedStandard = () => {
    const pool = onlyMcq
      ? questions.filter((q) => q.type === "single" || q.type === "multi")
      : questions;
    const target = Math.min(50, pool.length);
    const picked: number[] = [];
    for (const d of domains) {
      const domQs = shuffle(pool.filter((q) => q.domainId === d.id));
      const share = Math.max(1, Math.round((domQs.length / pool.length) * target));
      picked.push(...domQs.slice(0, share).map((q) => q.id));
    }
    const unique = Array.from(new Set(picked)).slice(0, target);
    setExam({
      label: onlyMcq ? "AI-200 标准模拟考 (客观题)" : "AI-200 全真模拟考 (50题)",
      questionIds: unique,
      durationSec: 100 * 60,
      startedAt: Date.now(),
      answers: {},
      selfGrades: {},
      flagged: [],
      submitted: false,
      elapsedSec: 0,
    });
    setCurrentIndex(0);
    setRemainingSec(100 * 60);
    setCaseOpen(false);
  };

  const evaluateQuestion = (q: Question, activeExam: ActiveExam): boolean => {
    if (q.type === "single" || q.type === "multi") {
      const sel = [...(activeExam.answers[q.id] ?? [])].sort().join("");
      const ans = [...q.correctAnswers].sort().join("");
      return sel.length > 0 && sel === ans;
    }
    if (typeof activeExam.selfGrades[q.id] === "boolean") {
      return activeExam.selfGrades[q.id];
    }
    return false;
  };

  const finalizeExam = () => {
    if (!exam || exam.submitted) return;
    const elapsedSec = Math.round((Date.now() - exam.startedAt) / 1000);
    const domainBreakdown: Record<string, { correct: number; total: number }> = {};
    const wrongIds: number[] = [];
    let correctCount = 0;

    for (const qid of exam.questionIds) {
      const q = questionMap.get(qid);
      if (!q) continue;
      domainBreakdown[q.domainId] ??= { correct: 0, total: 0 };
      domainBreakdown[q.domainId].total += 1;
      const isMcq = q.type === "single" || q.type === "multi";
      const ok = evaluateQuestion(q, exam);
      if (ok) {
        correctCount += 1;
        domainBreakdown[q.domainId].correct += 1;
      } else {
        wrongIds.push(qid);
      }
      if (isMcq) {
        onRecordAnswer(qid, ok, exam.answers[qid] ?? []);
      }
    }

    const scaledScore = Math.round((correctCount / Math.max(1, exam.questionIds.length)) * 1000);
    onAddExamHistory({
      id: `exam-${Date.now()}`,
      completedAt: Date.now(),
      label: exam.label,
      totalQuestions: exam.questionIds.length,
      correctCount,
      scaledScore,
      durationSeconds: elapsedSec,
      domainBreakdown,
      wrongQuestionIds: wrongIds,
    });

    setExam((prev) => (prev ? { ...prev, submitted: true, elapsedSec } : prev));
    setCurrentIndex(0);
  };

  const handleReviewSelfGrade = (qid: number, ok: boolean) => {
    setExam((prev) =>
      prev ? { ...prev, selfGrades: { ...prev.selfGrades, [qid]: ok } } : prev
    );
    onRecordAnswer(qid, ok, [ok ? "SELF_OK" : "SELF_WRONG"]);
  };

  // ==================== LAUNCHER VIEW ====================
  if (!exam) {
    const wrongPool = questions.filter((q) => progress[q.id]?.status === "wrong");
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <div className="studio-card rounded-2xl p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold"
                style={{
                  background: "var(--azure-soft)",
                  color: "var(--azure)",
                }}
              >
                <Target className="h-3.5 w-3.5" />
                Microsoft AI-200 Certification Simulator
              </div>
              <h1 className="font-display mt-3 text-2xl font-bold text-[var(--ink)]">
                全真模拟考场 · Mock Exam Studio
              </h1>
              <p className="mt-1.5 max-w-2xl text-[14px] text-[var(--ink-secondary)]">
                按真实 Microsoft 认证考试计分标准（满分 1000 分，≥700 分通过），支持倒计时、题目标记、案例背景同屏查阅，交卷后生成四大领域能力报告并自动归档错题。
              </p>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={onlyMcq}
                onChange={(e) => setOnlyMcq(e.target.checked)}
                className="h-4 w-4 accent-[var(--azure)]"
              />
              <span>仅抽选客观单选/多选题（自动判分，共 85 题）</span>
            </label>
          </div>

          {/* Preset Cards */}
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded-xl border-[1.5px] border-[var(--azure-border)] bg-[var(--azure-soft)]/50 p-5">
              <div>
                <div className="font-mono-tech text-[12px] font-bold uppercase text-[var(--azure)]">
                  Recommended · 推荐
                </div>
                <h3 className="font-display mt-1 text-lg font-bold text-[var(--ink)]">
                  标准模拟考
                </h3>
                <p className="mt-1 text-[13px] text-[var(--ink-secondary)]">
                  按四大考纲权重抽取 50 题，限时 100 分钟，还原考场节奏。
                </p>
              </div>
              <button
                type="button"
                onClick={startWeightedStandard}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
                style={{ background: "var(--azure)" }}
              >
                <Play className="h-4 w-4" />
                开始 50 题模拟考
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-5">
              <div>
                <div className="font-mono-tech text-[12px] font-bold uppercase text-[var(--teal)]">
                  Quick Sprint · 快速
                </div>
                <h3 className="font-display mt-1 text-lg font-bold text-[var(--ink)]">
                  每日冲刺测验
                </h3>
                <p className="mt-1 text-[13px] text-[var(--ink-secondary)]">
                  随机抽取 20 题，限时 35 分钟，适合碎片时间检验盲区。
                </p>
              </div>
              <button
                type="button"
                onClick={() => startExam("AI-200 每日冲刺测验 (20题)", questions, 20, 35)}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ink)] transition hover:border-[var(--azure)] hover:text-[var(--azure)]"
              >
                <Play className="h-4 w-4" />
                开始 20 题冲刺
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-5">
              <div>
                <div className="font-mono-tech text-[12px] font-bold uppercase text-[var(--crimson)]">
                  Remediation · 歼灭错题
                </div>
                <h3 className="font-display mt-1 text-lg font-bold text-[var(--ink)]">
                  错题强化重考
                </h3>
                <p className="mt-1 text-[13px] text-[var(--ink-secondary)]">
                  当前错题本共 <strong className="font-mono-tech text-[var(--ink)]">{wrongPool.length}</strong> 题，针对薄弱点集中重测。
                </p>
              </div>
              <button
                type="button"
                disabled={wrongPool.length === 0}
                onClick={() =>
                  startExam(
                    `AI-200 错题强化重考 (${wrongPool.length}题)`,
                    wrongPool,
                    wrongPool.length,
                    Math.max(15, wrongPool.length * 2)
                  )
                }
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ink)] transition hover:border-[var(--crimson)] hover:text-[var(--crimson)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RotateCcw className="h-4 w-4" />
                {wrongPool.length > 0 ? `重考 ${wrongPool.length} 道错题` : "暂无错题"}
              </button>
            </div>
          </div>

          {/* Domain-specific quick exams */}
          <div className="mt-6 border-t pt-5" style={{ borderColor: "var(--border)" }}>
            <h3 className="text-[13px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              按考纲领域专项模拟
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {domains.map((d) => {
                const domQs = questions.filter((q) => q.domainId === d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() =>
                      startExam(
                        `Domain ${d.order} 专项测验 · ${d.shortZh}`,
                        domQs,
                        Math.min(25, domQs.length),
                        40
                      )
                    }
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left transition hover:border-[var(--azure)]"
                  >
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold text-[var(--ink)]">
                        D{d.order} · {d.titleZh}
                      </div>
                      <div className="mt-0.5 text-[12px] leading-snug text-[var(--ink-muted)]">
                        {d.titleEn}
                      </div>
                    </div>
                    <span className="font-mono-tech shrink-0 rounded-md bg-[var(--surface-subtle)] px-2 py-1 text-[11.5px] font-semibold text-[var(--azure)]">
                      抽测 {Math.min(25, domQs.length)}题
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Recent Exam History */}
        {examHistory.length > 0 && (
          <div className="studio-card rounded-2xl p-6">
            <h2 className="font-display text-base font-bold text-[var(--ink)]">
              历史模考成绩记录 ({examHistory.length})
            </h2>
            <div className="mt-3 divide-y" style={{ borderColor: "var(--border)" }}>
              {examHistory.slice(0, 8).map((h) => {
                const passed = h.scaledScore >= 700;
                return (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px]"
                  >
                    <div>
                      <div className="font-semibold text-[var(--ink)]">{h.label}</div>
                      <div className="text-[12px] text-[var(--ink-muted)]">
                        {new Date(h.completedAt).toLocaleString()} · 用时{" "}
                        {formatTimer(h.durationSeconds)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-tech text-[12.5px] text-[var(--ink-secondary)]">
                        {h.correctCount}/{h.totalQuestions} 题
                      </span>
                      <span
                        className="font-mono-tech rounded-lg px-2.5 py-1 text-[13px] font-bold"
                        style={
                          passed
                            ? { background: "var(--teal-soft)", color: "var(--teal)" }
                            : { background: "var(--crimson-soft)", color: "var(--crimson)" }
                        }
                      >
                        {h.scaledScore} / 1000 · {passed ? "PASS" : "FAIL"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== ACTIVE OR REVIEW EXAM VIEW ====================
  const activeQId = exam.questionIds[currentIndex];
  const activeQ = questionMap.get(activeQId)!;
  const activeCase = activeQ.caseStudyId ? caseMap.get(activeQ.caseStudyId) ?? null : null;
  const isFlagged = exam.flagged.includes(activeQId);

  const answeredCount = exam.questionIds.filter(
    (id) => (exam.answers[id]?.length ?? 0) > 0
  ).length;

  // Live score breakdown when submitted
  const liveCorrectCount = exam.submitted
    ? exam.questionIds.filter((id) => {
        const q = questionMap.get(id);
        return q ? evaluateQuestion(q, exam) : false;
      }).length
    : 0;
  const liveScore = Math.round(
    (liveCorrectCount / Math.max(1, exam.questionIds.length)) * 1000
  );
  const livePassed = liveScore >= 700;
  const ungradedNonMcq = exam.submitted
    ? exam.questionIds.filter((id) => {
        const q = questionMap.get(id);
        return (
          q &&
          q.type !== "single" &&
          q.type !== "multi" &&
          typeof exam.selfGrades[id] !== "boolean"
        );
      })
    : [];

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-5 sm:px-6">
      {/* Exam Control Strip */}
      <div className="studio-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="font-display text-sm font-bold text-[var(--ink)]">
            {exam.label}
          </span>
          <span className="font-mono-tech rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-[12px] text-[var(--ink-secondary)]">
            第 {currentIndex + 1} / {exam.questionIds.length} 题
          </span>
          {!exam.submitted && (
            <span className="font-mono-tech hidden text-[12px] text-[var(--ink-muted)] sm:inline">
              已答 {answeredCount}/{exam.questionIds.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!exam.submitted ? (
            <>
              <div
                className="font-mono-tech inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-bold"
                style={
                  remainingSec < 600
                    ? {
                        background: "var(--crimson-soft)",
                        borderColor: "var(--crimson-border)",
                        color: "var(--crimson)",
                      }
                    : {
                        background: "var(--surface-subtle)",
                        borderColor: "var(--border)",
                        color: "var(--ink)",
                      }
                }
              >
                <Clock className="h-4 w-4" />
                {formatTimer(remainingSec)}
              </div>

              <button
                type="button"
                onClick={() =>
                  setExam((prev) =>
                    prev
                      ? {
                          ...prev,
                          flagged: prev.flagged.includes(activeQId)
                            ? prev.flagged.filter((x) => x !== activeQId)
                            : [...prev.flagged, activeQId],
                        }
                      : prev
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition"
                style={
                  isFlagged
                    ? {
                        background: "var(--amber-soft)",
                        borderColor: "var(--amber-border)",
                        color: "var(--amber)",
                      }
                    : {
                        background: "var(--surface)",
                        borderColor: "var(--border)",
                        color: "var(--ink-secondary)",
                      }
                }
              >
                <Flag className="h-3.5 w-3.5" />
                {isFlagged ? "已标疑" : "标疑"}
              </button>

              <button
                type="button"
                onClick={finalizeExam}
                className="rounded-lg px-4 py-1.5 text-sm font-semibold text-white transition hover:brightness-110"
                style={{ background: "var(--azure)" }}
              >
                交卷评分
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setExam(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-1.5 text-sm font-semibold text-[var(--ink)] hover:border-[var(--azure)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              返回模考大厅
            </button>
          )}
        </div>
      </div>

      {/* Score Report Banner (after submit) */}
      {exam.submitted && (
        <div className="studio-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                className="flex h-16 w-16 items-center justify-center rounded-2xl"
                style={
                  livePassed
                    ? { background: "var(--teal-soft)", color: "var(--teal)" }
                    : { background: "var(--crimson-soft)", color: "var(--crimson)" }
                }
              >
                <Award className="h-8 w-8" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech text-3xl font-bold text-[var(--ink)]">
                    {liveScore}
                  </span>
                  <span className="font-mono-tech text-sm text-[var(--ink-muted)]">/ 1000</span>
                  <span
                    className="rounded-md px-2 py-0.5 text-xs font-bold uppercase"
                    style={
                      livePassed
                        ? { background: "var(--teal)", color: "#fff" }
                        : { background: "var(--crimson)", color: "#fff" }
                    }
                  >
                    {livePassed ? "PASSED · 通过" : "NOT PASSED · 未达 700"}
                  </span>
                </div>
                <div className="mt-1 text-[13px] text-[var(--ink-secondary)]">
                  答对 <strong>{liveCorrectCount}</strong> / {exam.questionIds.length} 题 · 用时{" "}
                  <span className="font-mono-tech">{formatTimer(exam.elapsedSec)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {ungradedNonMcq.length > 0 && (
                <div
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium"
                  style={{
                    background: "var(--amber-soft)",
                    borderColor: "var(--amber-border)",
                    color: "var(--amber)",
                  }}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  还有 {ungradedNonMcq.length} 道热点/拖放题待对照答案图自评
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  const wrongIds = exam.questionIds.filter((id) => {
                    const q = questionMap.get(id);
                    return q ? !evaluateQuestion(q, exam) : false;
                  });
                  if (wrongIds.length) onJumpToMistakes(wrongIds);
                }}
                className="rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--ink)] hover:border-[var(--azure)] hover:text-[var(--azure)]"
              >
                去错题本复盘 →
              </button>
            </div>
          </div>

          {/* Domain Bars */}
          <div className="mt-4 grid grid-cols-1 gap-3 border-t pt-4 sm:grid-cols-2 lg:grid-cols-4" style={{ borderColor: "var(--border)" }}>
            {domains.map((d) => {
              const qsInDom = exam.questionIds.filter(
                (id) => questionMap.get(id)?.domainId === d.id
              );
              if (!qsInDom.length) return null;
              const okCnt = qsInDom.filter((id) => {
                const q = questionMap.get(id);
                return q ? evaluateQuestion(q, exam) : false;
              }).length;
              const pct = Math.round((okCnt / qsInDom.length) * 100);
              return (
                <div key={d.id} className="space-y-1">
                  <div className="flex justify-between text-[12px]">
                    <span className="truncate font-medium text-[var(--ink-secondary)]">
                      D{d.order} · {d.shortZh}
                    </span>
                    <span className="font-mono-tech font-bold text-[var(--ink)]">
                      {okCnt}/{qsInDom.length} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--border)]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        background: pct >= 70 ? "var(--teal)" : "var(--crimson)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Question Palette Strip */}
      <div className="studio-card flex flex-wrap gap-1.5 rounded-2xl p-3">
        {exam.questionIds.map((qid, idx) => {
          const q = questionMap.get(qid)!;
          const isCurrent = idx === currentIndex;
          const hasAns = (exam.answers[qid]?.length ?? 0) > 0;
          const flagged = exam.flagged.includes(qid);
          let bg = "var(--surface)";
          let color = "var(--ink-secondary)";
          let border = "var(--border)";

          if (exam.submitted) {
            const ok = evaluateQuestion(q, exam);
            const isPendingSelf =
              q.type !== "single" &&
              q.type !== "multi" &&
              typeof exam.selfGrades[qid] !== "boolean";
            if (isPendingSelf) {
              bg = "var(--amber-soft)";
              color = "var(--amber)";
              border = "var(--amber-border)";
            } else if (ok) {
              bg = "var(--teal-soft)";
              color = "var(--teal)";
              border = "var(--teal-border)";
            } else {
              bg = "var(--crimson-soft)";
              color = "var(--crimson)";
              border = "var(--crimson-border)";
            }
          } else if (hasAns) {
            bg = "var(--azure-soft)";
            color = "var(--azure)";
            border = "var(--azure-border)";
          }

          if (isCurrent) {
            bg = "var(--azure)";
            color = "#fff";
            border = "var(--azure)";
          }

          return (
            <button
              key={qid}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              className="font-mono-tech relative flex h-8 w-9 items-center justify-center rounded-lg border text-[12px] font-semibold transition"
              style={{ background: bg, color, borderColor: border }}
            >
              {idx + 1}
              {flagged && (
                <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-amber-400" />
              )}
            </button>
          );
        })}
      </div>

      {/* Main Question + optional split Case Study */}
      <div className="flex items-start gap-5">
        <div className="min-w-0 flex-1 space-y-4">
          <QuestionCard
            question={activeQ}
            domain={domainMap.get(activeQ.domainId)}
            caseStudy={activeCase}
            langMode={langMode}
            examMode
            examSubmitted={exam.submitted}
            examSelected={exam.answers[activeQId] ?? []}
            bookmarked={bookmarks.includes(activeQId)}
            note={notes[activeQId] ?? ""}
            caseStudyOpen={caseOpen}
            onToggleCaseStudy={activeCase ? () => setCaseOpen((v) => !v) : undefined}
            onToggleBookmark={() => onToggleBookmark(activeQId)}
            onSaveNote={(val) => onSaveNote(activeQId, val)}
            onSubmitAnswer={(ok, sel) => onRecordAnswer(activeQId, ok, sel)}
            onExamSelectChange={(sel) =>
              setExam((prev) =>
                prev ? { ...prev, answers: { ...prev.answers, [activeQId]: sel } } : prev
              )
            }
            onZoomImage={onZoomImage}
          />

          {/* Self-grading bar during Exam Review for Hotspot/DragDrop */}
          {exam.submitted && activeQ.type !== "single" && activeQ.type !== "multi" && (
            <div className="studio-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5">
              <span className="text-[13.5px] font-semibold text-[var(--ink)]">
                核对上方标准答案图后，为本题打分（实时更新总分）：
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleReviewSelfGrade(activeQId, true)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-semibold transition"
                  style={
                    exam.selfGrades[activeQId] === true
                      ? { background: "var(--teal)", color: "#fff" }
                      : {
                          background: "var(--surface-subtle)",
                          border: "1px solid var(--teal-border)",
                          color: "var(--teal)",
                        }
                  }
                >
                  <CheckCircle2 className="h-4 w-4" />
                  计为答对
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewSelfGrade(activeQId, false)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-semibold transition"
                  style={
                    exam.selfGrades[activeQId] === false
                      ? { background: "var(--crimson)", color: "#fff" }
                      : {
                          background: "var(--surface-subtle)",
                          border: "1px solid var(--crimson-border)",
                          color: "var(--crimson)",
                        }
                  }
                >
                  <XCircle className="h-4 w-4" />
                  计为答错
                </button>
              </div>
            </div>
          )}

          {/* Prev / Next Navigation */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ink)] transition hover:border-[var(--azure)] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              上一题
            </button>
            <button
              type="button"
              disabled={currentIndex === exam.questionIds.length - 1}
              onClick={() =>
                setCurrentIndex((i) => Math.min(exam.questionIds.length - 1, i + 1))
              }
              className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-40"
              style={{ background: "var(--azure)" }}
            >
              下一题
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Desktop inline Case Study */}
        {activeCase && caseOpen && (
          <>
            <div className="hidden xl:block">
              <CaseStudyDrawer
                caseStudy={activeCase}
                open={caseOpen}
                langMode={langMode}
                onClose={() => setCaseOpen(false)}
                variant="inline"
              />
            </div>
            <div className="xl:hidden">
              <CaseStudyDrawer
                caseStudy={activeCase}
                open={caseOpen}
                langMode={langMode}
                onClose={() => setCaseOpen(false)}
                variant="overlay"
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};
