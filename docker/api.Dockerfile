# Build context must be the REPO ROOT, because the API bundles code shared from ../src:
#   docker build -f docker/api.Dockerfile -t ms-pharma-api .
FROM node:22-alpine AS build
WORKDIR /repo
COPY api/package.json api/package-lock.json ./api/
RUN cd api && npm ci
COPY api ./api
COPY src ./src
RUN cd api && npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY api/package.json api/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /repo/api/dist ./dist
USER node
EXPOSE 4000
CMD ["node", "dist/server.js"]
