FROM oven/bun:1.5.0
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build
USER bun
CMD ["bun", "run", "start"]
