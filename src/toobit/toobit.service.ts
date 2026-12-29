import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import * as crypto from 'crypto';
import {
  ToobitAccountSnapshot,
  ToobitCredentials,
  ToobitFillResult,
  ToobitMarketSnapshot,
  ToobitOrderRequest,
  ToobitOrderResult,
  ToobitProtectionResult,
} from './toobit.types';

@Injectable()
export class ToobitService {
  private readonly http: AxiosInstance;
  private readonly websocketBaseUrl: string;
  constructor(private readonly configService: ConfigService) {
    this.http = axios.create({
      baseURL:
        this.configService.get<string>('TOOBIT_API_BASE_URL') ??
        'https://api.toobit.com',

      timeout: Number(
        this.configService.get<string>('TOOBIT_REQUEST_TIMEOUT_MS') ?? 10_000,
      ),
    });

    this.websocketBaseUrl =
      this.configService.get<string>('TOOBIT_USER_WS_URL') ??
      'wss://stream.toobit.com';
  }

  async getOrderByClientOrderId(
    credentials: ToobitCredentials,
    symbol: string,
    clientOrderId: string,
  ) {
    const response = await this.signedRequest(
      credentials,
      'GET',
      '/api/v1/futures/order',
      {
        symbol,
        origClientOrderId: clientOrderId,
      },
    );

    const order = this.unwrap(response);

    if (!order?.orderId) {
      throw new Error(`Unable to reconcile order ${clientOrderId}`);
    }

    return {
      orderId: String(order.orderId),
      clientOrderId: String(order.clientOrderId ?? clientOrderId),
      symbol: String(order.symbol),
      status: String(order.status).toUpperCase(),
      executedQuantity: Number(order.executedQty ?? order.executeQty ?? 0),
      averagePrice: Number(order.avgPrice ?? 0),
      raw: order,
    };
  }

  async getMarketSnapshot(symbol: string): Promise<ToobitMarketSnapshot> {
    const [tickerResponse, exchangeInfoResponse] = await Promise.all([
      this.http.get('/quote/v1/contract/ticker/price', {
        params: { symbol },
      }),
      this.http.get('/api/v1/exchangeInfo'),
    ]);

    const tickerData = this.unwrap(tickerResponse.data);
    const ticker = Array.isArray(tickerData) ? tickerData[0] : tickerData;
    const exchangeInfo = this.unwrap(exchangeInfoResponse.data);
    const symbols = this.asArray(
      exchangeInfo?.contracts ?? exchangeInfo?.symbols ?? exchangeInfo,
    );
    const symbolInfo = symbols.find((item) => String(item.symbol) === symbol);
    if (!symbolInfo) throw new Error(`Toobit symbol not found: ${symbol}`);

    const filters = this.asArray(symbolInfo.filters);
    const lotSize =
      filters.find((filter) => filter.filterType === 'LOT_SIZE') ??
      filters.find((filter) => filter.minQty !== undefined) ??
      {};
    const notional =
      filters.find((filter) => /NOTIONAL/.test(String(filter.filterType))) ??
      {};

    return {
      price: this.number(
        ticker?.p ?? ticker?.price ?? ticker?.lastPrice,
        'market price',
      ),
      rules: {
        minQuantity: this.number(
          lotSize.minQty ?? symbolInfo.minQty ?? 0.001,
          'min quantity',
        ),
        maxQuantity: this.number(
          lotSize.maxQty ?? symbolInfo.maxQty ?? 1_000_000,
          'max quantity',
        ),
        quantityStep: this.number(
          lotSize.stepSize ?? symbolInfo.quantityPrecisionValue ?? 0.001,
          'quantity step',
        ),
        minNotional: this.number(
          notional.minNotional ??
            notional.notional ??
            symbolInfo.minNotional ??
            5,
          'minimum notional',
        ),
        contractMultiplier: this.number(
          symbolInfo.contractMultiplier ?? symbolInfo.basePrecision ?? 1,
          'contract multiplier',
        ),
      },
    };
  }

