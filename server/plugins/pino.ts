import { getLogger } from '../utils/logger';

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event) => {
    event.context.logger = getLogger().child({});
    event.context.requestStartedAt = performance.now();
  });

  nitroApp.hooks.hook('error', async (error, context) => {
    const event = context?.event;
    if (!event) {
      return;
    }

    const query = getQuery(event);
    const params = getRouterParams(event);
    const status = getResponseStatus(event);
    let body: unknown;
    try {
      body = await readBody(event);
    } catch {
      // body unavailable for non-payload methods or unreadable streams
    }

    getLogger().error({
      method: event.method,
      path: event.path,
      status,
      ...(status >= 400 && status < 500
        ? {}
        : {
            durationMs: Math.round(performance.now() - event.context.requestStartedAt),
            query,
            params,
            body,
            err: error,
          }),
    }, `request failed with status ${status}`);
  });

  nitroApp.hooks.hook('afterResponse', (event) => {
    getLogger().info({
      method: event.method,
      path: event.path,
      status: getResponseStatus(event),
      durationMs: Math.round(performance.now() - event.context.requestStartedAt),
    }, 'request completed');
  });
});
