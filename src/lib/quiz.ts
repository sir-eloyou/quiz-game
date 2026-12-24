export const TIME_LIMIT_OPTIONS = [10, 15, 20, 30, 45, 60] as const;
export const DEFAULT_TIME_LIMIT = 20;
export const MIN_TIME_LIMIT = 5;
export const MAX_TIME_LIMIT = 120;
export const MAX_QUESTIONS = 50;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 4;

export type OptionDraft = {
  key: string;
  text: string;
};

export type QuestionDraft = {
  key: string;
  text: string;
  timeLimit: number;
  options: OptionDraft[];
  correctIndex: number;
};

export type QuizDraft = {
  id: string | null;
  title: string;
  questions: QuestionDraft[];
};

/** Shape sent to the server action / database function. */
export type SaveQuizInput = {
  quizId: string | null;
  title: string;
  questions: {
    text: string;
    timeLimit: number;
    options: { text: string; isCorrect: boolean }[];
  }[];
};

let keyCounter = 0;
export function makeKey(prefix = "k"): string {
  keyCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${keyCounter}`;
}

export function newOption(text = ""): OptionDraft {
  return { key: makeKey("o"), text };
}

export function newQuestion(): QuestionDraft {
  return {
    key: makeKey("q"),
    text: "",
    timeLimit: DEFAULT_TIME_LIMIT,
    options: [newOption(), newOption(), newOption(), newOption()],
    correctIndex: 0,
  };
}

/**
 * New questions start with four empty slots so the four answer colors show up
 * right away. Empty options at the end are dropped on save, as long as at
 * least two real options remain.
 */
export function normalizeQuestions(questions: QuestionDraft[]): SaveQuizInput["questions"] {
  return questions.map((q) => {
    const opts = q.options;
    let end = opts.length;
    while (end > MIN_OPTIONS && opts[end - 1].text.trim() === "") end -= 1;
    const kept = opts.slice(0, end);
    let correct = q.correctIndex;
    if (correct >= kept.length) correct = 0;
    return {
      text: q.text.trim(),
      timeLimit: q.timeLimit,
      options: kept.map((o, i) => ({ text: o.text.trim(), isCorrect: i === correct })),
    };
  });
}

export type DraftErrors = {
  title: string | null;
  questions: Record<string, string>;
  form: string | null;
};

export function validateDraft(draft: QuizDraft): DraftErrors {
  const errors: DraftErrors = { title: null, questions: {}, form: null };
  const title = draft.title.trim();
  if (title.length === 0) errors.title = "Add a title for your quiz.";
  else if (title.length > 100) errors.title = "Keep the title under 100 characters.";

  if (draft.questions.length === 0) {
    errors.form = "Add at least one question before you save.";
  }
  if (draft.questions.length > MAX_QUESTIONS) {
    errors.form = `A quiz can have at most ${MAX_QUESTIONS} questions.`;
  }

  for (const q of draft.questions) {
    const trimmed = q.text.trim();
    if (trimmed.length === 0) {
      errors.questions[q.key] = "Type the question text.";
      continue;
    }
    if (trimmed.length > 300) {
      errors.questions[q.key] = "Keep the question under 300 characters.";
      continue;
    }
    if (!Number.isInteger(q.timeLimit) || q.timeLimit < MIN_TIME_LIMIT || q.timeLimit > MAX_TIME_LIMIT) {
      errors.questions[q.key] = `Time limit must be ${MIN_TIME_LIMIT} to ${MAX_TIME_LIMIT} seconds.`;
      continue;
    }
    if (q.options.length < MIN_OPTIONS || q.options.length > MAX_OPTIONS) {
      errors.questions[q.key] = "Each question needs 2 to 4 answers.";
      continue;
    }
    const opts = q.options;
    let end = opts.length;
    while (end > MIN_OPTIONS && opts[end - 1].text.trim() === "") end -= 1;
    if (end < MIN_OPTIONS) {
      errors.questions[q.key] = "Each question needs at least 2 answers.";
      continue;
    }
    if (q.correctIndex >= end) {
      errors.questions[q.key] = "Mark one answer as correct.";
      continue;
    }
    if (opts.slice(0, end).some((o) => o.text.trim().length === 0)) {
      errors.questions[q.key] = "Every answer needs text.";
      continue;
    }
    if (opts.slice(0, end).some((o) => o.text.trim().length > 150)) {
      errors.questions[q.key] = "Keep each answer under 150 characters.";
      continue;
    }
  }

  return errors;
}

export function hasErrors(errors: DraftErrors): boolean {
  return errors.title !== null || errors.form !== null || Object.keys(errors.questions).length > 0;
}

/** Validate the raw payload on the server. Returns an error message or null. */
export function validateSaveInput(input: SaveQuizInput): string | null {
  if (typeof input.title !== "string" || input.title.trim().length === 0) return "Add a title for your quiz.";
  if (input.title.trim().length > 100) return "Keep the title under 100 characters.";
  if (!Array.isArray(input.questions)) return "Questions are missing.";
  if (input.questions.length > MAX_QUESTIONS) return `A quiz can have at most ${MAX_QUESTIONS} questions.`;
  for (const [i, q] of input.questions.entries()) {
    const n = i + 1;
    if (typeof q.text !== "string" || q.text.trim().length === 0) return `Question ${n} needs text.`;
    if (q.text.trim().length > 300) return `Question ${n} is too long.`;
    if (!Number.isInteger(q.timeLimit) || q.timeLimit < MIN_TIME_LIMIT || q.timeLimit > MAX_TIME_LIMIT) {
      return `Question ${n} has an invalid time limit.`;
    }
    if (!Array.isArray(q.options) || q.options.length < MIN_OPTIONS || q.options.length > MAX_OPTIONS) {
      return `Question ${n} needs 2 to 4 answers.`;
    }
    if (q.options.some((o) => typeof o.text !== "string" || o.text.trim().length === 0)) {
      return `Every answer in question ${n} needs text.`;
    }
    if (q.options.some((o) => o.text.trim().length > 150)) return `An answer in question ${n} is too long.`;
    const correct = q.options.filter((o) => o.isCorrect === true).length;
    if (correct !== 1) return `Mark one correct answer in question ${n}.`;
  }
  return null;
}
