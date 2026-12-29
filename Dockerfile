FROM node:20-alpine AS builder

WORKDIR /app

RUN apk add --no-cache python3 make g++

COPY package*.json ./
COPY prisma ./prisma/

RUN npm install
RUN npm install -g @nestjs/cli
RUN npx prisma generate

COPY . .
RUN npm run build



FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

RUN apk add --no-cache python3 make g++

COPY package*.json ./
RUN npm install --omit=dev

RUN npm install -g prisma@6

COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src/templates ./templates

RUN mkdir -p ./uploads

EXPOSE 3000

CMD ["sh", "-c", "prisma migrate deploy && node dist/src/main.js"]