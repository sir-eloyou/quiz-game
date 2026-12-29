export const studentSections = {
  shop: "Hero Shop",
  collection: "My Collection",
  progress: "My Progress",
} as const;
export type StudentSection = keyof typeof studentSections;
export const sectionKeys = Object.keys(studentSections) as StudentSection[];
