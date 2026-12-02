export type GapStatus = "untested" | "mastered" | "omission" | "misconception" | "surface";

export interface DocumentRecord {
  id: string;
  title: string;
  sourceType: "pdf" | "text" | "sample";
  chunkCount: number;
  createdAt: string;
}

export interface ChunkRecord {
  id: string;
  documentId: string;
  chunkIndex: number;
  pageNumber: number;
  sectionTitle: string;
  content: string;
  tokenEstimate: number;
  embedding: number[];
}

export type SrsIntervalDays = 1 | 3 | 7 | 14;
export type SrsState = "new" | "remembered" | "forgotten";

export interface ConceptNode {
  id: string;
  documentId: string;
  title: string;
  summary: string;
  difficulty: "foundational" | "intermediate" | "advanced";
  relatedChunkIds: string[];
  prerequisites?: string[];
  diagnosticPrompt: string;
  status: GapStatus;
  masteryScore: number; // 0 to 100
  attemptsCount: number;
  lastFeedback?: string;
  lastMisconceptions?: string[];
  lastMissingPoints?: string[];
  lastCitations?: CitationSnippet[];
  srsIntervalDays?: SrsIntervalDays;
  nextReviewAt?: string;
  srsState?: SrsState;
  rememberedCount?: number;
  forgottenCount?: number;
  updatedAt: string;
}

export interface CitationSnippet {
  chunkId: string;
  pageNumber: number;
  sectionTitle: string;
  excerpt: string;
  similarity: number;
  bm25Score?: number;
  fusedScore?: number;
}

export interface RagConfidence {
  score: number; // 0 to 100
  level: "high" | "medium" | "low";
  reason: string;
}

export interface EvaluationResult {
  conceptId: string;
  status: Exclude<GapStatus, "untested">;
  masteryScore: number;
  summaryFeedback: string;
  strengths: string[];
  missingPoints: string[];
  misconceptions: string[];
  followUpQuestion: string;
  citations: CitationSnippet[];
  retrievalTelemetry: {
    queryUsed: string;
    topChunksCount: number;
    hybridUsed: boolean;
    topSimilarity: number;
    confidence?: RagConfidence;
  };
}

export interface DocumentOverview {
  document: DocumentRecord;
  concepts: ConceptNode[];
  stats: {
    totalConcepts: number;
    mastered: number;
    omission: number;
    misconception: number;
    surface: number;
    untested: number;
    averageMastery: number;
  };
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  conceptTitle: string;
  difficulty?: "foundational" | "intermediate" | "advanced";
  pageNumber: number;
  sectionTitle: string;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  hint: string;
  conceptTitle: string;
  pageNumber: number;
  sectionTitle: string;
}

export interface StudyPlanDay {
  day: string;
  focusConcept: string;
  priority: "high" | "medium" | "maintenance";
  durationMinutes: number;
  recommendedMode: "Feynman Diagnostic" | "Flashcards" | "Quiz & Mock Exam" | "Socratic Tutor";
  tasks: string[];
}

export interface PdfChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: CitationSnippet[];
  confidence?: RagConfidence;
}

export interface SyllabusCoverageItem {
  topic: string;
  status: "covered" | "partial" | "missing";
  coverageScore: number;
  matchedPage?: number;
  matchedSection?: string;
  note: string;
}

export interface SyllabusCoverageReport {
  overallCoveragePercent: number;
  summary: string;
  items: SyllabusCoverageItem[];
}

export interface ExamStrategyReport {
  readinessVerdict: string;
  targetScoreGain: string;
  topFocusTopics: {
    conceptTitle: string;
    whyItMatters: string;
    action: string;
  }[];
  mistakeAvoidanceRules: string[];
  examDayTimePlan: string[];
}
