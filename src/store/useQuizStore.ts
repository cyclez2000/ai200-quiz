import { useCallback, useEffect, useState } from "react";
import type { ExamHistoryItem, LangMode, ThemeMode, UserState } from "../types";

const STORAGE_KEY = "ai200_quiz_studio_v1";

const DEFAULT_STATE: UserState = {
  progress: {},
  bookmarks: [],
  notes: {},
  examHistory: [],
  lastQuestionId: 1,
  langMode: "bilingual",
  reciteMode: false,
  theme: "light",
};

function loadInitialState(): UserState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<UserState>;
    return {
      ...DEFAULT_STATE,
      ...parsed,
      progress: parsed.progress ?? {},
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      notes: parsed.notes ?? {},
      examHistory: Array.isArray(parsed.examHistory) ? parsed.examHistory : [],
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function useQuizStore() {
  const [state, setState] = useState<UserState>(loadInitialState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [state]);

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
  }, [state.theme]);

  const recordAnswer = useCallback(
    (questionId: number, isCorrect: boolean, selectedOptions?: string[]) => {
      setState((prev) => {
        const existing = prev.progress[questionId];
        return {
          ...prev,
          lastQuestionId: questionId,
          progress: {
            ...prev.progress,
            [questionId]: {
              status: isCorrect ? "correct" : "wrong",
              selectedOptions,
              attempts: (existing?.attempts ?? 0) + 1,
              wrongCount: (existing?.wrongCount ?? 0) + (isCorrect ? 0 : 1),
              lastAnsweredAt: Date.now(),
            },
          },
        };
      });
    },
    []
  );

  const clearQuestionProgress = useCallback((questionId: number) => {
    setState((prev) => {
      const nextProgress = { ...prev.progress };
      delete nextProgress[questionId];
      return { ...prev, progress: nextProgress };
    });
  }, []);

  const toggleBookmark = useCallback((questionId: number) => {
    setState((prev) => {
      const exists = prev.bookmarks.includes(questionId);
      return {
        ...prev,
        bookmarks: exists
          ? prev.bookmarks.filter((id) => id !== questionId)
          : [...prev.bookmarks, questionId].sort((a, b) => a - b),
      };
    });
  }, []);

  const setNote = useCallback((questionId: number, note: string) => {
    setState((prev) => {
      const nextNotes = { ...prev.notes };
      if (!note.trim()) {
        delete nextNotes[questionId];
      } else {
        nextNotes[questionId] = note;
      }
      return { ...prev, notes: nextNotes };
    });
  }, []);

  const setLastQuestionId = useCallback((questionId: number) => {
    setState((prev) =>
      prev.lastQuestionId === questionId ? prev : { ...prev, lastQuestionId: questionId }
    );
  }, []);

  const setLangMode = useCallback((langMode: LangMode) => {
    setState((prev) => ({ ...prev, langMode }));
  }, []);

  const setReciteMode = useCallback((reciteMode: boolean) => {
    setState((prev) => ({ ...prev, reciteMode }));
  }, []);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      theme: (prev.theme === "light" ? "dark" : "light") as ThemeMode,
    }));
  }, []);

  const addExamHistory = useCallback((item: ExamHistoryItem) => {
    setState((prev) => ({
      ...prev,
      examHistory: [item, ...prev.examHistory].slice(0, 30),
    }));
  }, []);

  const resetProgress = useCallback(() => {
    setState((prev) => ({
      ...DEFAULT_STATE,
      langMode: prev.langMode,
      theme: prev.theme,
    }));
  }, []);

  const exportBackup = useCallback(() => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ai200-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [state]);

  const importBackup = useCallback(async (file: File): Promise<boolean> => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<UserState>;
      if (!parsed || typeof parsed !== "object" || !parsed.progress) {
        return false;
      }
      setState({
        ...DEFAULT_STATE,
        ...parsed,
        progress: parsed.progress ?? {},
        bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
        notes: parsed.notes ?? {},
        examHistory: Array.isArray(parsed.examHistory) ? parsed.examHistory : [],
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  return {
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
  };
}
