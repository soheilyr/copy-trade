import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { addBotSettingDto, editBotSettingDto } from './dtio/addBotSettingDto';

@Injectable()
export class BotSettingsService {
  constructor(private readonly prisma: PrismaService) {}
  getBotSettingData() {
    return this.prisma.botSetting.findMany();
  }
  async addBotSetting(dto: addBotSettingDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Check if settings already exist
    const existingSettings = await this.prisma.botSetting.findUnique({
      where: { userId: dto.userId },
    });

    if (existingSettings) {
      throw new ConflictException('Bot settings already exist for this user');
    }

    // Create bot settings
    return this.prisma.botSetting.create({
      data: {
        ...dto,
      },
    });
  }
    async editBotSetting(userId: string, dto: editBotSettingDto) {
    const existingSettings = await this.prisma.botSetting.findUnique({
      where: { userId },
    });

    if (!existingSettings) {
      throw new NotFoundException('Bot settings not found');
    }

    return this.prisma.botSetting.update({
      where: { userId },
      data: dto,
    });
  }
}
