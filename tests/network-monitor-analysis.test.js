const test = require("node:test");
const assert = require("node:assert/strict");

const NetworkMonitor = require("../docs/network-monitor.js");
const NetworkMonitorAnalysis = require("../docs/network-monitor-analysis.js");

function sample(index, options) {
  const settings = options || {};
  const base = Date.parse("2026-11-30T00:00:00.000Z");
  const sampledAt = new Date(base + index * 1000).toISOString();

  return {
    id: "sample-" + index,
    sessionId: settings.sessionId || "session-1",
    roundId: index,
    targetId: settings.targetId || "target-a",
    targetName: settings.targetName || "目标 A",
    safeUrl: settings.safeUrl || "https://example.com/path",
    sampledAt,
    startedAt: sampledAt,
    completedAt: new Date(Date.parse(sampledAt) + 100).toISOString(),
    durationMs:
      settings.durationMs === undefined ? 100 + index : settings.durationMs,
    httpStatus:
      settings.httpStatus === undefined ? 200 : settings.httpStatus,
    responseReadable:
      settings.responseReadable === undefined
        ? true
        : settings.responseReadable,
    category: settings.category || "success",
    errorCategory: settings.errorCategory || null,
    requestMethod: "HEAD",
    redirected: false,
    finalUrl:
      settings.finalUrl === undefined
        ? "https://example.com/path"
        : settings.finalUrl,
  };
}

test("绝对变化和百分比变化计算正确", function () {
  assert.deepEqual(NetworkMonitorAnalysis.calculateChange(100, 120), {
    absolute: 20,
    percent: 20,
    percentUnavailable: false,
  });
  assert.deepEqual(NetworkMonitorAnalysis.calculateChange(0, 20), {
    absolute: 20,
    percent: null,
    percentUnavailable: true,
  });
  assert.deepEqual(NetworkMonitorAnalysis.calculateChange(null, 20), {
    absolute: null,
    percent: null,
    percentUnavailable: true,
  });
});

test("同一目标两个时间段统计对比正确", function () {
  const baseline = [
    sample(0, { durationMs: 100 }),
    sample(1, { durationMs: 200 }),
    sample(2, {
      category: "http-error",
      httpStatus: 503,
      durationMs: 300,
    }),
  ];
  const current = [
    sample(10, { durationMs: 50 }),
    sample(11, { durationMs: 150 }),
  ];
  const result = NetworkMonitorAnalysis.comparePeriods({
    targetId: "target-a",
    baselineSamples: baseline.concat(sample(3, { targetId: "target-b" })),
    currentSamples: current,
    baselineStartTime: "2026-11-30T00:00:00.000Z",
    baselineEndTime: "2026-11-30T01:00:00.000Z",
    currentStartTime: "2026-11-30T02:00:00.000Z",
    currentEndTime: "2026-11-30T03:00:00.000Z",
    monitorCore: NetworkMonitor,
  });

  assert.equal(result.baseline.statistics.sampleCount, 3);
  assert.equal(result.current.statistics.sampleCount, 2);
  assert.equal(result.baseline.statistics.averageDurationMs, 200);
  assert.equal(result.current.statistics.averageDurationMs, 100);
  assert.equal(result.changes.averageDurationMs.absolute, -100);
  assert.equal(result.changes.averageDurationMs.percent, -50);
  assert.equal(result.changes.sampleCount.absolute, -1);
  assert.equal(result.empty, false);
});

test("空时间段不会生成误导性百分比", function () {
  const result = NetworkMonitorAnalysis.comparePeriods({
    targetId: "target-a",
    baselineSamples: [],
    currentSamples: [sample(1)],
    monitorCore: NetworkMonitor,
  });

  assert.equal(result.empty, true);
  assert.equal(result.changes.averageDurationMs.percent, null);
  assert.equal(result.changes.averageDurationMs.percentUnavailable, true);
});

test("时间段比较必须显式选择同一个目标", function () {
  assert.throws(function () {
    NetworkMonitorAnalysis.comparePeriods({
      baselineSamples: [sample(1, { targetId: "a" })],
      currentSamples: [sample(2, { targetId: "b" })],
      monitorCore: NetworkMonitor,
    });
  }, /必须选择同一个目标/);
});

