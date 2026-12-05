// import { Injectable } from "@nestjs/common";

// @Injectable()
// export class ToobitService {
//   constructor(private readonly http: HttpService) {}

//   private apiKey = process.env.TOOBIT_API_KEY;
//   private secret = process.env.TOOBIT_SECRET;

// //   async placeMarketOrder(signal: SignalMessage) {
// //     const timestamp = Date.now();

// //     const body = {
// //       symbol: signal.pair,
// //       side: signal.position === 'BUY' ? 'BUY' : 'SELL',
// //       type: 'MARKET',
// //       quantity: this.calculatePositionSize(signal),
// //       timestamp,
// //     };

// //     const queryString = new URLSearchParams(body as any).toString();

// //     const signature = crypto
// //       .createHmac('sha256', this.secret)
// //       .update(queryString)
// //       .digest('hex');

// //     const response = await axios.post(
// //       `https://api.toobit.com/api/v1/order?${queryString}&signature=${signature}`,
// //       {},
// //       {
// //         headers: {
// //           'X-MBX-APIKEY': this.apiKey,
// //         },
// //       },
// //     );

// //     return response.data;
// //   }
// }
