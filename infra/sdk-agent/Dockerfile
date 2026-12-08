FROM node:22-bookworm
RUN apt-get update \
  && apt-get install -y --no-install-recommends bubblewrap ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/agent
COPY package.json ./
RUN npm install --omit=dev
COPY entry.mjs import-check.mjs probe-net.mjs ./
USER node
WORKDIR /work
ENV NODE_USE_ENV_PROXY=1
CMD ["node", "/opt/agent/entry.mjs"]
