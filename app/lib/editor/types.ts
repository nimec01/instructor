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

export interface WizardItem {
  name: string;
  optional: boolean;
}

export interface WizardState {
  name: string;
  type: string;
  tags: string;
  tools: WizardItem[];
  estimated_duration: string;
  steps: WizardStep[];
  ingredients: WizardItem[];
}

export type EditorMode = 'wizard' | 'yaml';

export type EditorSaveResult
  = | { ok: true; data: { id: string } }
    | { ok: false; error: { code: string } };
