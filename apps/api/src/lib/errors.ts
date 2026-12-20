export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const unauthorized = () =>
  new AppError(401, 'UNAUTHORIZED', '请先建立会话后再继续。');

export const notFound = (resource = '资源') =>
  new AppError(404, 'NOT_FOUND', `${resource}不存在。`);

export const conflict = (code: string, message: string, details?: unknown) =>
  new AppError(409, code, message, details);

export const forbidden = (message = '当前账号无权执行此操作。') =>
  new AppError(403, 'FORBIDDEN', message);
