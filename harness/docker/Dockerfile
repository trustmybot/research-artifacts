ARG BASE_IMAGE
FROM --platform=linux/amd64 ${BASE_IMAGE}

RUN curl -fsSL -o /tmp/claude.tgz https://registry.npmjs.org/@anthropic-ai/claude-code-linux-x64/-/claude-code-linux-x64-2.1.311.tgz \
    && echo "4353c611f9a33063c5525348a15f1212bdc0085e4a7a81b8370b790003df1b56  /tmp/claude.tgz" | sha256sum -c - \
    && tar -xzf /tmp/claude.tgz -C /usr/local/bin --strip-components=1 package/claude \
    && rm /tmp/claude.tgz

RUN curl -fsSL -o /tmp/codex.tgz https://registry.npmjs.org/@openai/codex/-/codex-0.172.0-linux-x64.tgz \
    && echo "48a5ee5dba98c7745a48b8d72af84f91880fec5856269627328fd564f60d41a7  /tmp/codex.tgz" | sha256sum -c - \
    && mkdir -p /opt/codex \
    && tar -xzf /tmp/codex.tgz -C /opt/codex --strip-components=3 package/vendor/x86_64-unknown-linux-musl \
    && ln -s /opt/codex/bin/codex /usr/local/bin/codex \
    && rm /tmp/codex.tgz

# Node runs only gemini-cli; it stays off PATH so no reviewer gains a node binary.
RUN curl -fsSL -o /tmp/node.tgz https://nodejs.org/dist/v24.22.3/node-v24.22.3-linux-x64.tar.gz \
    && echo "061ec3e3062115705b56b51fa9cc330ab50d34b6969387d4e4b1a50c6809acc2  /tmp/node.tgz" | sha256sum -c - \
    && mkdir -p /opt/node \
    && tar -xzf /tmp/node.tgz -C /opt/node --strip-components=1 \
    && rm /tmp/node.tgz

RUN curl -fsSL -o /tmp/gemini.tgz https://registry.npmjs.org/@google/gemini-cli/-/gemini-cli-0.71.1.tgz \
    && echo "3381cebd8a58b43ab161fd9302d5b1f097ab2eb010278176e8afd3533d1c98bc  /tmp/gemini.tgz" | sha256sum -c - \
    && mkdir -p /opt/gemini-cli \
    && tar -xzf /tmp/gemini.tgz -C /opt/gemini-cli --strip-components=1 \
    && printf '#!/bin/sh\nexec /opt/node/bin/node /opt/gemini-cli/bundle/gemini.js "$@"\n' > /usr/local/bin/gemini \
    && chmod 755 /usr/local/bin/gemini \
    && rm /tmp/gemini.tgz

RUN curl -fsSL -o /tmp/cursor-agent.tgz https://downloads.cursor.com/lab/2026.11.22-e9042b2/linux/x64/agent-cli-package.tar.gz \
    && echo "7663b1c5d1b56e095ef8e23bef38d66df6cfd665c4873470214e0e411f0f97b3  /tmp/cursor-agent.tgz" | sha256sum -c - \
    && mkdir -p /opt/cursor-agent \
    && tar -xzf /tmp/cursor-agent.tgz -C /opt/cursor-agent --strip-components=1 \
    && ln -s /opt/cursor-agent/cursor-agent /usr/local/bin/agent \
    && rm /tmp/cursor-agent.tgz

WORKDIR /testbed
