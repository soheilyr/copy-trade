import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  async getHello() {
    const usersCount = await this.prisma.user.count();
    console.log(usersCount);
    return {
      message: 'NestJS + Prisma is working',
      usersCount,
    };
  }
}
