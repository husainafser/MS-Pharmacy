# Build context must be the REPO ROOT, because the API bundles code shared from ../src:
#   docker build -f docker/api.Dockerfile -t ms-pharma-api .
FROM node:22-alpine AS build
WORKDIR /repo
COPY backend/package.json backend/package-lock.json ./backend/
RUN cd backend && npm ci
COPY api ./api
COPY src ./src
RUN cd backend && npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /repo/backend/dist ./dist
COPY backend/server.js ./server.js
USER node
EXPOSE 4000
CMD ["node", "server.js"]
