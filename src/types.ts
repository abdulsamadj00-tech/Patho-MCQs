export interface MCQ {
  topic: string;
  difficulty: "Easy" | "Normal" | "Hard" | "Harder";
  source: string;
  question: string;
  options: string[];
  correct: number;
  exp: string;
  book: string;
  subtopic: string;
}

export type AppMode = "timed" | "tutor";

export interface QuizState {
  blockSize: number | "all" | "custom";
  customSize: number;
  mode: AppMode;
  timerMinutes: number;
  selectedTopics: string[];
  selectedDiffs: string[];
  selectedSources: string[];
}

export interface SessionResult {
  correct: number;
  total: number;
  bestStreak: number;
  topicPerformance: Record<string, { correct: number; total: number }>;
  timestamp: number;
  earnedBadges: BadgeType[];
  xpGained: number;
}

export interface BadgeType {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
}