test("JSON 导出包含稳定字段和统计结果", function () {
  const payload = NetworkMonitorAnalysis.buildExportPayload({
    targets: [
      {
        id: "target-a",
        name: "目标 A",
        safeUrl: "https://example.com/path",
        createdAt: "2026-11-30T00:00:00.000Z",
        updatedAt: "2026-11-30T00:00:00.000Z",
      },
    ],
    sessions: [
      {
        id: "session-1",
        startedAt: "2026-11-30T00:00:00.000Z",
        endedAt: "2026-11-30T01:00:00.000Z",
        intervalMs: 30000,
        targetSnapshots: [],
        status: "stopped",
      },
    ],
    samples: [
      sample(1, { durationMs: 80 }),
      sample(2, { durationMs: 120 }),
    ],
    filters: {
      targetId: "target-a",
      startTime: "2026-11-30T00:00:00.000Z",
      endTime: "2026-12-01T00:00:00.000Z",
      preset: "24h",
    },
    now: function () {
      return Date.parse("2026-11-30T12:00:00.000Z");
    },
    monitorCore: NetworkMonitor,
  });

  assert.equal(payload.schemaVersion, "1.0");
  assert.equal(payload.exportedAt, "2026-11-30T12:00:00.000Z");
  assert.equal(payload.filters.targetId, "target-a");
  assert.equal(payload.targets.length, 1);
  assert.equal(payload.sessions.length, 1);
  assert.equal(payload.samples.length, 2);
  assert.equal(payload.statistics.overall.sampleCount, 2);
  assert.equal(payload.statistics.overall.averageDurationMs, 100);
  assert.equal(JSON.stringify(payload).includes("controller"), false);
  assert.equal(JSON.stringify(payload).includes("timer"), false);
});

test("JSON 导出再次脱敏 URL 和重定向地址", function () {
  const payload = NetworkMonitorAnalysis.buildExportPayload({
    targets: [
      {
        id: "target-a",
        name: "目标 A",
        safeUrl: "https://example.com/path?token=secret#fragment",
      },
    ],
    sessions: [],
    samples: [
      sample(1, {
        safeUrl: "https://example.com/path?token=secret",
        finalUrl: "https://example.com/final?secret=value#fragment",
      }),
    ],
    filters: {},
    monitorCore: NetworkMonitor,
  });
  const serialized = JSON.stringify(payload);

  assert.equal(serialized.includes("token=secret"), false);
  assert.equal(serialized.includes("secret=value"), false);
  assert.equal(serialized.includes("#fragment"), false);
  assert.equal(payload.targets[0].safeUrl, null);
  assert.equal(payload.samples[0].safeUrl, null);
  assert.equal(payload.samples[0].finalUrl, "https://example.com/final");
  assert.equal(serialized.includes("Error"), false);
});

test("筛选导出不包含同一会话中的其他目标", function () {
  const payload = NetworkMonitorAnalysis.buildExportPayload({
    targets: [
      {
        id: "target-a",
        name: "目标 A",
        safeUrl: "https://a.example/path",
      },
      {
        id: "target-b",
        name: "目标 B",
        safeUrl: "https://b.example/private",
      },
    ],
    sessions: [
      {
        id: "session-1",
        startedAt: "2026-11-30T00:00:00.000Z",
        endedAt: "2026-11-30T01:00:00.000Z",
        intervalMs: 30000,
        targetSnapshots: [
          { id: "target-a", name: "目标 A", safeUrl: "https://a.example/path" },
          { id: "target-b", name: "目标 B", safeUrl: "https://b.example/private" },
        ],
        status: "stopped",
      },
    ],
    samples: [sample(1, { targetId: "target-a", sessionId: "session-1" })],
    filters: { targetId: "target-a" },
    monitorCore: NetworkMonitor,
  });
  const serialized = JSON.stringify(payload);

  assert.equal(payload.targets.length, 1);
  assert.equal(payload.sessions.length, 1);
  assert.equal(payload.sessions[0].targetSnapshots.length, 1);
  assert.equal(payload.sessions[0].targetSnapshots[0].id, "target-a");
  assert.equal(serialized.includes("target-b"), false);
  assert.equal(serialized.includes("b.example"), false);
});

test("空导出数据仍有安全且合法的结构", function () {
  const payload = NetworkMonitorAnalysis.buildExportPayload({
    targets: [],
    sessions: [],
    samples: [],
    filters: {},
    monitorCore: NetworkMonitor,
  });

  assert.equal(payload.samples.length, 0);
  assert.equal(payload.statistics.overall.sampleCount, 0);
  assert.doesNotThrow(function () {
    JSON.parse(JSON.stringify(payload));
  });
});

test("导出文件名包含日期且使用 JSON 扩展名", function () {
  const fileName = NetworkMonitorAnalysis.buildExportFileName(
    "2026-11-30T12:00:00.000Z"
  );

  assert.equal(fileName.startsWith("network-monitor-history-2026-11-30T"), true);
  assert.equal(fileName.endsWith(".json"), true);
});
