/** Business-rule error carrying an i18n key, so the UI can show it in Tamil or English. */
export class AppError extends Error {
  constructor(
    public readonly key: string,
    public readonly params?: Record<string, string | number>,
  ) {
    super(key);
    this.name = 'AppError';
  }
}

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError;
}
