export enum ParasiteCategory {
  Protozoa = "Protozoa",
  Trematodes = "Trematodes",
  Cestodes = "Cestodes",
  Nematodes = "Nematodes",
  Arthropods = "Arthropods",
  Other = "Other"
}

export const CATEGORY_LABELS: Record<ParasiteCategory, string> = {
  [ParasiteCategory.Protozoa]: "原蟲",
  [ParasiteCategory.Trematodes]: "吸蟲",
  [ParasiteCategory.Cestodes]: "絛蟲",
  [ParasiteCategory.Nematodes]: "線蟲",
  [ParasiteCategory.Arthropods]: "節肢動物",
  [ParasiteCategory.Other]: "其他"
};

export interface Question {
  id: string;
  imageUrl: string;
  answer: string;
  category: string;
  note?: string;
  createdAt: any;
  updatedAt: any;
}

export interface ExamSession {
  questions: Question[];
  userAnswers: Record<string, string>;
  currentIndex: number;
  isFinished: boolean;
  startTime: number;
}

export interface ExamResult {
  id: string;
  userId: string;
  questions?: Question[];
  gradedResults?: Record<string, boolean>;
  score: number;
  categoryScores: Record<string, { correct: number; total: number }>;
  timestamp: any;
}
