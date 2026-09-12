---
"instructor": minor
---

Add structured pino logging to the API server. Requests are logged with method, path, status, and duration. Failed requests are logged at error level with request context (query, params, body) and the serialized error. A logger is attached to each event context. Database migrations applied during server startup are logged at info level. The log level defaults to `debug` in dev and `warn` in production and can be overridden with the `NUXT_LOG_LEVEL` environment variable.
