import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { connect, createServer, type AddressInfo, type Server, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";

import { resourceNames } from "../gcp/common.ts";
import { openClosedNetwork, scrubber, type DockerCli, type DockerHost } from "../network.ts";
import { claude } from "../providers/claude.ts";
import { egressTarget, type Provider } from "../providers/index.ts";
import { dockerDeps } from "../run-review.ts";
import { dockerModelExecArgs, type ExecResult } from "../runners.ts";
import {
  isAllowedTarget,
  parseProxyTargets,
  PROXY_READY_LINE,
  PROXY_TARGETS_ENV,
  startAllowlistProxy,
  type AllowlistProxy,
} from "../smoke/allowlist-proxy.ts";
import { openDockerNetwork } from "../smoke/run-batch.ts";
import { loadFakeSources, REPO_ROOT } from "../sources.ts";

const SECOND: Provider = {
  ...claude,
  name: "second",
  apiKeyEnv: "SECOND_API_KEY",
  baseUrlEnv: "SECOND_BASE_URL",
  egressHost: "api.second-model.test",
};
const FIRST_SECRET = "first-key-value-never-logged";
const SECOND_SECRET = "second-key-value-never-logged";
const BOTH_KEYS = { [claude.apiKeyEnv]: FIRST_SECRET, [SECOND.apiKeyEnv]: SECOND_SECRET };
const NAME = "cr-egress-net";
const NAMES = resourceNames("cr-effort-claude-opus-5.5", "egress");

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "cr-egress-"));
}

function recordingDocker(logsStdout = "") {
  const calls: string[][] = [];
  const docker: DockerCli = async (args) => {
    calls.push(args);
    const logs = args[0] === "logs" ? { stdout: logsStdout, stderr: `${PROXY_READY_LINE}\n` } : {};
    return { code: 0, stdout: "", stderr: "", ...logs } satisfies ExecResult;
  };
  const host: DockerHost = { docker, followLogs: () => async () => {}, isAlive: () => true };
  return { calls, host };
}

function proxyRun(calls: string[][]): string[] {
  const run = calls.find((args) => args[0] === "run");
  assert.ok(run, "the proxy container was started");
  return run;
}

function envAfterFlags(args: string[]): string[] {
  return args.flatMap((arg, index) => (index > 0 && args[index - 1] === "--env" ? [arg] : []));
}

function listen(server: Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve((server.address() as AddressInfo).port));
  });
}

