import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
  ExceptionFilter,
  HttpException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { SimplificaDomainException } from './simplifica-domain.exception';

/**
 * Filtro de excepciones scoped a los controllers de SIMPLIFICA
 * (`@UseFilters`, precedencia sobre el `HttpExceptionFilter` global —
 * sección 16.8 del diseño técnico: sobre de error único `{code, message,
 * retryable, details}` para las 7 operaciones, distinto del sobre
 * `{statusCode, message, error}` que usa el resto del backend).
 */
@Catch()
export class SimplificaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('SimplificaExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const body = this.resolveBody(exception);

    if (body.statusCode >= 500) {
      this.logger.error(
        `${request.method} ${request.url} → ${body.statusCode} ${body.code}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(body.statusCode).json({
      code: body.code,
      message: body.message,
      retryable: body.retryable,
      details: body.details,
    });
  }

  private resolveBody(exception: unknown): {
    statusCode: number;
    code: string;
    message: string;
    retryable: boolean;
    details: Record<string, unknown>;
  } {
    if (exception instanceof SimplificaDomainException) {
      return {
        statusCode: exception.getStatus(),
        code: exception.code,
        message: exception.message,
        retryable: exception.retryable,
        details: exception.details,
      };
    }

    if (exception instanceof BadRequestException) {
      return {
        statusCode: 422,
        code: 'VALIDATION_ERROR',
        message: this.extractMessage(exception),
        retryable: false,
        details: {},
      };
    }

    if (exception instanceof NotFoundException) {
      return {
        statusCode: 404,
        code: 'NOT_FOUND',
        message: this.extractMessage(exception),
        retryable: false,
        details: {},
      };
    }

    if (exception instanceof ConflictException) {
      return {
        statusCode: 409,
        code: 'REVISION_CONFLICT',
        message: this.extractMessage(exception),
        retryable: true,
        details: {},
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      return {
        statusCode: status,
        code: status === 401 ? 'UNAUTHORIZED' : 'VALIDATION_ERROR',
        message: this.extractMessage(exception),
        retryable: false,
        details: {},
      };
    }

    return {
      statusCode: 503,
      code: 'TEMPORARY_BACKEND_FAILURE',
      message: 'Falla transitoria de backend',
      retryable: true,
      details: {},
    };
  }

  private extractMessage(exception: HttpException): string {
    const body = exception.getResponse();
    if (typeof body === 'string') return body;
    if (typeof body === 'object' && body !== null) {
      const b = body as Record<string, unknown>;
      if (Array.isArray(b['message']))
        return (b['message'] as string[]).join(', ');
      if (typeof b['message'] === 'string') return b['message'];
    }
    return exception.message;
  }
}
