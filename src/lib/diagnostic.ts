import type { DiagnosticInput, StudyMethodType } from "./validation";

export interface AcademicCitation {
  authors: string;
  year: number;
  title: string;
  finding: string;
  doiOrUrl: string;
}

export interface DiagnosticRecommendation {
  primaryMethod: string;
  primaryMethodKey: StudyMethodType;
  secondaryMethod: string;
  secondaryMethodKey: StudyMethodType;
  rationale: string;
  cadence: string;
  citations: AcademicCitation[];
}

const retrieval: AcademicCitation = {
  authors: "Roediger & Karpicke",
  year: 2006,
  title: "Test-Enhanced Learning: Taking Memory Tests Improves Long-Term Retention",
  finding: "Retrieval practice improved delayed retention compared with repeated study.",
  doiOrUrl: "https://doi.org/10.1111/j.1467-9280.2006.01693.x",
};
const spacing: AcademicCitation = {
  authors: "Cepeda et al.",
  year: 2006,
  title: "Distributed Practice in Verbal Recall Tasks: A Review and Quantitative Synthesis",
  finding: "Spacing study sessions improves later recall.",
  doiOrUrl: "https://doi.org/10.1037/0033-2909.132.3.354",
};
const interleaving: AcademicCitation = {
  authors: "Rohrer & Taylor",
  year: 2007,
  title: "The Shuffling of Mathematics Problems Improves Learning",
  finding: "Mixed mathematics practice improved delayed test performance.",
  doiOrUrl: "https://doi.org/10.1007/s11251-007-9015-8",
};
const explanation: AcademicCitation = {
  authors: "Chi et al.",
  year: 1994,
  title: "Eliciting Self-Explanations Improves Understanding",
  finding: "Prompting learners to explain material improved understanding.",
  doiOrUrl: "https://doi.org/10.1207/s15516709cog1803_3",
};

export function evaluateDiagnostic(input: DiagnosticInput): DiagnosticRecommendation {
  const { domain, materialType, daysUntilExam, familiarity, dailyMinutes } = input;
  const recallMinutes = Math.floor(dailyMinutes * (familiarity === "reviewing" ? 0.75 : 0.6));
  const feedbackMinutes = dailyMinutes - recallMinutes;
  if (materialType === "problem_solving") {
    return {
      primaryMethod: "Interleaved Practice",
      primaryMethodKey: "active_recall",
      secondaryMethod: "Feynman Self-Explanation",
      secondaryMethodKey: "self_explanation",
      rationale: "Mix problem types to practice choosing the right technique. Explain each step from memory to uncover gaps in your reasoning.",
      cadence: `Spend ${recallMinutes} minutes daily solving mixed problems and ${feedbackMinutes} minutes explaining and checking your steps.`,
      citations: [interleaving, explanation, retrieval],
    };
  }
  const scores: Record<StudyMethodType, number> = {
    blurting: (materialType === "concepts_prose" ? 4 : 0) + (daysUntilExam <= 2 ? 3 : 0)
      + (domain === "humanities" ? 1 : 0) + (familiarity === "reviewing" ? 1 : 0),
    self_explanation: materialType === "concepts_prose" && daysUntilExam > 2 ? 7 : 0,
    flashcards: (materialType === "facts_terms" ? 5 : 0) + (daysUntilExam >= 3 ? 4 : 0)
      + (domain === "languages" || domain === "medicine_law" ? 1 : 0),
    active_recall: 2 + (familiarity === "beginner" ? 1 : 0) + (dailyMinutes < 15 ? 1 : 0),
  };
  const primary = daysUntilExam <= 2 && materialType === "concepts_prose"
    ? "blurting"
    : daysUntilExam >= 3 && materialType === "facts_terms"
      ? "flashcards"
      : (Object.keys(scores) as StudyMethodType[]).sort((left, right) => scores[right] - scores[left])[0];

  if (primary === "self_explanation") return {
    primaryMethod: "Self-Explanation", primaryMethodKey: primary,
    secondaryMethod: "Active Recall", secondaryMethodKey: "active_recall",
    rationale: "Explain the concept in your own words, then check the explanation against your notes.",
    cadence: `Spend ${recallMinutes} minutes explaining and ${feedbackMinutes} minutes checking and retrieving details.`,
    citations: [explanation, retrieval],
  };
  if (primary === "flashcards") {
    return {
      primaryMethod: "FSRS Spaced Repetition",
      primaryMethodKey: primary,
      secondaryMethod: "Active Recall",
      secondaryMethodKey: "active_recall",
      rationale: "Use retrieval to learn individual facts and terms. Space repeated reviews when the exam timeline allows.",
      cadence: `Spend ${recallMinutes} minutes on due cards daily and ${feedbackMinutes} minutes recalling how the facts connect.`,
      citations: [spacing, retrieval],
    };
  }
  return {
    primaryMethod: primary === "blurting" ? "Blurting" : "Active Recall",
    primaryMethodKey: primary,
    secondaryMethod: primary === "blurting" ? "Active Recall" : "Blurting",
    secondaryMethodKey: primary === "blurting" ? "active_recall" : "blurting",
    rationale: "Recall the topic with your notes closed, then check the source and use short questions to revisit gaps.",
    cadence: `Spend ${recallMinutes} minutes recalling from memory and ${feedbackMinutes} minutes checking and retrying gaps each day.`,
    citations: [retrieval],
  };
}
