export const logger = {
  info(message: string, meta?: Record<string, unknown>) {
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : "";
    console.log(`[${new Date().toISOString()}] [INFO] ${message}${metaStr}`);
  },

  warn(message: string, meta?: Record<string, unknown>) {
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : "";
    console.warn(`[${new Date().toISOString()}] [WARN] ${message}${metaStr}`);
  },

  error(message: string, err?: unknown, meta?: Record<string, unknown>) {
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : "";
    if (err instanceof Error) {
      console.error(
        `[${new Date().toISOString()}] [ERROR] ${message}${metaStr}\n[MESSAGE]: ${err.message}\n[STACK]: ${err.stack}`,
      );
      return;
    }
    console.error(
      `[${new Date().toISOString()}] [ERROR] ${message}${metaStr} ${String(err ?? "")}`,
    );
  },
};
