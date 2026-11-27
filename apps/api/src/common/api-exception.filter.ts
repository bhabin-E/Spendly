import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const request = context.getRequest<Request & { requestId?: string }>();
    const response = context.getResponse<Response>();
    const status =
      exception instanceof HttpException ? exception.getStatus() : 500;
    const exceptionBody =
      exception instanceof HttpException ? exception.getResponse() : undefined;
    const body =
      typeof exceptionBody === 'object' && exceptionBody !== null
        ? (exceptionBody as { message?: unknown; error?: unknown })
        : undefined;
    const message =
      status >= 500
        ? 'An unexpected error occurred.'
        : typeof body?.message === 'string'
          ? body.message
          : status === 401
            ? 'Authentication is required.'
            : 'The request could not be completed.';
    const details = Array.isArray(body?.message) ? body.message : undefined;
    const requestId = request.requestId ?? 'unknown';

    if (status >= 500) {
      this.logger.error(
        `requestId=${requestId} method=${request.method} path=${request.path}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(status).json({
      code: errorCode(status),
      message,
      ...(details ? { details } : {}),
      requestId,
    });
  }
}

function errorCode(status: number) {
  switch (status) {
    case 400:
      return 'invalid_request';
    case 401:
      return 'unauthorized';
    case 403:
      return 'forbidden';
    case 404:
      return 'not_found';
    case 409:
      return 'conflict';
    case 429:
      return 'rate_limited';
    default:
      return status >= 500 ? 'internal_error' : 'request_failed';
  }
}