  async getAccountSnapshot(): Promise<ToobitAccountSnapshot> {
    const credentials: ToobitCredentials = {
      apiKey: this.configService.get<string>('TOOBIT_API_KEY') ?? '',
      apiSecret: this.configService.get<string>('TOOBIT_SECRET') ?? '',
    };

    const [account, positions] = await Promise.all([
      this.signedRequest(credentials, 'GET', '/api/v1/futures/balance'),
      this.signedRequest(credentials, 'GET', '/api/v1/futures/positions'),
    ]);
    const balances = this.asArray(this.unwrap(account));
    // console.log('account', account, 'POsitions', positions);
    const accountData =
      balances.find((balance) => String(balance.coin) === 'USDT') ??
      balances[0];
    const positionList = this.asArray(this.unwrap(positions));
    const openPositions = positionList.filter(
      (position) =>
        Math.abs(
          Number(
            position.position ?? position.positionAmt ?? position.quantity ?? 0,
          ),
        ) > 0,
    );
    const exposure = (position: Record<string, any>) =>
      Math.abs(
        Number(
          position.positionValue ??
            Number(
              position.position ??
                position.positionAmt ??
                position.quantity ??
                0,
            ) * Number(position.markPrice ?? position.lastPrice ?? 0),
        ),
      );

    return {
      equity: this.number(
        Number(accountData?.balance) +
          Number(accountData?.crossUnRealizedPnl ?? 0),
        'account equity',
      ),
      availableBalance: this.number(
        accountData?.availableBalance,
        'available balance',
      ),
      openTradeCount: openPositions.length,
      totalExposure: openPositions.reduce(
        (total, position) => total + exposure(position),
        0,
      ),
      symbolExposure: openPositions
        // .filter((position) => String(position.symbol) === symbol)
        .reduce((total, position) => total + exposure(position), 0),
    };
  }
  async setLeverage(
    credentials: ToobitCredentials,
    symbol: string,
    leverage: number,
  ): Promise<unknown> {
    return this.signedRequest(credentials, 'POST', '/api/v1/futures/leverage', {
      symbol,
      leverage,
    });
  }

  async placeProtectedMarketOrder(
    credentials: ToobitCredentials,
    order: ToobitOrderRequest,
  ): Promise<ToobitOrderResult> {
    const hasEntryPrice =
      order.entryPrice !== undefined && order.entryPrice !== null;

    if (hasEntryPrice && order.entryPrice! <= 0) {
      throw new Error('Invalid entry price');
    }

    const response = await this.signedRequest(
      credentials,
      'POST',
      '/api/v1/futures/order',
      {
        symbol: order.symbol,
        side: order.side,

        type: 'LIMIT',
        priceType: hasEntryPrice ? 'INPUT' : 'MARKET',

        ...(hasEntryPrice && {
          price: order.entryPrice,
        }),

        quantity: order.quantity,
        newClientOrderId: order.clientOrderId,

        stopLoss: order.stopLoss,
        slOrderType: 'MARKET',

        takeProfit: order.takeProfit,
        tpOrderType: 'MARKET',
      },
    );

    const data = this.unwrap(response);

    return {
      orderId: String(data.orderId),
      clientOrderId: String(data.clientOrderId ?? order.clientOrderId),
      status: String(data.status ?? 'NEW'),
      raw: data,
    };
  }

  async waitForFill(
    credentials: ToobitCredentials,
    symbol: string,
    orderId: string,
    timeoutMs: number,
  ): Promise<ToobitFillResult> {
    const listenKeyResponse = await this.signedRequest(
      credentials,
      'POST',
      '/api/v1/listenKey',
    );
    const listenKey = String(this.unwrap(listenKeyResponse)?.listenKey);
    if (!listenKey || listenKey === 'undefined') {
      throw new Error('Toobit did not return a user stream listen key');
    }

    try {
      return await this.waitForOrderEvent(listenKey, orderId, timeoutMs);
    } catch (error) {
      const reconciled = await this.queryOrder(credentials, symbol, {
        orderId,
      });
      if (reconciled.status === 'FILLED') return reconciled;
      throw error;
    } finally {
      await this.signedRequest(credentials, 'DELETE', '/api/v1/listenKey', {
        listenKey,
      }).catch(() => undefined);
    }
  }

  async verifyProtection(
    credentials: ToobitCredentials,
    symbol: string,
    positionSide: 'LONG' | 'SHORT',
    quantity: number,
    stopLoss: number,
    takeProfit: number,
  ): Promise<ToobitProtectionResult> {
    await this.signedRequest(
      credentials,
      'POST',
      '/api/v1/futures/position/trading-stop',
      {
        symbol,
        side: positionSide,
        takeProfit,
        stopLoss,
        tpTriggerBy: 'MARK_PRICE',
        slTriggerBy: 'MARK_PRICE',
        tpSize: quantity,
        slSize: quantity,
      },
    );
    const orders = this.asArray(
      this.unwrap(
        await this.signedRequest(
          credentials,
          'GET',
          '/api/v1/futures/openOrders',
          { symbol, type: 'STOP_PROFIT_LOSS' },
        ),
      ),
    );
    const expectedLoss = `STOP_${positionSide}_LOSS`;
    const expectedProfit = `STOP_${positionSide}_PROFIT`;
    const activeOrders = orders.filter(
      (order) =>
        String(order.symbol) === symbol &&
        ['ORDER_NEW', 'NEW'].includes(String(order.status)),
    );
    return {
      stopLossPresent: activeOrders.some(
        (order) =>
          String(order.orderType ?? order.planOrderType) === expectedLoss,
      ),
      takeProfitPresent: activeOrders.some(
        (order) =>
          String(order.orderType ?? order.planOrderType) === expectedProfit,
      ),
      raw: orders,
    };
  }

