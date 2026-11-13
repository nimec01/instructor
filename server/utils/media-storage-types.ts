export interface MediaStorage {
  createUploadUrl: (objectKey: string, contentType: string) => Promise<string>;
  getObjectInfo: (objectKey: string) => Promise<{ size: number }>;
  readObjectPrefix: (objectKey: string, length: number) => Promise<Uint8Array>;
  createReadUrl: (objectKey: string, contentType: string) => Promise<string>;
  deleteObject: (objectKey: string) => Promise<void>;
  copyObject: (sourceKey: string, targetKey: string) => Promise<void>;
}
