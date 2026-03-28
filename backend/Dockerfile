FROM node:20-alpine

RUN apk add --no-cache curl

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .

RUN mkdir -p /data/attachments /logs

EXPOSE 3001 25 465 587 2525

CMD ["node", "src/server.js"]
