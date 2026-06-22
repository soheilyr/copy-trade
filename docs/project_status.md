# 🚀 Crypto Telegram Trading Bot

> Stack: NextJS + NestJS + Prisma + PostgreSQL + GramJS + Docker  
> Exchange: Toobit  
> Status: Phase 2 (Telegram Connected ✅)

---

# 📌 Project Goal

Build a Telegram-based crypto signal trading bot that:

1. Monitors Telegram signal channels
2. Parses trading signals
3. Executes trades automatically on Toobit
4. Provides dashboard via NextJS

---

# 🏗 Current Architecture

Client (Swagger/Postman)
↓
NestJS API
↓
TelegramService (GramJS)
↓
Telegram MTProto API

Database:
PostgreSQL + Prisma

---

# ✅ Completed Phases

## ✅ Phase 1 — Backend Foundation

- [x] NestJS project setup
- [x] Prisma configured
- [x] PostgreSQL via Docker
- [x] Prisma migrations
- [x] Prisma seed
- [x] Base schema (User, TelegramAccount, etc.)
- [x] Swagger setup

---

## ✅ Phase 2 — Telegram Integration

### ✅ Login Flow Implemented

Endpoints:

- POST `/telegram/login/start`
- POST `/telegram/login/complete`
- GET `/telegram/accounts/:id/me`

### ✅ What Works

- Telegram login via GramJS
- phoneCodeHash handling
- 2FA support
- sessionString saved in DB
- Reconnect using stored session
- Swagger fully documented

### ✅ Database

`TelegramAccount` stores:

- phoneNumber
- sessionString
- status
- userId

---

# 🔜 Next Phase

## 🚧 Phase 3 — Channel Monitoring

Goal:

- Register Telegram channels
- Listen to new messages
- Save raw messages in DB
- Prepare for signal parsing

Planned tables:

- SignalChannel
- SignalMessage
- ParsedSignal

---

# 🧠 Technical Decisions So Far

- Using GramJS (MTProto) instead of Bot API
- Session-based authentication
- One TelegramAccount per User
- Prisma ORM
- Swagger-first API testing

---

# 🐞 Known Issues / Notes

- LoginClients stored in memory (temporary)
- No auth system yet (userId hardcoded = 1)
- API secrets not encrypted yet
- No reconnect strategy for listener yet

---

# 📅 Daily Log

## 2026-06-15

✅ Telegram login fully working  
✅ Swagger completed  
✅ Session persistence confirmed

Next: Channel listener implementation.

---

# 🎯 Long-Term Roadmap

Phase 1 ✅ Backend Core  
Phase 2 ✅ Telegram Login  
Phase 3 ⏳ Channel Listener  
Phase 4 ⏳ Signal Parser  
Phase 5 ⏳ Toobit API Integration  
Phase 6 ⏳ Risk Engine  
Phase 7 ⏳ NextJS Dashboard  
Phase 8 ⏳ Production Deployment

---

# 🧩 Environment Variables

DATABASE_URL=
TELEGRAM_API_ID=
TELEGRAM_API_HASH=

---

# 💡 Future Improvements

- Encrypt sessionString
- Add JWT auth system
- Multi-user support
- Worker queue (BullMQ)
- Logging system (Pino)
- Error monitoring (Sentry)
