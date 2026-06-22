import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { Api } from 'telegram/tl';
import { PrismaService } from '../prisma/prisma.service';
import { StartLoginDto } from './dto/start-login.dto';
import { Dialog } from 'telegram/tl/custom/dialog';
import { NewMessage } from 'telegram/events';

@Injectable()
export class TelegramService {
  private readonly apiId: number;
  private readonly apiHash: string;
  private listenerClients = new Map<string, TelegramClient>();
  private readonly loginClients = new Map<string, TelegramClient>();
  private async findDialogEntityByChannelId(
    client: TelegramClient,
    targetChannelId: string,
  ) {
    const normalizedTargetId = this.normalizeTelegramChannelId(targetChannelId);
    const dialogs = await client.getDialogs({});

    for (const dialog of dialogs as any[]) {
      const entity = dialog.entity;
      if (!entity?.id) continue;

      const entityId = this.normalizeTelegramChannelId(entity.id.toString());

      if (entityId === normalizedTargetId) {
        return entity;
      }
    }
    return null;
  }
  private isPotentialTradingSignal(messageText: string): boolean {
    if (!messageText) return false;

    // چک کردن وجود هشتگ #Signal
    // استفاده از i برای حساس نبودن به حروف بزرگ و کوچک (Case-insensitive)
    const hasSignalTag = /#signal/i.test(messageText);

    // چک کردن اینکه آیا کلمات کلیدی اصلی مثل Pair یا Position هم وجود دارند
    const hasKeywords =
      /Pair:/i.test(messageText) && /Position:/i.test(messageText);

    return hasSignalTag && hasKeywords;
  }
  async processAndSaveSignal(message: any) {
    const text = message.text;

    // ۱. استخراج مقادیر با Regex
    const pair = text.match(/Pair:\s*(\w+)/i)?.[1];
    const position = text.match(/Position:\s*(\w+)/i)?.[1]; // SELL یا BUY
    const entry = text.match(/Entry Market :\s*([\d.]+)/i)?.[1];
    const sl = text.match(/SL:\s*([\d.]+)/i)?.[1];

    // استخراج تمام TPها (چون چند تا هستند)
    const tpMatches = [...text.matchAll(/TP\d:\s*([\d.]+)/gi)];
    const tps = tpMatches.map((m) => m[1]);
    

    console.log(`Saving signal: ${pair} ${position} at ${entry} with sl ${sl} with tp: ${tps.join(' | ')}`);
  }
  // ۲. این متد رو هم چک کن که حتماً داشته باشی (برای نرمال‌سازی ID)
  private normalizeTelegramChannelId(id: string | number): string {
    let value = String(id).trim();
    if (value.startsWith('-100')) value = value.slice(4);
    if (value.startsWith('-')) value = value.slice(1);
    return value;
  }
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const apiId = this.configService.get<string>('TELEGRAM_API_ID');
    const apiHash = this.configService.get<string>('TELEGRAM_API_HASH');
    const signalChannel = this.configService.get<string>(
      'TELEGRAM_SIGNAL_CHANNEL',
    );

    if (!apiId || !apiHash) {
      throw new Error('TELEGRAM_API_ID and TELEGRAM_API_HASH are required');
    }

