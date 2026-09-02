export interface WizardStep {
  id: string;
  text: string;
  duration: string;
  image: string;
  video: string;
  instruction: string;
  sync_end: boolean;
  group: string;
  optional: boolean;
}

export interface WizardState {
  id: string;
  name: string;
  type: string;
  tags: string;
  tools: string;
  estimated_duration: string;
  steps: WizardStep[];
  ingredients: string;
  media: Record<string, { image?: string; video?: string }>;
}

export type EditorMode = 'wizard' | 'yaml';

export type EditorSaveResult
  = | { ok: true; data: { id: string } }
    | { ok: false; error: { code: string } };