function exchange(proxyUrl: string, target: string): Promise<{ text: string; socket: Socket }> {
  const { hostname, port } = new URL(proxyUrl);
  return new Promise((resolve, reject) => {
    const socket = connect(Number(port), hostname, () => {
      socket.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`);
    });
    socket.once("data", (chunk) => resolve({ text: chunk.toString("utf8"), socket }));
    socket.once("error", reject);
  });
}

function runEntry(env: NodeJS.ProcessEnv) {
  const { [PROXY_TARGETS_ENV]: _inherited, ...base } = process.env;
  return spawnSync(process.execPath, [join(REPO_ROOT, "harness", "smoke", "proxy-entry.ts")], {
    encoding: "utf8",
    env: { ...base, ...env },
    timeout: 10_000,
  });
}

describe("SC1: the proxy admits exactly the targets it is given", () => {
  let echo: Server;
  let proxy: AllowlistProxy;
  const dialed: Array<[string, number]> = [];
  const targets = [egressTarget(claude), egressTarget(SECOND)];

  before(async () => {
    echo = createServer((socket) => socket.on("data", (data) => socket.write(data)));
    const echoPort = await listen(echo);
    proxy = await startAllowlistProxy({
      host: "127.0.0.1",
      targets,
      logPath: join(tempDir(), "proxy.log"),
      dial: (host, port) => {
        dialed.push([host, port]);
        return connect(echoPort, "127.0.0.1");
      },
    });
  });

  after(async () => {
    await proxy?.close();
    await new Promise((resolve) => echo.close(resolve));
  });

  for (const target of [egressTarget(claude), egressTarget(SECOND).toUpperCase()]) {
    test(`admits ${target} and dials that host`, async () => {
      const { text, socket } = await exchange(proxy.url, target);
      socket.destroy();
      assert.match(text, /^HTTP\/1\.1 200/);
      const [host, port] = target.toLowerCase().split(":");
      assert.deepEqual(dialed.at(-1), [host, Number(port)]);
    });
  }

  for (const target of ["github.com:443", "api.second-model.test:80", "api.second-model.test.evil.example:443"]) {
    test(`refuses ${target} without dialing`, async () => {
      const before = dialed.length;
      const { text, socket } = await exchange(proxy.url, target);
      socket.destroy();
      assert.match(text, /^HTTP\/1\.1 403/);
      assert.equal(dialed.length, before);
    });
  }

  test("an empty allowlist admits nothing", () => {
    assert.ok(!isAllowedTarget(egressTarget(claude), []));
  });

  test("the targets env parses to lowercase host:port entries and rejects anything else", () => {
    assert.deepEqual(parseProxyTargets("API.anthropic.com:443, api.second-model.test:443"), targets);
    assert.deepEqual(parseProxyTargets(undefined), []);
    assert.deepEqual(parseProxyTargets(" , "), []);
    for (const bad of ["api.anthropic.com", "https://api.anthropic.com:443", "a.example:443/x", "*.example:443"]) {
      assert.throws(() => parseProxyTargets(bad), /is not a host:port target/, bad);
    }
  });

  for (const [why, env] of [
    ["is missing", {}],
    ["is empty", { [PROXY_TARGETS_ENV]: "" }],
    ["lists only separators", { [PROXY_TARGETS_ENV]: ", ," }],
    ["is malformed", { [PROXY_TARGETS_ENV]: "api.anthropic.com" }],
  ] as const) {
    test(`proxy-entry exits non-zero and never reports ready when ${PROXY_TARGETS_ENV} ${why}`, () => {
      const result = runEntry(env);
      assert.notEqual(result.status, 0, result.stderr);
      assert.equal(result.signal, null, "it exited on its own instead of running until the timeout");
      assert.ok(!result.stderr.includes(PROXY_READY_LINE));
      assert.match(result.stderr, new RegExp(PROXY_TARGETS_ENV));
    });
  }
});

describe("SC2: a batch spanning two providers", () => {
  test("allows both egress targets, passes both key envs and redacts both keys", async () => {
    const { calls, host } = recordingDocker(`attempt ${FIRST_SECRET} ${SECOND_SECRET}\n`);
    const outDir = tempDir();
    const network = await openClosedNetwork(
      { name: NAME, outDir, env: BOTH_KEYS, providers: [claude, SECOND] },
      host,
    );

    assert.ok(
      envAfterFlags(proxyRun(calls)).includes(`${PROXY_TARGETS_ENV}=api.anthropic.com:443,api.second-model.test:443`),
    );

    const { model } = dockerDeps(BOTH_KEYS, NAMES, NAME, network).createRunners(loadFakeSources());
    const exec = model.command(["reviewer"]);
    assert.deepEqual(envAfterFlags(exec).slice(0, 2), [claude.apiKeyEnv, SECOND.apiKeyEnv]);
    assert.ok(!exec.some((arg) => arg.includes(FIRST_SECRET) || arg.includes(SECOND_SECRET)));

    const scrub = scrubber(BOTH_KEYS, network.providers);
    assert.equal(scrub(`a ${FIRST_SECRET} b ${SECOND_SECRET}`), "a [REDACTED] b [REDACTED]");

    await network.close();
    assert.equal(readFileSync(join(outDir, "proxy.log"), "utf8"), "attempt [REDACTED] [REDACTED]\n");
  });

  test("F985-1: a key that contains another key is redacted whole, in either provider order", () => {
    const shorter = "abc-key";
    const longer = `xx-${shorter}-yy`;
    for (const providers of [[claude, SECOND], [SECOND, claude]]) {
      for (const env of [
        { [claude.apiKeyEnv]: shorter, [SECOND.apiKeyEnv]: longer },
        { [claude.apiKeyEnv]: longer, [SECOND.apiKeyEnv]: shorter },
      ]) {
        assert.equal(scrubber(env, providers)(`a ${longer} b ${shorter} c`), "a [REDACTED] b [REDACTED] c");
      }
    }
  });

  test("a provider listed twice yields one target and one key env", async () => {
    const { calls, host } = recordingDocker();
    const network = await openClosedNetwork(
      { name: NAME, outDir: tempDir(), env: {}, providers: [claude, SECOND, claude] },
      host,
    );
    assert.ok(
      envAfterFlags(proxyRun(calls)).includes(`${PROXY_TARGETS_ENV}=api.anthropic.com:443,api.second-model.test:443`),
    );
    const keys = envAfterFlags(dockerModelExecArgs("c", ["reviewer"], {}, network.providers)).filter(
      (arg) => !arg.includes("="),
    );
    assert.deepEqual(keys, [claude.apiKeyEnv, SECOND.apiKeyEnv]);
    await network.close();
  });

  test("a network with no provider refuses to open before touching Docker", async () => {
    const { calls, host } = recordingDocker();
    await assert.rejects(
      openClosedNetwork({ name: NAME, outDir: tempDir(), env: {}, providers: [] }, host),
      /at least one model provider/,
    );
    assert.deepEqual(calls, []);
  });

  test("the batch network allows the providers of its --models cells", async () => {
    const { calls, host } = recordingDocker();
    const network = await openDockerNetwork(
      {
        runId: "r1",
        condition: "cr-effort-claude-opus-5.5",
        outDir: tempDir(),
        models: [
          { model: "claude-opus-5-5", effort: null },
          { model: "claude-sonnet-5-5", effort: "low" },
        ],
      },
      {},
      host,
    );
    assert.ok(envAfterFlags(proxyRun(calls)).includes(`${PROXY_TARGETS_ENV}=${egressTarget(claude)}`));
    await network.close();
  });
});
