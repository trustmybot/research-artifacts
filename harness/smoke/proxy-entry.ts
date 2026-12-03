import {
  parseProxyTargets,
  PROXY_PORT,
  PROXY_READY_LINE,
  PROXY_TARGETS_ENV,
  startAllowlistProxy,
} from "./allowlist-proxy.ts";

const targets = parseProxyTargets(process.env[PROXY_TARGETS_ENV]);
if (targets.length === 0) {
  process.stderr.write(`${PROXY_TARGETS_ENV} must list at least one host:port target\n`);
  process.exit(1);
}
await startAllowlistProxy({ host: "0.0.0.0", port: PROXY_PORT, targets, logPath: "/dev/stdout" });
process.stderr.write(`${PROXY_READY_LINE}\n`);
