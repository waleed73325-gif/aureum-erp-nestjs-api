import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Response } from 'express';

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.BAD_REQUEST;
    let message = 'حدث خطأ أثناء تنفيذ عملية قاعدة البيانات.';

    switch (exception.code) {
      case 'P2002':
        status = HttpStatus.CONFLICT;
        message = 'قيمة مكررة: هذا الرمز أو الرقم أو الاسم مستخدم بالفعل في النظام.';
        break;
      case 'P2003':
        status = HttpStatus.CONFLICT;
        message = 'لا يمكن تنفيذ العملية أو الحذف لارتباط السجل ببيانات أخرى في النظام.';
        break;
      case 'P2025':
        status = HttpStatus.NOT_FOUND;
        message = 'السجل المطلوب غير موجود.';
        break;
      default:
        status = HttpStatus.INTERNAL_SERVER_ERROR;
        message = 'حدث خطأ داخلي في قاعدة البيانات.';
        break;
    }

    response.status(status).json({
      statusCode: status,
      message,
      code: exception.code,
    });
  }
}
