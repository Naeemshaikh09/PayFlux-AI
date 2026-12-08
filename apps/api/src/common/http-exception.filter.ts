import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Request, Response } from 'express';
import { RequestWithId } from './request-id.middleware';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const request = host.switchToHttp().getRequest<Request & Partial<RequestWithId>>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const details = exception instanceof HttpException ? exception.getResponse() : undefined;
    const code = typeof details === 'object' && details && 'code' in details ? details.code : undefined;

    response.status(status).json({
      statusCode: status,
      code: typeof code === 'string' ? code : status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_INVALID',
      message: status >= 500 ? 'Internal server error' : typeof details === 'string' ? details : 'Request failed',
      path: request.url,
      trace_id: request.requestId,
    });
  }
}
