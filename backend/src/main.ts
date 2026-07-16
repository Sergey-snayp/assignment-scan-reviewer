import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const port = parseInt(process.env.PORT || '3000', 10);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid server port configuration');
  }

  const origin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept'],
    credentials: false,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(port, '0.0.0.0');

  Logger.log(`Server listening on 0.0.0.0:${port}`, 'Bootstrap');
}

bootstrap();
