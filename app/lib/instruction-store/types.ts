export interface InstructionRecord {
  id: string;
  ownerId?: string | null;
  yaml: string;
  name: string;
  type?: string | null;
  tags?: string[] | null;
  stepCount: number;
  estimatedDuration?: string | null;
  // Dates arrive as strings once serialized over the wire (Nuxt SSR payload);
  // nothing on the client reads these, so accept either representation.
  createdAt: Date | string;
  updatedAt: Date | string;
}
