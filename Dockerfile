FROM node:20-alpine

RUN apk add --no-cache openssl libc6-compat

WORKDIR /app

# Prisma schema debe existir antes de npm ci (evita postinstall sin schema)
COPY package.json package-lock.json ./
COPY prisma ./prisma/

RUN npm ci

COPY . .

RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["sh", "-c", "npx prisma migrate deploy --schema=prisma/schema.prisma && npm start"]
