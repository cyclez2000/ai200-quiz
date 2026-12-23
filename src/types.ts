export type LangMode = "bilingual" | "en" | "zh";
export type QuestionType = "single" | "multi" | "hotspot" | "dragdrop";
export type StudyTab = "practice" | "exam" | "mistakes" | "overview";
export type ThemeMode = "light" | "dark";

export interface Domain {
  id: string;
  order: number;
  titleEn: string;
  titleZh: string;
  shortEn: string;
  shortZh: string;
  questionCount: number;
}

export interface CaseStudySection {
  id: string;
  titleEn: string;
  titleZh: string;
  paragraphsEn: string[];
  paragraphsZh: string[];
}

export interface CaseStudy {
  id: "fabrikam" | "proseware";
  nameEn: string;
  nameZh: string;
  subtitleEn: string;
  subtitleZh: string;
  sections: CaseStudySection[];
}

export interface OptionItem {
  key: string;
  textEn: string;
  textZh: string;
  image?: string;
}

export interface BoxAnswer {
  label: string;
  valueEn: string;
  valueZh: string;
}

export interface Question {
  id: number;
  domainId: string;
  sourceSet: string;
  sourceNum: number;
  caseStudyId: "fabrikam" | "proseware" | null;
  type: QuestionType;
  selectCount: number;
  page: number;
  stemEn: string[];
  stemZh: string[];
  stemImages: string[];
  options: OptionItem[];
  correctAnswers: string[];
  promptImages: string[];
  answerImages: string[];
  boxes: BoxAnswer[];
  explanationEn: string[];
  explanationZh: string[];
  explanationImages: string[];
  references: string[];
}

export interface QuizDataset {
  meta: {
    examCode: string;
    titleEn: string;
    titleZh: string;
    totalQuestions: number;
  };
  domains: Domain[];
  caseStudies: CaseStudy[];
  questions: Question[];
}

export interface QuestionProgress {
  status: "unanswered" | "correct" | "wrong";
  selectedOptions?: string[];
  attempts: number;
  wrongCount: number;
  lastAnsweredAt: number;
}

export interface ExamHistoryItem {
  id: string;
  completedAt: number;
  label: string;
  totalQuestions: number;
  correctCount: number;
  scaledScore: number; // 0..1000, pass >= 700
  durationSeconds: number;
  domainBreakdown: Record<string, { correct: number; total: number }>;
  wrongQuestionIds: number[];
}

export interface UserState {
  progress: Record<number, QuestionProgress>;
  bookmarks: number[];
  notes: Record<number, string>;
  examHistory: ExamHistoryItem[];
  lastQuestionId: number;
  langMode: LangMode;
  reciteMode: boolean;
  theme: ThemeMode;
}
