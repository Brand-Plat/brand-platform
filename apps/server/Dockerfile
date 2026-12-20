# S-001 arm A image. The build context is the `pnpm --filter @repo/s001-arm-nest deploy --prod` folder that
# `node spikes/s-001/bench/run.mjs --build` stages: tsc output in dist/ and production node_modules only.
FROM node:26.15.0-slim
ENV NODE_ENV=production
WORKDIR /app
COPY . .
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
