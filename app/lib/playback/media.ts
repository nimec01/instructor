export function mediaReferenceKey(instructionId: string, assetId: string): string {
  return `${instructionId}:${assetId}`;
}
