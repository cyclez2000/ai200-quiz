import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Keyboard,
  Menu,
  Moon,
  Sun,
  X,
} from "lucide-react";
import type {
  LangMode,
  QuestionType,
  QuizDataset,
  StudyTab,
} from "./types";
import { useQuizStore } from "./store/useQuizStore";
import { QuestionCard } from "./components/QuestionCard";
import { CaseStudyDrawer } from "./components/CaseStudyDrawer";
import {
  NavigatorRail,
  type StatusFilter,
  type TypeFilter,
} from "./components/NavigatorRail";
import { MockExamView } from "./components/MockExamView";
import { OverviewDashboard } from "./components/OverviewDashboard";
import { ImageLightbox } from "./components/ImageLightbox";
import { assetUrl } from "./utils/assetUrl";

export default function App() {
  const [dataset, setDataset] = useState<QuizDataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<StudyTab>("practice");

  // Filters for Practice view
  const [domainFilter, setDomainFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [caseStudyOnlyFilter, setCaseStudyOnlyFilter] = useState<
    "fabrikam" | "proseware" | null
  >(null);
  const [searchQuery, setSearchQuery] = useState("");

  // UI drawers & modals
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [caseStudyOpen, setCaseStudyOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(
    null
  );

  const {
    state,
    recordAnswer,
    clearQuestionProgress,
    toggleBookmark,
    setNote,
    setLastQuestionId,
    setLangMode,
    setReciteMode,
    toggleTheme,
    addExamHistory,
    resetProgress,
    exportBackup,
    importBackup,
  } = useQuizStore();

  const [activeQuestionId, setActiveQuestionId] = useState<number>(
    state.lastQuestionId || 1
  );

  // Fetch quiz dataset once
  useEffect(() => {
    let cancelled = false;
    fetch(assetUrl("data/quiz-data.json"))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<QuizDataset>;
      })
      .then((data) => {
        if (!cancelled) setDataset(data);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(String(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist current question ID
  useEffect(() => {
    setLastQuestionId(activeQuestionId);
  }, [activeQuestionId, setLastQuestionId]);

  const domainMap = useMemo(
    () => new Map((dataset?.domains ?? []).map((d) => [d.id, d])),
    [dataset]
  );
  const caseMap = useMemo(
    () => new Map((dataset?.caseStudies ?? []).map((c) => [c.id, c])),
    [dataset]
  );
  const bookmarkSet = useMemo(() => new Set(state.bookmarks), [state.bookmarks]);

  const wrongCount = useMemo(
    () =>
      Object.values(state.progress).filter((p) => p.status === "wrong").length,
    [state.progress]
  );

  // Filtered question list (Practice / Mistakes share the same rock-solid navigator)
  const filteredQuestions = useMemo(() => {
    if (!dataset) return [];
    const qLower = searchQuery.trim().toLowerCase();
    return dataset.questions.filter((q) => {
      if (activeTab === "mistakes" && state.progress[q.id]?.status !== "wrong") {
        return false;
      }
      if (domainFilter !== "all" && q.domainId !== domainFilter) return false;
      if (caseStudyOnlyFilter && q.caseStudyId !== caseStudyOnlyFilter) return false;

      if (activeTab === "practice") {
        const p = state.progress[q.id];
        if (statusFilter === "unanswered" && p && p.status !== "unanswered") return false;
        if (statusFilter === "wrong" && p?.status !== "wrong") return false;
        if (statusFilter === "correct" && p?.status !== "correct") return false;
        if (statusFilter === "bookmarked" && !bookmarkSet.has(q.id)) return false;
        if (statusFilter === "noted" && !state.notes[q.id]) return false;
      }

      if (typeFilter === "casestudy") {
        if (!q.caseStudyId) return false;
      } else if (typeFilter !== "all" && q.type !== typeFilter) {
        return false;
      }

      if (qLower) {
        if (String(q.id) === qLower || `#${q.id}` === qLower) return true;
        const haystack = [
          ...q.stemEn,
          ...q.stemZh,
          ...q.options.map((o) => `${o.textEn} ${o.textZh}`),
          ...q.boxes.map((b) => `${b.valueEn} ${b.valueZh}`),
          q.sourceSet,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(qLower)) return false;
      }
      return true;
    });
  }, [
    dataset,
    activeTab,
    domainFilter,
    caseStudyOnlyFilter,
    statusFilter,
    typeFilter,
    searchQuery,
    state.progress,
    state.notes,
    bookmarkSet,
  ]);

  // Keep activeQuestionId inside filteredQuestions when filters change
  useEffect(() => {
    if (
      (activeTab === "practice" || activeTab === "mistakes") &&
      filteredQuestions.length > 0 &&
      !filteredQuestions.some((q) => q.id === activeQuestionId)
    ) {
      setActiveQuestionId(filteredQuestions[0].id);
    }
  }, [filteredQuestions, activeTab, activeQuestionId]);

  const activeIdx = filteredQuestions.findIndex((q) => q.id === activeQuestionId);
  const activeQuestion =
    activeIdx >= 0 ? filteredQuestions[activeIdx] : filteredQuestions[0] ?? null;
  const activeCaseStudy = activeQuestion?.caseStudyId
    ? caseMap.get(activeQuestion.caseStudyId) ?? null
    : null;

  // Close case study panel automatically when switching to a non-case-study question
  useEffect(() => {
    if (!activeCaseStudy) {
      setCaseStudyOpen(false);
    }
  }, [activeQuestion?.id, activeCaseStudy]);

  // Global keyboard shortcuts (Practice & Mistakes tabs)
  useEffect(() => {
    if (activeTab !== "practice" && activeTab !== "mistakes") return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      if (e.key === "ArrowLeft" && activeIdx > 0) {
        e.preventDefault();
        setActiveQuestionId(filteredQuestions[activeIdx - 1].id);
      } else if (
        e.key === "ArrowRight" &&
        activeIdx >= 0 &&
        activeIdx < filteredQuestions.length - 1
      ) {
        e.preventDefault();
        setActiveQuestionId(filteredQuestions[activeIdx + 1].id);
      } else if (e.key.toLowerCase() === "b" && activeQuestion) {
        e.preventDefault();
        toggleBookmark(activeQuestion.id);
      } else if (e.key.toLowerCase() === "c" && activeCaseStudy) {
        e.preventDefault();
        setCaseStudyOpen((v) => !v);
      } else if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        setReciteMode(!state.reciteMode);
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    activeTab,
    activeIdx,
    filteredQuestions,
    activeQuestion,
    activeCaseStudy,
    toggleBookmark,
    setReciteMode,
    state.reciteMode,
  ]);

  const handleDrillDomain = (domainId: string) => {
    setActiveTab("practice");
    setDomainFilter(domainId);
    setStatusFilter("all");
    setTypeFilter("all");
    setCaseStudyOnlyFilter(null);
    setSearchQuery("");
  };

  const handleDrillCaseStudy = (caseId: "fabrikam" | "proseware") => {
    setActiveTab("practice");
    setDomainFilter("all");
    setStatusFilter("all");
    setTypeFilter("casestudy");
    setCaseStudyOnlyFilter(caseId);
    setSearchQuery("");
    setCaseStudyOpen(true);
  };

  const handleDrillType = (type: QuestionType) => {
    setActiveTab("practice");
    setDomainFilter("all");
    setStatusFilter("all");
    setTypeFilter(type);
    setCaseStudyOnlyFilter(null);
    setSearchQuery("");
  };

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="studio-card max-w-md rounded-2xl p-6 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-[var(--crimson)]" />
          <h1 className="font-display mt-3 text-lg font-bold">题库数据加载失败</h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!dataset) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <div
            className="h-9 w-9 animate-spin rounded-full border-[3px] border-t-transparent"
            style={{ borderColor: "var(--azure)", borderTopColor: "transparent" }}
          />
          <span className="font-display text-sm font-semibold text-[var(--ink-secondary)]">
            正在载入 AI-200 174 题双语题库...
          </span>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: StudyTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: "practice", label: "刷题练习", icon: <BookOpen className="h-4 w-4" /> },
    { id: "exam", label: "模拟考试", icon: <ClipboardCheck className="h-4 w-4" /> },
    {
      id: "mistakes",
      label: "错题本",
      icon: <AlertCircle className="h-4 w-4" />,
      badge: wrongCount > 0 ? wrongCount : undefined,
    },
    { id: "overview", label: "学习总览", icon: <BarChart3 className="h-4 w-4" /> },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      {/* ==================== TOP COMMAND BAR ==================== */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          borderColor: "var(--border)",
          background: "color-mix(in srgb, var(--surface) 88%, transparent)",
        }}
      >
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-3 px-3 sm:px-5">
          {/* Left: Mobile drawer + Brand */}
          <div className="flex items-center gap-2.5">
            {(activeTab === "practice" || activeTab === "mistakes") && (
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="inline-flex rounded-lg border border-[var(--border)] p-1.5 text-[var(--ink-secondary)] lg:hidden"
                aria-label="打开题库导航"
              >
                <Menu className="h-4.5 w-4.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab("practice")}
              className="flex items-center gap-2.5 text-left"
            >
              <span
                className="font-mono-tech flex h-8 items-center justify-center rounded-lg px-2 text-[12.5px] font-bold tracking-tight text-white shadow-sm"
                style={{ background: "var(--azure)" }}
              >
                AI-200
              </span>
              <div className="hidden sm:block">
                <div className="font-display text-[14px] font-bold leading-tight text-[var(--ink)]">
                  Azure AI Cloud Solutions
                </div>
                <div className="font-mono-tech text-[10.5px] text-[var(--ink-muted)]">
                  174 题 · 中英双语考证工作台
                </div>
              </div>
            </button>
          </div>

          {/* Center: Mode Navigation */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="主导航">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    if (item.id === "practice") setCaseStudyOnlyFilter(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[13.5px] font-semibold transition"
                  style={
                    active
                      ? { background: "var(--azure-soft)", color: "var(--azure)" }
                      : { color: "var(--ink-secondary)" }
                  }
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className="font-mono-tech rounded-full px-1.5 py-0.2 text-[11px] font-bold text-white"
                      style={{ background: "var(--crimson)" }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Language Switcher, Recite Mode, Shortcuts, Theme */}
          <div className="flex items-center gap-1.5">
            {/* 3-way Language Switcher */}
            <div
              className="inline-flex rounded-lg border p-0.5 text-[11.5px] font-semibold"
              style={{
                borderColor: "var(--border)",
                background: "var(--surface-subtle)",
              }}
              role="group"
              aria-label="语言显示模式"
            >
              {(
                [
                  ["bilingual", "双语"],
                  ["en", "EN"],
                  ["zh", "中文"],
                ] as Array<[LangMode, string]>
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setLangMode(m)}
                  className="rounded-md px-2 py-1 transition"
                  style={
                    state.langMode === m
                      ? { background: "var(--azure)", color: "#ffffff" }
                      : { color: "var(--ink-secondary)" }
                  }
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Recite Mode Toggle */}
            {(activeTab === "practice" || activeTab === "mistakes") && (
              <button
                type="button"
                onClick={() => setReciteMode(!state.reciteMode)}
                className="hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-semibold transition sm:inline-flex"
                style={
                  state.reciteMode
                    ? {
                        background: "var(--teal-soft)",
                        borderColor: "var(--teal-border)",
                        color: "var(--teal)",
                      }
                    : {
                        background: "var(--surface)",
                        borderColor: "var(--border)",
                        color: "var(--ink-secondary)",
                      }
                }
                title="背题模式：直接显示答案与解析 (快捷键 R)"
              >
                <BookOpenCheck className="h-3.5 w-3.5" />
                <span>{state.reciteMode ? "背题中" : "背题"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1.5 text-[var(--ink-muted)] transition hover:text-[var(--ink)] lg:inline-flex"
              title="键盘快捷键 (?)"
            >
              <Keyboard className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1.5 text-[var(--ink-secondary)] transition hover:text-[var(--ink)]"
              title="切换明暗主题"
              aria-label="切换明暗主题"
            >
              {state.theme === "light" ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Secondary Tab Bar */}
        <div
          className="flex border-t px-2 py-1 md:hidden"
          style={{ borderColor: "var(--border)" }}
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-[12px] font-semibold"
                style={
                  active
                    ? { background: "var(--azure-soft)", color: "var(--azure)" }
                    : { color: "var(--ink-secondary)" }
                }
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className="font-mono-tech rounded-full px-1 text-[10px] text-white"
                    style={{ background: "var(--crimson)" }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* ==================== MAIN CONTENT AREA ==================== */}
      <main className="flex-1">
        {(activeTab === "practice" || activeTab === "mistakes") && (
          <div className="mx-auto flex max-w-[1600px] items-start gap-5 px-3 py-5 sm:px-5">
            {/* Desktop Left Navigator Rail */}
            <aside className="studio-card sticky top-[72px] hidden h-[calc(100vh-92px)] w-[284px] shrink-0 overflow-hidden rounded-2xl lg:block">
              <NavigatorRail
                questions={dataset.questions}
                filteredQuestions={filteredQuestions}
                domains={dataset.domains}
                activeQuestionId={activeQuestion?.id ?? 0}
                progress={state.progress}
                bookmarks={state.bookmarks}
                domainFilter={domainFilter}
                statusFilter={activeTab === "mistakes" ? "wrong" : statusFilter}
                typeFilter={typeFilter}
                searchQuery={searchQuery}
                onSelectQuestion={setActiveQuestionId}
                onDomainFilterChange={(d) => {
                  setDomainFilter(d);
                  setCaseStudyOnlyFilter(null);
                }}
                onStatusFilterChange={(f) => {
                  if (activeTab === "mistakes") setActiveTab("practice");
                  setStatusFilter(f);
                }}
                onTypeFilterChange={(t) => {
                  setTypeFilter(t);
                  if (t !== "casestudy") setCaseStudyOnlyFilter(null);
                }}
                onSearchChange={setSearchQuery}
                onShufflePick={() => {
                  if (!filteredQuestions.length) return;
                  const rand =
                    filteredQuestions[Math.floor(Math.random() * filteredQuestions.length)];
                  setActiveQuestionId(rand.id);
                }}
              />
            </aside>

            {/* Mobile Slide-Over Navigator */}
            {mobileNavOpen && (
              <div
                className="fixed inset-0 z-40 flex bg-slate-950/45 backdrop-blur-[2px] lg:hidden"
                onClick={() => setMobileNavOpen(false)}
              >
                <div
                  className="h-full w-[300px] max-w-[85vw] bg-[var(--surface)] shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <NavigatorRail
                    questions={dataset.questions}
                    filteredQuestions={filteredQuestions}
                    domains={dataset.domains}
                    activeQuestionId={activeQuestion?.id ?? 0}
                    progress={state.progress}
                    bookmarks={state.bookmarks}
                    domainFilter={domainFilter}
                    statusFilter={activeTab === "mistakes" ? "wrong" : statusFilter}
                    typeFilter={typeFilter}
                    searchQuery={searchQuery}
                    onSelectQuestion={setActiveQuestionId}
                    onDomainFilterChange={(d) => {
                      setDomainFilter(d);
                      setCaseStudyOnlyFilter(null);
                    }}
                    onStatusFilterChange={(f) => {
                      if (activeTab === "mistakes") setActiveTab("practice");
                      setStatusFilter(f);
                    }}
                    onTypeFilterChange={(t) => {
                      setTypeFilter(t);
                      if (t !== "casestudy") setCaseStudyOnlyFilter(null);
                    }}
                    onSearchChange={setSearchQuery}
                    onShufflePick={() => {
                      if (!filteredQuestions.length) return;
                      const rand =
                        filteredQuestions[
                          Math.floor(Math.random() * filteredQuestions.length)
                        ];
                      setActiveQuestionId(rand.id);
                      setMobileNavOpen(false);
                    }}
                    onCloseMobile={() => setMobileNavOpen(false)}
                  />
                </div>
              </div>
            )}

            {/* Center Stage */}
            <div className="min-w-0 flex-1 space-y-4">
              {/* Active Filter Banner (e.g. Mistakes mode or Case Study focus) */}
              {(activeTab === "mistakes" || caseStudyOnlyFilter) && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-[13px]"
                  style={{
                    background:
                      activeTab === "mistakes"
                        ? "var(--crimson-soft)"
                        : "var(--azure-soft)",
                    borderColor:
                      activeTab === "mistakes"
                        ? "var(--crimson-border)"
                        : "var(--azure-border)",
                  }}
                >
                  <span className="font-semibold text-[var(--ink)]">
                    {activeTab === "mistakes"
                      ? `错题本专攻模式 · 当前待复习 ${filteredQuestions.length} 题（答对后将自动移出错题本）`
                      : `案例专题筛选：${
                          caseStudyOnlyFilter === "fabrikam"
                            ? "Fabrikam Inc."
                            : "Proseware Inc."
                        }（共 ${filteredQuestions.length} 题）`}
                  </span>
                  {caseStudyOnlyFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setCaseStudyOnlyFilter(null);
                        setTypeFilter("all");
                      }}
                      className="text-xs font-semibold text-[var(--azure)] hover:underline"
                    >
                      清除案例筛选
                    </button>
                  )}
                </div>
              )}

              {activeQuestion ? (
                <>
                  <QuestionCard
                    question={activeQuestion}
                    domain={domainMap.get(activeQuestion.domainId)}
                    caseStudy={activeCaseStudy}
                    langMode={state.langMode}
                    reciteMode={state.reciteMode}
                    progress={state.progress[activeQuestion.id]}
                    bookmarked={bookmarkSet.has(activeQuestion.id)}
                    note={state.notes[activeQuestion.id] ?? ""}
                    caseStudyOpen={caseStudyOpen}
                    onToggleCaseStudy={
                      activeCaseStudy ? () => setCaseStudyOpen((v) => !v) : undefined
                    }
                    onToggleBookmark={() => toggleBookmark(activeQuestion.id)}
                    onSaveNote={(val) => setNote(activeQuestion.id, val)}
                    onSubmitAnswer={(ok, sel) => recordAnswer(activeQuestion.id, ok, sel)}
                    onResetQuestion={() => clearQuestionProgress(activeQuestion.id)}
                    onZoomImage={(src, caption) => setLightbox({ src, caption })}
                  />

                  {/* Bottom Prev / Next Bar */}
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      disabled={activeIdx <= 0}
                      onClick={() =>
                        activeIdx > 0 &&
                        setActiveQuestionId(filteredQuestions[activeIdx - 1].id)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ink)] transition hover:border-[var(--azure)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      上一题
                    </button>

                    <span className="font-mono-tech text-[12.5px] text-[var(--ink-muted)]">
                      {activeIdx + 1} / {filteredQuestions.length}
                    </span>

                    <button
                      type="button"
                      disabled={activeIdx < 0 || activeIdx >= filteredQuestions.length - 1}
                      onClick={() =>
                        activeIdx < filteredQuestions.length - 1 &&
                        setActiveQuestionId(filteredQuestions[activeIdx + 1].id)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                      style={{ background: "var(--azure)" }}
                    >
                      下一题
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="studio-card flex flex-col items-center justify-center rounded-2xl px-6 py-16 text-center">
                  <BookOpen className="h-10 w-10 text-[var(--azure)] opacity-60" />
                  <h2 className="font-display mt-3 text-lg font-bold text-[var(--ink)]">
                    {activeTab === "mistakes"
                      ? "太棒了！当前错题本为空"
                      : "当前筛选条件下没有匹配的题目"}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--ink-muted)]">
                    {activeTab === "mistakes"
                      ? "做错的单选/多选题或自评为错误的 Hotspot/DragDrop 题会自动收录在这里。"
                      : "请清空搜索词或切换领域、状态与题型筛选条件。"}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("practice");
                      setDomainFilter("all");
                      setStatusFilter("all");
                      setTypeFilter("all");
                      setCaseStudyOnlyFilter(null);
                      setSearchQuery("");
                    }}
                    className="mt-4 rounded-xl px-4 py-2 text-sm font-semibold text-white"
                    style={{ background: "var(--azure)" }}
                  >
                    查看全部 174 题
                  </button>
                </div>
              )}
            </div>

            {/* Right Split-Screen Case Study Reader (XL desktop inline / <XL slide-over) */}
            {activeCaseStudy && caseStudyOpen && (
              <>
                <div className="hidden 2xl:block">
                  <CaseStudyDrawer
                    caseStudy={activeCaseStudy}
                    open={caseStudyOpen}
                    langMode={state.langMode}
                    onClose={() => setCaseStudyOpen(false)}
                    variant="inline"
                  />
                </div>
                <div className="2xl:hidden">
                  <CaseStudyDrawer
                    caseStudy={activeCaseStudy}
                    open={caseStudyOpen}
                    langMode={state.langMode}
                    onClose={() => setCaseStudyOpen(false)}
                    variant="overlay"
                  />
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "exam" && (
          <MockExamView
            questions={dataset.questions}
            domains={dataset.domains}
            caseStudies={dataset.caseStudies}
            langMode={state.langMode}
            progress={state.progress}
            bookmarks={state.bookmarks}
            notes={state.notes}
            examHistory={state.examHistory}
            onRecordAnswer={recordAnswer}
            onAddExamHistory={addExamHistory}
            onToggleBookmark={toggleBookmark}
            onSaveNote={setNote}
            onZoomImage={(src, caption) => setLightbox({ src, caption })}
            onJumpToMistakes={(ids) => {
              setActiveTab("mistakes");
              if (ids.length) setActiveQuestionId(ids[0]);
            }}
          />
        )}

        {activeTab === "overview" && (
          <OverviewDashboard
            questions={dataset.questions}
            domains={dataset.domains}
            caseStudies={dataset.caseStudies}
            progress={state.progress}
            bookmarks={state.bookmarks}
            notes={state.notes}
            examHistory={state.examHistory}
            onDrillDomain={handleDrillDomain}
            onDrillCaseStudy={handleDrillCaseStudy}
            onDrillType={handleDrillType}
            onExportBackup={exportBackup}
            onImportBackup={importBackup}
            onResetProgress={resetProgress}
          />
        )}
      </main>

      {/* Lightbox for Exam Screenshots */}
      <ImageLightbox
        src={lightbox?.src ?? null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />

      {/* Keyboard Shortcuts Cheat-sheet Modal */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="studio-card w-full max-w-md rounded-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--border)" }}>
              <h3 className="font-display text-base font-bold text-[var(--ink)]">
                高效刷题键盘快捷键
              </h3>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="rounded-lg p-1 text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2.5 text-[13.5px]">
              {[
                ["A – F 或 1 – 6", "选择单选题 / 勾选多选题选项"],
                ["Enter", "提交多选题答案 / 展开热点与拖放标准答案图"],
                ["← / →", "切换上一题 / 下一题"],
                ["B", "收藏 / 取消收藏当前题"],
                ["C", "展开 / 收起案例研究背景（Testlet 题）"],
                ["R", "开启 / 关闭背题模式（直出答案与解析）"],
                ["ESC", "关闭大图放大镜弹窗"],
              ].map(([key, desc]) => (
                <div key={key} className="flex items-center justify-between gap-4">
                  <span className="text-[var(--ink-secondary)]">{desc}</span>
                  <kbd
                    className="font-mono-tech shrink-0 rounded-md border px-2 py-0.5 text-[11.5px] font-semibold"
                    style={{
                      background: "var(--surface-subtle)",
                      borderColor: "var(--border-strong)",
                      color: "var(--ink)",
                    }}
                  >
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
