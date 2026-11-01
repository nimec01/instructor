import { getLogger } from '../utils/logger';
import { cleanupExpiredMedia } from '../utils/media-service';
import { getMediaStorage } from '../utils/media-storage';
import { getMediaAssetRepository } from '../utils/repository';

export default defineNitroPlugin((nitroApp) => {
  const config = useRuntimeConfig().mediaStorage;
  if (!config.endpoint || !config.bucket || !config.accessKeyId || !config.secretAccessKey)
    return;

  const logger = getLogger().child({ operation: 'media-cleanup' });
  const runCleanup = async () => {
    try {
      const removed = await cleanupExpiredMedia(await getMediaAssetRepository(), getMediaStorage());
      if (removed > 0)
        logger.info({ removed }, 'Removed expired media assets');
    } catch (error) {
      logger.error({ err: error }, 'Media cleanup failed');
    }
  };

  void runCleanup();
  const timer = setInterval(runCleanup, 60 * 60 * 1000);
  timer.unref();
  nitroApp.hooks.hook('close', () => clearInterval(timer));
});
