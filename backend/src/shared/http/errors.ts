/**
 * Erros de aplicação. Um service lança o erro que descreve o problema (NotFoundError, ConflictError...)
 * e o error-handler converte no status HTTP e no `code` da resposta. O service não conhece HTTP: só escolhe o tipo.
 *
 * Código antigo ainda usa `Object.assign(new Error(msg), { statusCode })`; o error-handler trata os dois jeitos.
 * Código novo usa estas classes.
 */
export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    extra?: Record<string, unknown>,
  ) {
    super(message)
    this.name = new.target.name
    if (extra) Object.assign(this, extra)
  }
}

export class BadRequestError extends AppError {
  constructor(message: string, extra?: Record<string, unknown>) { super(400, message, extra) }
}
export class UnauthorizedError extends AppError {
  constructor(message = 'Não autenticado', extra?: Record<string, unknown>) { super(401, message, extra) }
}
export class ForbiddenError extends AppError {
  constructor(message = 'Acesso negado', extra?: Record<string, unknown>) { super(403, message, extra) }
}
export class NotFoundError extends AppError {
  constructor(message = 'Registro não encontrado', extra?: Record<string, unknown>) { super(404, message, extra) }
}
export class ConflictError extends AppError {
  constructor(message: string, extra?: Record<string, unknown>) { super(409, message, extra) }
}
