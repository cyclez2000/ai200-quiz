import React, { useRef, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  Building2,
  CheckCircle2,
  CloudDownload,
  Download,
  FileText,
  Layers,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import type {
  CaseStudy,
  Domain,
  ExamHistoryItem,
  Question,
  QuestionProgress,
  QuestionType,
} from "../types";
import { assetUrl } from "../utils/assetUrl";

interface OverviewDashboardProps {
  questions: Question[];
  domains: Domain[];
  caseStudies: CaseStudy[];
  progress: Record<number, QuestionProgress>;
  bookmarks: number[];
  notes: Record<number, string>;
  examHistory: ExamHistoryItem[];
  onDrillDomain: (domainId: string) => void;
  onDrillCaseStudy: (caseId: "fabrikam" | "proseware") => void;
  onDrillType: (type: QuestionType) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<boolean>;
  onResetProgress: () => void;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  questions,
  domains,
  caseStudies,
  progress,
  bookmarks,
  notes,
  examHistory,
  onDrillDomain,
  onDrillCaseStudy,
  onDrillType,
  onExportBackup,
  onImportBackup,
  onResetProgress,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [cachingState, setCachingState] = useState<{
    running: boolean;
    done: number;
    total: number;
    finished: boolean;
  }>({ running: false, done: 0, total: 0, finished: false });

  const handleCacheAllOffline = async () => {
    if (typeof caches === "undefined") {
      setToast("当前浏览器环境不支持 Cache API 离线缓存。");
      window.setTimeout(() => setToast(null), 3500);
      return;
    }
    const urlSet = new Set<string>([
      assetUrl(""),
      assetUrl("index.html"),
      assetUrl("favicon.svg"),
      assetUrl("manifest.webmanifest"),
      assetUrl("data/quiz-data.json"),
    ]);
    for (const q of questions) {
      q.stemImages.forEach((u) => urlSet.add(assetUrl(u)));
      q.promptImages.forEach((u) => urlSet.add(assetUrl(u)));
      q.answerImages.forEach((u) => urlSet.add(assetUrl(u)));
      q.explanationImages.forEach((u) => urlSet.add(assetUrl(u)));
      q.options.forEach((o) => {
        if (o.image) urlSet.add(assetUrl(o.image));
      });
    }
    const urls = Array.from(urlSet);
    setCachingState({ running: true, done: 0, total: urls.length, finished: false });

    try {
      const cache = await caches.open("ai200-quiz-offline-v2");
      let completed = 0;
      const concurrency = 6;
      let cursor = 0;

      const worker = async () => {
        while (cursor < urls.length) {
          const u = urls[cursor++];
          try {
            const existing = await cache.match(u);
            if (!existing) {
              const res = await fetch(u);
              if (res.ok) await cache.put(u, res);
            }
          } catch {
            // Skip single failures without aborting batch
          }
          completed += 1;
          if (completed % 4 === 0 || completed === urls.length) {
            setCachingState({
              running: completed < urls.length,
              done: completed,
              total: urls.length,
              finished: completed === urls.length,
            });
          }
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => worker()));
      setToast(`已完成全套题库与 ${urls.length} 个资源离线缓存，后续断网/直连均可秒开！`);
      window.setTimeout(() => setToast(null), 4500);
    } catch {
      setCachingState((s) => ({ ...s, running: false }));
      setToast("离线缓存过程遇到网络中断，可重新点击继续增量缓存。");
      window.setTimeout(() => setToast(null), 4000);
    }
  };

  const total = questions.length;
  const correct = questions.filter((q) => progress[q.id]?.status === "correct").length;
  const wrong = questions.filter((q) => progress[q.id]?.status === "wrong").length;
  const answered = correct + wrong;
  const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;
  const projectedScore = answered > 0 ? Math.round((correct / answered) * 1000) : 0;
  const noteCount = Object.keys(notes).length;

  const typeMeta: Array<{ id: QuestionType; label: string; sub: string }> = [
    { id: "single", label: "单选题 Single Choice", sub: "1 项正确" },
    { id: "multi", label: "多选题 Multi-Select", sub: "2–3 项正确" },
    { id: "hotspot", label: "HOTSPOT 热点题", sub: "原图 + 答案对照" },
    { id: "dragdrop", label: "DRAG DROP 拖放题", sub: "顺序/映射对照" },
  ];

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const ok = await onImportBackup(f);
    setToast(ok ? "备份导入成功，进度已恢复。" : "导入失败：JSON 格式不正确。");
    window.setTimeout(() => setToast(null), 3500);
    e.target.value = "";
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {toast && (
        <div
          className="rounded-xl border px-4 py-3 text-sm font-medium"
          style={{
            background: "var(--azure-soft)",
            borderColor: "var(--azure-border)",
            color: "var(--azure)",
          }}
        >
          {toast}
        </div>
      )}

      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        <div className="studio-card rounded-2xl p-5 sm:col-span-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[12px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                AI-200 备考完成度
              </div>
              <div className="font-mono-tech mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-bold text-[var(--ink)]">
                  {Math.round((correct / Math.max(1, total)) * 100)}%
                </span>
                <span className="text-[13px] text-[var(--ink-muted)]">
                  已掌握 {correct} / {total} 题
                </span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11.5px] font-medium text-[var(--ink-muted)]">
                当前预估分
              </div>
              <div
                className="font-mono-tech mt-0.5 text-2xl font-bold"
                style={{
                  color:
                    answered === 0
                      ? "var(--ink-muted)"
                      : projectedScore >= 700
                      ? "var(--teal)"
                      : "var(--amber)",
                }}
              >
                {answered > 0 ? projectedScore : "—"}
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">及格线 700</div>
            </div>
          </div>
          <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-[var(--border)]">
            <div
              style={{
                width: `${(correct / Math.max(1, total)) * 100}%`,
                background: "var(--teal)",
              }}
            />
            <div
              style={{
                width: `${(wrong / Math.max(1, total)) * 100}%`,
                background: "var(--crimson)",
              }}
            />
          </div>
        </div>

        <div className="studio-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--teal)]">
            <CheckCircle2 className="h-4 w-4" />
            已答正确率
          </div>
          <div className="font-mono-tech mt-2 text-2xl font-bold text-[var(--ink)]">
            {answered > 0 ? `${accuracy}%` : "—"}
          </div>
          <div className="mt-1 text-[12px] text-[var(--ink-muted)]">
            累计已做 {answered} 题
          </div>
        </div>

        <div className="studio-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--crimson)]">
            <XCircle className="h-4 w-4" />
            待歼灭错题
          </div>
          <div className="font-mono-tech mt-2 text-2xl font-bold text-[var(--ink)]">
            {wrong}
          </div>
          <div className="mt-1 text-[12px] text-[var(--ink-muted)]">
            未做剩余 {total - answered} 题
          </div>
        </div>

        <div className="studio-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--amber)]">
            <Bookmark className="h-4 w-4" />
            收藏 & 笔记
          </div>
          <div className="font-mono-tech mt-2 text-2xl font-bold text-[var(--ink)]">
            {bookmarks.length}
            <span className="mx-1.5 text-base font-normal text-[var(--ink-muted)]">/</span>
            {noteCount}
          </div>
          <div className="mt-1 flex items-center gap-1 text-[12px] text-[var(--ink-muted)]">
            <FileText className="h-3 w-3" />
            本地自动持久化
          </div>
        </div>
      </div>

      {/* 4 Official AI-200 Domains */}
      <div className="studio-card rounded-2xl p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              四大官方考纲领域掌握度 · AI-200 Exam Domains
            </h2>
            <p className="text-[13px] text-[var(--ink-muted)]">
              点击任意领域卡片，直接进入该领域的专项刷题视图
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {domains.map((d) => {
            const domQs = questions.filter((q) => q.domainId === d.id);
            const domOk = domQs.filter((q) => progress[q.id]?.status === "correct").length;
            const domWrong = domQs.filter((q) => progress[q.id]?.status === "wrong").length;
            const pct = Math.round((domOk / Math.max(1, domQs.length)) * 100);
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => onDrillDomain(d.id)}
                className="group rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 text-left transition hover:border-[var(--azure)] hover:bg-[var(--surface)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="font-mono-tech text-[11px] font-bold uppercase text-[var(--azure)]">
                      Domain {d.order} · {d.questionCount} 题
                    </span>
                    <h3 className="mt-0.5 text-[15px] font-bold text-[var(--ink)]">
                      {d.titleZh}
                    </h3>
                    <p className="truncate text-[12px] text-[var(--ink-muted)]">{d.titleEn}</p>
                  </div>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[var(--ink-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--azure)]" />
                </div>

                <div className="mt-3.5 flex h-2 overflow-hidden rounded-full bg-[var(--border)]">
                  <div
                    style={{
                      width: `${(domOk / Math.max(1, domQs.length)) * 100}%`,
                      background: "var(--teal)",
                    }}
                  />
                  <div
                    style={{
                      width: `${(domWrong / Math.max(1, domQs.length)) * 100}%`,
                      background: "var(--crimson)",
                    }}
                  />
                </div>
                <div className="font-mono-tech mt-2 flex items-center justify-between text-[11.5px] text-[var(--ink-muted)]">
                  <span>掌握 {pct}% ({domOk}/{domQs.length})</span>
                  {domWrong > 0 && (
                    <span className="text-[var(--crimson)]">{domWrong} 道错题</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Case Studies + Question Type Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Case Studies */}
        <div className="studio-card rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <Building2 className="h-4.5 w-4.5 text-[var(--azure)]" />
            <h2 className="font-display text-base font-bold text-[var(--ink)]">
              案例研究专题 · Case Studies (20 题)
            </h2>
          </div>
          <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
            题库包含 2 个贯穿四大领域的完整企业级架构案例，刷题时支持一键同屏对照案例需求。
          </p>
          <div className="mt-4 space-y-3">
            {caseStudies.map((cs) => {
              const csQs = questions.filter((q) => q.caseStudyId === cs.id);
              const csOk = csQs.filter((q) => progress[q.id]?.status === "correct").length;
              return (
                <button
                  key={cs.id}
                  type="button"
                  onClick={() => onDrillCaseStudy(cs.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 text-left transition hover:border-[var(--azure)]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-[15px] font-bold text-[var(--ink)]">
                        {cs.nameEn}
                      </span>
                      <span className="font-mono-tech rounded bg-[var(--azure-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--azure)]">
                        {csOk}/{csQs.length} 掌握
                      </span>
                    </div>
                    <p className="mt-1 text-[12.5px] text-[var(--ink-secondary)]">
                      {cs.subtitleZh}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[var(--azure)]" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Question Type Breakdown */}
        <div className="studio-card rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <Layers className="h-4.5 w-4.5 text-[var(--azure)]" />
            <h2 className="font-display text-base font-bold text-[var(--ink)]">
              按题型分布 · Question Types
            </h2>
          </div>
          <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
            覆盖全部 174 题，热点与拖放题均内置高清原图、答案对比图及 Box 答案速览。
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {typeMeta.map((tm) => {
              const tQs = questions.filter((q) => q.type === tm.id);
              const tOk = tQs.filter((q) => progress[q.id]?.status === "correct").length;
              return (
                <button
                  key={tm.id}
                  type="button"
                  onClick={() => onDrillType(tm.id)}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-left transition hover:border-[var(--azure)]"
                >
                  <div className="text-[13px] font-bold text-[var(--ink)]">{tm.label}</div>
                  <div className="mt-0.5 text-[11.5px] text-[var(--ink-muted)]">{tm.sub}</div>
                  <div className="font-mono-tech mt-2.5 flex items-baseline justify-between">
                    <span className="text-lg font-bold text-[var(--azure)]">{tQs.length}</span>
                    <span className="text-[11.5px] text-[var(--teal)]">已掌握 {tOk}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Backup & Data Management */}
      <div className="studio-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div>
          <h3 className="font-display text-sm font-bold text-[var(--ink)]">
            学习数据备份与同步（零后端隐私存储）
          </h3>
          <p className="mt-0.5 text-[12.5px] text-[var(--ink-muted)]">
            所有做题记录、错题本、收藏、个人笔记与模考历史（{examHistory.length} 次）均保存在浏览器本地，支持随时导出 JSON 在手机与电脑间迁移。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={cachingState.running}
            onClick={handleCacheAllOffline}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13px] font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
            style={{ background: "var(--azure)" }}
          >
            <CloudDownload className="h-4 w-4" />
            {cachingState.running
              ? `缓存中 ${cachingState.done}/${cachingState.total}...`
              : cachingState.finished
              ? "✓ 已离线缓存全套题图"
              : "一键离线缓存全题库 (约7MB)"}
          </button>

          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-[13px] font-semibold text-[var(--ink)] hover:border-[var(--azure)] hover:text-[var(--azure)]"
          >
            <Download className="h-4 w-4" />
            导出进度 JSON
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-[13px] font-semibold text-[var(--ink)] hover:border-[var(--azure)] hover:text-[var(--azure)]"
          >
            <Upload className="h-4 w-4" />
            导入备份
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={handleFile}
          />

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--crimson-border)] bg-[var(--crimson-soft)] px-3.5 py-2 text-[13px] font-semibold text-[var(--crimson)]"
            >
              <Trash2 className="h-4 w-4" />
              重置进度
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onResetProgress();
                  setConfirmReset(false);
                  setToast("已清空全部做题进度。");
                  window.setTimeout(() => setToast(null), 3000);
                }}
                className="rounded-xl bg-[var(--crimson)] px-3 py-2 text-[12.5px] font-semibold text-white"
              >
                确认清空
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-xl border border-[var(--border)] px-3 py-2 text-[12.5px] text-[var(--ink-secondary)]"
              >
                取消
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