    this.apiId = Number(apiId);
    this.apiHash = apiHash;
  }
  private async createClientFromStoredSession(telegramAccountId: string) {
    const account = await this.prisma.telegramAccount.findUnique({
      where: { id: telegramAccountId },
    });

    if (!account) {
      throw new NotFoundException('Telegram account not found');
    }

    if (!account.sessionString) {
      throw new BadRequestException('Telegram sessionString not found');
    }

    const client = new TelegramClient(
      new StringSession(account.sessionString),
      this.apiId,
      this.apiHash,
      {
        connectionRetries: 5,
      },
    );

    await client.connect();

    return { client, account };
  }
  async getDialogsForDebug(telegramAccountId: string) {
    const { client } =
      await this.createClientFromStoredSession(telegramAccountId);

    try {
      const dialogs = await client.getDialogs({});

      const result = dialogs
        .map((dialog: any) => {
          const entity = dialog.entity;

          if (!entity) return null;

          return {
            id: entity.id?.toString?.() ?? String(entity.id),
            className: entity.className,
            title: entity.title ?? null,
            username: entity.username ?? null,
            isChannel: entity.className === 'Channel',
            isChat: entity.className === 'Chat',
            isMegagroup: entity.megagroup ?? null,
            isBroadcast: entity.broadcast ?? null,
          };
        })
        .filter(Boolean);

      return {
        count: result.length,
        dialogs: result,
      };
    } finally {
      await client.disconnect();
    }
  }
  async startSignalChannelListener(
    telegramAccountId: string,
    channelId: string,
  ) {
    // اگر قبلاً برای این اکانت listener فعال است، جلوگیری کن
    if (this.listenerClients.has(telegramAccountId)) {
      throw new BadRequestException(
        'Listener is already running for this account',
      );
    }
    const { client } =
      await this.createClientFromStoredSession(telegramAccountId);

    // پیدا کردن کانال
    const entity = await this.findDialogEntityByChannelId(client, channelId);

    if (!entity) {
      await client.disconnect();
      throw new NotFoundException('Channel not found');
    }

    const channelIdBigInt = BigInt(channelId);
    // تعریف هندلر پیام‌های جدید
    client.addEventHandler(
      async (event) => {
        const message = event.message;
        const text = message.text || '';

        // فیلتر کردن اینکه حتماً پیام متنی باشد (گاهی پیام‌های سیستمی هم می‌آیند)
        if (!message || !message.text) return;

        // ۱. فیلتر کردن اولیه پیام‌های غیرسیگنال
        if (!this.isPotentialTradingSignal(text)) {
          console.log('Skipped non-signal message.');
          return;
        }

        console.log('✅ Signal detected!');
        await this.processAndSaveSignal(message);
      },
      new NewMessage({ chats: [`${channelIdBigInt}`] }), // <--- این خط حیاتی است
    );

    // ذخیره کلاینت در Map برای اینکه زنده بماند
    this.listenerClients.set(telegramAccountId, client);

    return { message: `Started listening to ${entity.title}` };
  }

  async getAccountChannels(telegramAccountId: string) {
    const { client } =
      await this.createClientFromStoredSession(telegramAccountId);

    try {
      const dialogs = await client.getDialogs({});

      const channels = dialogs
        .map((dialog: Dialog) => {
          const entity = dialog.entity;

          if (!entity) return null;

          if (entity.className !== 'Channel') return null;

          return {
            id: entity.id?.toString?.() ?? String(entity.id),
            title: entity.title ?? null,
            username: entity.username ?? null,
            isBroadcast: entity.broadcast ?? false,
            isMegagroup: entity.megagroup ?? false,
            participantsCount: entity.participantsCount ?? null,
          };
        })
        .filter(Boolean);
      console.log(channels);
      return {
        telegramAccountId,
        count: channels.length,
        channels,
      };
    } finally {
      await client.disconnect();
    }
  }
  async startLogin(data: StartLoginDto) {
    const stringSession = new StringSession('');
    const phoneNumber = data?.phoneNumber ?? '';
    const client = new TelegramClient(stringSession, this.apiId, this.apiHash, {
      connectionRetries: 5,
    });

    await client.connect();

    const result = await client.sendCode(
      {
        apiId: this.apiId,
        apiHash: this.apiHash,
      },
      phoneNumber,
    );

    this.loginClients.set(data.phoneNumber, client);

    return {
      phoneNumber,
      phoneCodeHash: result.phoneCodeHash,
      message: 'Code sent to Telegram',
    };
  }

  async completeLogin(params: {
    phoneNumber: string;
    phoneCode: string;
    phoneCodeHash: string;
    password?: string;
  }) {
    const { phoneNumber, phoneCode, phoneCodeHash, password } = params;

    const client = this.loginClients.get(phoneNumber);

    if (!client) {
      throw new BadRequestException(
        'Login session not found. Please start login again.',
      );
    }

    try {
      await client.invoke(
        new Api.auth.SignIn({
          phoneNumber,
          phoneCodeHash,
          phoneCode,
        }),
      );
    } catch (error: any) {
      if (error?.errorMessage === 'SESSION_PASSWORD_NEEDED') {
        if (!password) {
          throw new BadRequestException(
            'Two-step verification password is required',
          );
        }

        await client.signInWithPassword(
          {
            apiId: this.apiId,
            apiHash: this.apiHash,
          },
          {
            password: async () => password,
            onError: (err) => {
              throw err;
            },
          },
        );
      } else {
        throw error;
      }
    }
    console.log('client', client);
    const sessionString = client.session.save() as unknown as string;
    console.log('sessionString', sessionString);
    const telegramAccount = await this.prisma.telegramAccount.upsert({
      where: {
        phoneNumber,
      },
      update: {
        sessionString,
        status: 'CONNECTED',
        lastError: null,
      },
      create: {
        phoneNumber,
        sessionString,
        status: 'CONNECTED',

        // فعلاً چون سیستم auth واقعی نداریم، user اول را برمی‌داریم
        user: {
          connect: {
            email: 'admin@example.com',
          },
        },
      },
    });

    this.loginClients.delete(phoneNumber);

    return {
      message: 'Telegram account connected successfully',
      telegramAccountId: telegramAccount.id,
      phoneNumber: telegramAccount.phoneNumber,
      status: telegramAccount.status,
    };
  }

  async getMe(telegramAccountId: string) {
    const telegramAccount = await this.prisma.telegramAccount.findUnique({
      where: {
        id: telegramAccountId,
      },
    });

    if (!telegramAccount?.sessionString) {
      throw new BadRequestException('Telegram account session not found');
    }

    const client = new TelegramClient(
      new StringSession(telegramAccount.sessionString),
      this.apiId,
      this.apiHash,
      {
        connectionRetries: 5,
      },
    );

    await client.connect();

    try {
      const me = await client.getMe();

      return {
        id: me.id?.toString(),
        username: me.username,
        firstName: me.firstName,
        lastName: me.lastName,
        phone: me.phone,
      };
    } finally {
      await client.disconnect();
    }
  }
  async getChannelMessages(telegramAccountId: string, channelId: string) {
    const { client } =
      await this.createClientFromStoredSession(telegramAccountId);

    try {
      const entity = await this.findDialogEntityByChannelId(client, channelId);

      if (!entity) {
        throw new NotFoundException(
          `Channel ${channelId} not found in this Telegram account dialogs`,
        );
      }

      const messages = await client.getMessages(entity, {
        limit: 20,
      });

      return {
        telegramAccountId,
        channelId,
        count: messages.length,
        messages: messages.map((message: any) => ({
          id: message.id,
          text: message.message ?? '',
          date: message.date
            ? new Date(message.date * 1000).toISOString()
            : null,
          senderId: message.senderId?.toString?.() ?? null,
          raw: {
            groupedId: message.groupedId?.toString?.() ?? null,
            post: message.post ?? null,
            views: message.views ?? null,
            forwards: message.forwards ?? null,
          },
        })),
      };
    } finally {
      await client.disconnect();
    }
  }
}
