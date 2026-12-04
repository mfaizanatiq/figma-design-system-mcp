/** Canonical H2 section titles in required order for a published component spec. */
export const REQUIRED_SECTIONS = [
  'Purpose',
  'Anatomy',
  'Variants and props',
  'States',
  'Token bindings',
  'Content rules',
  'Accessibility',
  'Code mapping',
  'Acceptance criteria',
] as const;

export type RequiredSection = (typeof REQUIRED_SECTIONS)[number];

export const FRONT_MATTER_FIELDS = [
  'library',
  'component',
  'componentVersion',
  'specRevision',
  'updated',
  'status',
  'category',
  'summary',
] as const;

export type SpecStatus = 'draft' | 'review' | 'published';

export interface SpecFrontMatter {
  library: string;
  component: string;
  componentVersion: string;
  specRevision: number;
  updated: string;
  status: SpecStatus;
  category: string;
  summary: string;
  figmaFile?: string;
  figmaNode?: string;
  variants?: number;
  sourceOfTruth?: string;
  [key: string]: string | number | undefined;
}

export const OPEN_MARKERS = [
  'TODO',
  'TBD',
  'not read',
  'assumed',
  'probably',
  'FIXME',
] as const;
