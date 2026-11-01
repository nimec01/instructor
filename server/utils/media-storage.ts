import type { S3ClientConfig } from '@aws-sdk/client-s3';
import type { H3Event } from 'h3';
import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface MediaStorage {
  createUploadUrl: (objectKey: string, contentType: string) => Promise<string>;
  getObjectInfo: (objectKey: string) => Promise<{ size: number }>;
  readObjectPrefix: (objectKey: string, length: number) => Promise<Uint8Array>;
  createReadUrl: (objectKey: string, contentType: string) => Promise<string>;
  deleteObject: (objectKey: string) => Promise<void>;
  copyObject: (sourceKey: string, targetKey: string) => Promise<void>;
}

interface StorageConfig {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
}

class S3MediaStorage implements MediaStorage {
  private readonly client: S3Client;

  constructor(private readonly config: StorageConfig) {
    const clientConfig: S3ClientConfig = {
      endpoint: config.endpoint,
      region: config.region,
      forcePathStyle: config.forcePathStyle,
      // S3ninja reports whole-object checksums for ranged reads.
      responseChecksumValidation: 'WHEN_REQUIRED',
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    };
    this.client = new S3Client(clientConfig);
  }

  createUploadUrl(objectKey: string, contentType: string): Promise<string> {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: objectKey,
        ContentType: contentType,
      }),
      { expiresIn: 600 },
    );
  }

  async getObjectInfo(objectKey: string): Promise<{ size: number }> {
    const result = await this.client.send(new HeadObjectCommand({
      Bucket: this.config.bucket,
      Key: objectKey,
    }));
    if (typeof result.ContentLength !== 'number')
      throw new TypeError('Storage did not return an object size');
    return { size: result.ContentLength };
  }

  async readObjectPrefix(objectKey: string, length: number): Promise<Uint8Array> {
    const result = await this.client.send(new GetObjectCommand({
      Bucket: this.config.bucket,
      Key: objectKey,
      Range: `bytes=0-${length - 1}`,
    }));
    if (!result.Body)
      throw new TypeError('Storage returned an empty object body');
    return result.Body.transformToByteArray();
  }

  createReadUrl(objectKey: string, contentType: string): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.config.bucket,
        Key: objectKey,
        ResponseContentType: contentType,
      }),
      { expiresIn: 3600 },
    );
  }

  async deleteObject(objectKey: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({
      Bucket: this.config.bucket,
      Key: objectKey,
    }));
  }

  async copyObject(sourceKey: string, targetKey: string): Promise<void> {
    const copySource = `/${this.config.bucket}/${sourceKey.split('/').map(encodeURIComponent).join('/')}`;
    await this.client.send(new CopyObjectCommand({
      Bucket: this.config.bucket,
      Key: targetKey,
      CopySource: copySource,
      MetadataDirective: 'COPY',
    }));
  }
}

let cachedStorage: { configKey: string; storage: MediaStorage } | undefined;

export function getMediaStorage(event?: H3Event): MediaStorage {
  const injected = event?.context.mediaStorage as MediaStorage | undefined;
  if (injected)
    return injected;

  const config = useRuntimeConfig(event).mediaStorage as StorageConfig;
  const missing = (Object.keys(config) as (keyof StorageConfig)[])
    .filter(key => key !== 'forcePathStyle' && !config[key]);
  if (missing.length > 0)
    throw new Error(`Media storage is not configured: missing ${missing.join(', ')}`);

  const configKey = JSON.stringify(config);
  if (!cachedStorage || cachedStorage.configKey !== configKey) {
    cachedStorage = {
      configKey,
      storage: new S3MediaStorage(config),
    };
  }

  return cachedStorage.storage;
}