  async emergencyClose(
    credentials: ToobitCredentials,
    symbol: string,
    positionSide: 'LONG' | 'SHORT',
  ): Promise<unknown> {
    return this.signedRequest(
      credentials,
      'POST',
      '/api/v1/futures/flashClose',
      {
        symbol,
        side: positionSide,
        clientOrderId: `ct_close_${Date.now()}`,
      },
    );
  }

  private waitForOrderEvent(
    listenKey: string,
    orderId: string,
    timeoutMs: number,
  ): Promise<ToobitFillResult> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(
        `${this.websocketBaseUrl}/api/v1/ws/${listenKey}`,
      );
      const timer = setTimeout(() => {
        socket.close();
        reject(
          new Error(`Timed out waiting for Toobit fill after ${timeoutMs}ms`),
        );
      }, timeoutMs);

      const finish = (callback: () => void) => {
        clearTimeout(timer);
        socket.close();
        callback();
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(String(event.data));
          const envelope = Array.isArray(message) ? message[0] : message;
          const order =
            envelope.order ?? envelope.o ?? envelope.data ?? envelope;
          if (String(order.orderId ?? order.i) !== orderId) return;
          const status = String(order.status ?? order.X ?? '').toUpperCase();
          if (status === 'FILLED') {
            finish(() =>
              resolve({
                status: 'FILLED',
                averagePrice: this.number(
                  order.avgPrice ??
                    order.averagePrice ??
                    order.ap ??
                    (Number(order.Z) > 0 && Number(order.z) > 0
                      ? Number(order.Z) / Number(order.z)
                      : order.L),
                  'average fill price',
                ),
                executedQuantity: this.number(
                  order.executedQty ??
                    order.filledQuantity ??
                    order.z ??
                    order.quantity,
                  'executed quantity',
                ),
                raw: order,
              }),
            );
          } else if (
            ['CANCELED', 'CANCELLED', 'REJECTED', 'EXPIRED'].includes(status)
          ) {
            finish(() =>
              reject(new Error(`Entry order ended with status ${status}`)),
            );
          }
        } catch {
          return;
        }
      };
      socket.onerror = () =>
        finish(() =>
          reject(new Error('Toobit user WebSocket connection failed')),
        );
    });
  }

  private async queryOrder(
    credentials: ToobitCredentials,
    symbol: string,
    identifier: {
      orderId?: string;
      clientOrderId?: string;
    },
  ): Promise<ToobitFillResult & { status: string }> {
    if (!identifier.orderId && !identifier.clientOrderId) {
      throw new Error('Either orderId or clientOrderId is required');
    }

    const order = this.unwrap(
      await this.signedRequest(credentials, 'GET', '/api/v1/futures/order', {
        symbol,
        ...(identifier.orderId
          ? { orderId: identifier.orderId }
          : { origClientOrderId: identifier.clientOrderId! }),
      }),
    );

    return {
      status: String(order.status ?? '').toUpperCase(),
      averagePrice: Number(
        order.avgPrice ?? order.averagePrice ?? order.price ?? 0,
      ),
      executedQuantity: Number(order.executedQty ?? order.executeQty ?? 0),
      raw: order,
    };
  }

  private async signedRequest(
    credentials: ToobitCredentials,
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    parameters: Record<string, string | number | boolean> = {},
  ): Promise<any> {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({
      ...parameters,
      recvWindow: 5_000,
      timestamp: Date.now(),
    })) {
      query.append(key, String(value));
    }
    query.append(
      'signature',
      crypto
        .createHmac('sha256', credentials.apiSecret)
        .update(query.toString())
        .digest('hex'),
    );

    const response = await this.http.request({
      method,
      url: `${path}?${query.toString()}`,
      headers: { 'X-BB-APIKEY': credentials.apiKey },
    });
    return response.data;
  }

  private unwrap(value: any): any {
    return value?.data ?? value?.result ?? value;
  }

  private asArray(value: any): Record<string, any>[] {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.positions)) return value.positions;
    if (Array.isArray(value?.list)) return value.list;
    return [];
  }

  private number(value: unknown, field: string): number {
    const parsed = Number(value);

    if (value === null || value === undefined || value === '') {
      throw new Error(`Missing Toobit ${field}`);
    }

    if (!Number.isFinite(parsed)) {
      throw new Error(`Invalid Toobit ${field}`);
    }

    return parsed;
  }
}
