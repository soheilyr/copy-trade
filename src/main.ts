import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('Crypto Telegram Trading Bot API')
    .setDescription(
      'API documentation for Telegram login, signal monitoring, and trading bot services.',
    )
    .setVersion('1.0.0')
    .addTag('Telegram', 'Telegram account login and session management')
    .addTag('Signals', 'Signal messages and parsed trading signals')
    .addTag('Exchange', 'Exchange account and order execution')
    .build();

  const document = SwaggerModule.createDocument(app, config);

  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}

bootstrap();
