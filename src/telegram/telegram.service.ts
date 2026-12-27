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
import { SignalsService } from '../signals/signals.service';
import { AdminNotifierService } from 'src/notifications/admin-notifier.service';

type ListenerStatus = {
  telegramAccountId: string;
  channelId: string;
  channelTitle?: string;

  status: 'STARTING' | 'CONNECTED' | 'DISCONNECTED' | 'ERROR';

  isAuthorized: boolean;
  channelAccessible: boolean;
  handlerRegistered: boolean;

  startedAt?: Date;
  lastHeartbeatAt?: Date;
  lastEventAt?: Date;
  lastMessageAt?: Date;
  lastSignalAt?: Date;
  lastSignalProcessedAt?: Date;

  receivedMessages: number;
  detectedSignals: number;
  processedSignals: number;

  lastError?: string;
};

@Injectable()
export class TelegramService {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly signalsService: SignalsService,
    private readonly notifier: AdminNotifierService,
  ) {
    const apiId = this.configService.get<string>('TELEGRAM_API_ID');
    const apiHash = this.configService.get<string>('TELEGRAM_API_HASH');
    if (!apiId || !apiHash) {
      throw new Error('TELEGRAM_API_ID and TELEGRAM_API_HASH are required');
    }

    this.apiId = Number(apiId);
    this.apiHash = apiHash;
  }
  private readonly apiId: number;
  private readonly apiHash: string;
  private listenerClients = new Map<string, TelegramClient>();
  private readonly listenerStatuses = new Map<string, ListenerStatus>();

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
  private normalizeTelegramChannelId(id: string | number): string {
    let value = String(id).trim();
    if (value.startsWith('-100')) value = value.slice(4);
    if (value.startsWith('-')) value = value.slice(1);
    return value;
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
        requestRetries: 5,
        reconnectRetries: 10,
        retryDelay: 2000,
        autoReconnect: true,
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
    if (this.listenerClients.has(telegramAccountId)) {
      throw new BadRequestException('Listener is already running');
    }
    console.log(
      `Starting listener for Telegram account ${telegramAccountId} and channel ${channelId}`,
    );

    let client: TelegramClient | undefined;

    const status: ListenerStatus = {
      telegramAccountId,
      channelId,
      status: 'STARTING',
      isAuthorized: false,
      channelAccessible: false,
      handlerRegistered: false,
      receivedMessages: 0,
      detectedSignals: 0,
      processedSignals: 0,
    };

    this.listenerStatuses.set(telegramAccountId, status);

    try {
      const result =
        await this.createClientFromStoredSession(telegramAccountId);

      client = result.client;

      // 1. Verify Telegram authorization and RPC connectivity
      const me = await client.getMe();

      if (!me) {
        throw new Error('Telegram authorization failed');
      }

      status.isAuthorized = true;

      // 2. Resolve target channel
      const entity = await this.findDialogEntityByChannelId(client, channelId);

      if (!entity) {
        throw new Error('Channel not found or inaccessible');
      }

      status.channelAccessible = true;
      status.channelTitle = entity.title ?? undefined;

      const normalizedChannelId = this.normalizeTelegramChannelId(channelId);

      const signalChannel = await this.prisma.signalChannel.upsert({
        where: {
          telegramAccountId_telegramChannelId: {
            telegramAccountId,
            telegramChannelId: normalizedChannelId,
          },
        },
        update: {
          title: entity.title ?? null,
          username: entity.username ?? null,
          isActive: true,
        },
        create: {
          telegramAccountId,
          telegramChannelId: normalizedChannelId,
          title: entity.title ?? null,
          username: entity.username ?? null,
        },
      });
      console.log('RESOLVED CHANNEL:', {
        title: entity.title,
        id: entity.id.toString(),
        className: entity.className,
        normalizedId: normalizedChannelId,
      });
      // 3. Register event handler
      const eventBuilder = new NewMessage({
        chats: [`${BigInt(normalizedChannelId)}`],
        incoming: true,
      });

      const handler = async (event: any) => {
        console.log('========== NEW MESSAGE ==========');

        console.log('Event:', event);
        const message = event.message;
        console.log('Message ', message);
        console.log('Message message:', message.message);
        console.log('Message media:', message.media?.className);
        console.log('Reply Markup:', message.replyMarkup?.className);

        if (!message) return;

        status.lastEventAt = new Date();
        status.receivedMessages++;

        const text = message.message ?? '';

        if (!text.trim()) return;

        status.lastMessageAt = new Date();

        if (!this.signalsService.isPotentialSignal(text)) {
          this.notifier.notify(
            `Message received but not a potential signal:\n , ${text}`,
          );
          return;
        }

        status.detectedSignals++;
        status.lastSignalAt = new Date();

        try {
          await this.signalsService.processTelegramMessage({
            channelId: signalChannel.id,
            messageId: message.id,
            text,
            receivedAt: message.date
              ? new Date(message.date * 1000)
              : new Date(),
          });

          status.processedSignals++;
          status.lastSignalProcessedAt = new Date();
        } catch (error) {
          console.error('Signal processing failed', error);
        }
      };

      client.addEventHandler(handler, eventBuilder);

      status.handlerRegistered = true;
      status.status = 'CONNECTED';
      status.startedAt = new Date();
      status.lastHeartbeatAt = new Date();

      this.listenerClients.set(telegramAccountId, client);

      return {
        success: true,
        message: `Started listening to ${entity.title}`,
        status,
      };
    } catch (error) {
      status.status = 'ERROR';
      status.lastError = error instanceof Error ? error.message : String(error);

      if (client) {
        await client.disconnect().catch(() => undefined);
      }

      this.listenerClients.delete(telegramAccountId);

      throw error;
    }
  }
  async checkListenerHealth(telegramAccountId: string) {
    const client = this.listenerClients.get(telegramAccountId);
    const status = this.listenerStatuses.get(telegramAccountId);

    if (!client || !status) {
      return {
        healthy: false,
        status: 'DISCONNECTED',
        reason: 'Listener not found',
      };
    }

    try {
      // Real Telegram RPC request
      const me = await client.getMe();

      if (!me) {
        throw new Error('Telegram account is unauthorized');
      }

      status.isAuthorized = true;
      status.lastHeartbeatAt = new Date();

      return {
        healthy: true,
        status: 'CONNECTED',
        telegramUser: {
          id: me.id.toString(),
          username: me.username,
        },
        listener: status,
      };
    } catch (error) {
      status.status = 'ERROR';
      status.lastError = error instanceof Error ? error.message : String(error);

      return {
        healthy: false,
        status: 'ERROR',
        reason: status.lastError,
        listener: status,
      };
    }
  }
  getAllListenerStatuses() {
    return Array.from(this.listenerStatuses.values()).map((status) => ({
      ...status,
      clientExists: this.listenerClients.has(status.telegramAccountId),
    }));
  }

  async stopSignalChannelListener(telegramAccountId: string) {
    const client = this.listenerClients.get(telegramAccountId);
    if (!client) return false;

    // remove the map entry first so a concurrent start can't reuse a dying client
    this.listenerClients.delete(telegramAccountId);

    try {
      // remove all event handlers registered on this client
      for (const [event, callback] of client.listEventHandlers()) {
        client.removeEventHandler(callback, event);
      }
    } catch (error) {
      console.error('Failed to remove event handlers', error);
    }

    try {
      await client.disconnect();
    } catch (error) {
      console.error('Failed to disconnect client', error);
    }

    return true;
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
    const sessionString = client.session.save() as unknown as string;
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
  async getAll() {
    const telegramAccount = await this.prisma.telegramAccount.findMany();

    return telegramAccount;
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
