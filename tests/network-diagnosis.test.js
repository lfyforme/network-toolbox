const test = require("node:test");
const assert = require("node:assert/strict");

const NetworkDiagnosis = require("../docs/network-diagnosis.js");

function dnsOutcome(recordType, options) {
  const settings = options || {};
  return {
    provider: "Cloudflare",
    providerId: "cloudflare",
    kind: settings.kind || "success",
    durationMs: settings.durationMs || 5,
    httpStatus: settings.httpStatus === undefined ? 200 : settings.httpStatus,
    dnsStatus: settings.dnsStatus === undefined ? 0 : settings.dnsStatus,
    answers:
      settings.answers ||
      [
        {
          name: "example.com",
          type: recordType,
          ttl: 60,
          data: recordType === "A" ? "203.0.113.10" : "example.com",
        },
      ],
    truncated: false,
    testedAt: "2026-11-30T00:00:00.000Z",
    error: settings.error || null,
  };
}

function httpOutcome(url, options) {
  const settings = options || {};
  return {
    safeUrl: url,
    requestMethod: "HEAD",
    fallbackUsed: false,
    fetchResolved: settings.fetchResolved === undefined
      ? true
      : settings.fetchResolved,
    responseReadable: settings.responseReadable === undefined
      ? true
      : settings.responseReadable,
    responseType: "cors",
    httpSuccess: settings.httpSuccess === undefined
      ? true
      : settings.httpSuccess,
    httpStatus: settings.httpStatus === undefined ? 200 : settings.httpStatus,
    durationMs: settings.durationMs || 8,
    finalUrl: settings.finalUrl || url,
    redirected: false,
    bodyValidated: false,
    scope: "response-headers-only",
    category: settings.category || "success",
    errorDetail: settings.errorDetail || null,
    timedOut: false,
    testedAt: "2026-11-30T00:00:00.000Z",
  };
}

function createModules(overrides) {
  const settings = overrides || {};
  const calls = {
    basic: [],
    comparison: [],
    diagnostics: [],
    http: [],
  };
  const providers = [
    { id: "cloudflare", name: "Cloudflare", protocol: "json" },
    { id: "google", name: "Google", protocol: "json" },
    { id: "quad9", name: "Quad9", protocol: "wire" },
  ];
  const dnsCompare = {
    DEFAULT_TIMEOUT_MS: 12000,
    DNS_PROVIDERS: providers,
    queryProvider: async function (provider, domain, recordType) {
      calls.basic.push({ provider, domain, recordType });
      if (settings.basicFailureType === recordType) {
        return dnsOutcome(recordType, {
          kind: "failed",
          dnsStatus: null,
          answers: [],
          error: { type: "timeout", message: "请求超时" },
        });
      }
      return dnsOutcome(recordType);
    },
    queryAllProviders: async function (options) {
      calls.comparison.push(options);
      return settings.comparisonOutcomes ||
        providers.map(function (provider) {
          return {
            ...dnsOutcome("A"),
            provider: provider.name,
            providerId: provider.id,
          };
        });
    },
  };
  const dnsDiagnostics = {
    runDnsDiagnostics: async function (options) {
      calls.diagnostics.push(options);
      return settings.diagnosticOutcomes ||
        providers.map(function (provider) {
          return {
            provider: provider.name,
            providerId: provider.id,
            requestSuccessful: true,
            requestStatus: "success",
            durationMs: 4,
            httpStatus: 200,
            dnsStatus: 0,
            dnsStatusName: "NOERROR",
            category: settings.diagnosticCategory || "success",
            errorDetail: null,
            testedAt: "2026-11-30T00:00:00.000Z",
          };
        });
    },
  };
  const httpCheck = {
    createCheckSession: function () {
      return {
        cancel: function () {
          if (settings.onHttpCancel) {
            settings.onHttpCancel();
          }
        },
        checkUrls: async function (urls, runOptions) {
          calls.http.push(urls);
          if (settings.httpPromise) {
            return settings.httpPromise(urls, runOptions);
          }
          if (runOptions && runOptions.onProgress) {
            runOptions.onProgress(1, urls.length);
          }
          return settings.httpOutcomes ||
            urls.map(function (url) {
              return httpOutcome(url);
            });
        },
      };
    },
  };

  return {
    calls,
    dnsCompare,
    dnsDiagnostics,
    httpCheck,
  };
}

test("域名规范化拒绝 URL、协议、端口和非法标签", function () {
  assert.deepEqual(NetworkDiagnosis.normalizeTarget("Example.COM."), {
    valid: true,
    target: "example.com",
    error: null,
  });

  for (const input of [
    "",
    "https://example.com",
    "example.com/path",
    "example.com:443",
    "example.com?token=secret",
    "user@example.com",
    "localhost",
    "-example.com",
    "example..com",
  ]) {
    assert.equal(NetworkDiagnosis.normalizeTarget(input).valid, false, input);
  }
});

test("完整诊断复用四个现有模块并生成综合报告", async function () {
  const modules = createModules();
  const updates = [];
  const result = await NetworkDiagnosis.runDiagnosis({
    target: "example.com",
    ...modules,
    onUpdate: function (update) {
      updates.push(update);
    },
  });

  assert.equal(result.target, "example.com");
  assert.equal(result.status, "completed");
  assert.equal(result.summary.status, "success");
  assert.equal(result.dnsResults.length, 6);
  assert.deepEqual(
    result.dnsResults.map((item) => item.recordType),
    ["A", "AAAA", "CNAME", "MX", "TXT", "NS"]
  );
  assert.equal(result.dnsComparison.length, 3);
  assert.equal(result.dnsDiagnostics.length, 3);
  assert.deepEqual(
    modules.calls.http[0],
    ["https://example.com/", "http://example.com/"]
  );
  assert.equal(modules.calls.diagnostics[0].domain, "example.com");
  assert.equal(modules.calls.comparison[0].recordType, "A");
  assert.equal(result.stageTimings.dnsResults.status, "success");
  assert.equal(result.stageTimings.dnsComparison.status, "success");
  assert.equal(result.stageTimings.dnsDiagnostics.status, "success");
  assert.equal(result.stageTimings.httpResults.status, "success");
  assert.equal(result.totalDurationMs >= 0, true);
  assert.equal(Number.isNaN(Date.parse(result.startedAt)), false);
  assert.equal(Number.isNaN(Date.parse(result.completedAt)), false);
  assert.equal(
    updates.some(function (update) {
      return update.type === "result" && update.stage === "dnsResults";
    }),
    true
  );
});

test("单个 DNS 服务失败只产生部分成功", async function () {
  const modules = createModules({
    comparisonOutcomes: [
      { ...dnsOutcome("A"), provider: "Cloudflare", providerId: "cloudflare" },
      {
        ...dnsOutcome("A", {
          kind: "failed",
          dnsStatus: null,
          answers: [],
          error: { type: "timeout", message: "请求超时" },
        }),
        provider: "Google",
        providerId: "google",
      },
      { ...dnsOutcome("A"), provider: "Quad9", providerId: "quad9" },
    ],
  });
  const result = await NetworkDiagnosis.runDiagnosis({
    target: "example.com",
    ...modules,
  });

  assert.equal(result.summary.status, "partial-success");
  assert.equal(result.stageTimings.dnsComparison.status, "partial-success");
  assert.equal(
    result.errors.some(function (error) {
      return error.stage === "dnsComparison" && error.provider === "Google";
    }),
    true
  );
});

test("HTTP 请求失败不会中断 DNS 结果", async function () {
  const modules = createModules({
    httpOutcomes: [
      httpOutcome("https://example.com/", {
        category: "browser-network-error",
        fetchResolved: false,
        responseReadable: false,
        httpStatus: null,
        httpSuccess: false,
        errorDetail: "浏览器网络错误",
      }),
      httpOutcome("http://example.com/", {
        category: "browser-network-error",
        fetchResolved: false,
        responseReadable: false,
        httpStatus: null,
        httpSuccess: false,
        errorDetail: "浏览器网络错误",
      }),
    ],
  });
  const result = await NetworkDiagnosis.runDiagnosis({
    target: "example.com",
    ...modules,
  });

  assert.equal(result.dnsResults.length, 6);
  assert.equal(result.httpResults.length, 2);
  assert.equal(result.stageTimings.httpResults.status, "failed");
  assert.equal(result.summary.status, "partial-success");
});

test("多个模块同时失败时仍保留所有结果和综合失败状态", async function () {
  const modules = createModules({
    basicFailureType: "A",
    comparisonOutcomes: [],
    diagnosticCategory: "browser-network-error",
    httpOutcomes: [
      httpOutcome("https://example.com/", {
        category: "timeout",
        fetchResolved: false,
        responseReadable: false,
        httpStatus: null,
        httpSuccess: false,
      }),
      httpOutcome("http://example.com/", {
        category: "timeout",
        fetchResolved: false,
        responseReadable: false,
        httpStatus: null,
        httpSuccess: false,
      }),
    ],
  });
  const result = await NetworkDiagnosis.runDiagnosis({
    target: "example.com",
    ...modules,
  });

  assert.equal(result.dnsResults.length, 6);
  assert.equal(result.dnsComparison.length, 0);
  assert.equal(result.dnsDiagnostics.length, 3);
  assert.equal(result.httpResults.length, 2);
  assert.equal(result.summary.status, "partial-success");
  assert.equal(result.stageTimings.dnsComparison.status, "failed");
  assert.equal(result.stageTimings.dnsDiagnostics.status, "failed");
  assert.equal(result.stageTimings.httpResults.status, "timeout");
});

test("全部阶段失败时返回 timeout", async function () {
  const modules = createModules({
    basicFailureType: "A",
  });
  modules.dnsCompare.queryProvider = async function (provider, domain, type) {
    return dnsOutcome(type, {
      kind: "failed",
      dnsStatus: null,
      answers: [],
      error: { type: "timeout", message: "请求超时" },
    });
  };
  modules.dnsCompare.queryAllProviders = async function () {
    return [
      {
        ...dnsOutcome("A", {
          kind: "failed",
          dnsStatus: null,
          answers: [],
          error: { type: "timeout", message: "请求超时" },
        }),
        provider: "Cloudflare",
        providerId: "cloudflare",
      },
    ];
  };
  modules.dnsDiagnostics.runDnsDiagnostics = async function () {
    return [
      {
        provider: "Cloudflare",
        providerId: "cloudflare",
        category: "timeout",
        requestSuccessful: false,
        httpStatus: null,
        dnsStatus: null,
        durationMs: 12000,
        errorDetail: "超时",
      },
    ];
  };
  modules.httpCheck.createCheckSession = function () {
    return {
      cancel: function () {},
      checkUrls: async function (urls) {
        return urls.map(function (url) {
          return httpOutcome(url, {
            category: "timeout",
            fetchResolved: false,
            responseReadable: false,
            httpStatus: null,
            httpSuccess: false,
          });
        });
      },
    };
  };

  const result = await NetworkDiagnosis.runDiagnosis({
    target: "example.com",
    ...modules,
  });

  assert.equal(result.summary.status, "timeout");
  assert.equal(
    Object.values(result.stageTimings).every(function (timing) {
      return timing.status === "timeout";
    }),
    true
  );
});

test("主动取消会中止旧诊断并返回 canceled 报告", async function () {
  let canceledHttp = false;
  const modules = createModules({
    onHttpCancel: function () {
      canceledHttp = true;
    },
    httpPromise: function () {
      return new Promise(function () {});
    },
  });
  modules.dnsCompare.queryProvider = function () {
    return new Promise(function () {});
  };
  modules.dnsCompare.queryAllProviders = function () {
    return new Promise(function () {});
  };
  modules.dnsDiagnostics.runDnsDiagnostics = function () {
    return new Promise(function () {});
  };

  const session = NetworkDiagnosis.startDiagnosis({
    target: "example.com",
    ...modules,
  });
  session.cancel();
  const result = await session.promise;

  assert.equal(result.status, "canceled");
  assert.equal(result.summary.status, "canceled");
  assert.equal(canceledHttp, true);
  assert.equal(
    Object.values(result.stageTimings).every(function (timing) {
      return timing.status === "canceled";
    }),
    true
  );
});

test("重复启动会取消旧诊断，新诊断结果独立", async function () {
  const first = createModules({
    httpPromise: function () {
      return new Promise(function () {});
    },
  });
  first.dnsCompare.queryProvider = function () {
    return new Promise(function () {});
  };
  first.dnsCompare.queryAllProviders = function () {
    return new Promise(function () {});
  };
  first.dnsDiagnostics.runDnsDiagnostics = function () {
    return new Promise(function () {});
  };
  const oldSession = NetworkDiagnosis.startDiagnosis({
    target: "old.example.com",
    ...first,
    diagnosisId: "old-diagnosis",
  });
  const second = createModules();
  const newSession = NetworkDiagnosis.startDiagnosis({
    target: "new.example.com",
    ...second,
    diagnosisId: "new-diagnosis",
  });
  const oldResult = await oldSession.promise;
  const newResult = await newSession.promise;

  assert.equal(oldResult.diagnosisId, "old-diagnosis");
  assert.equal(oldResult.status, "canceled");
  assert.equal(oldResult.target, "old.example.com");
  assert.equal(newResult.diagnosisId, "new-diagnosis");
  assert.equal(newResult.status, "completed");
  assert.equal(newResult.target, "new.example.com");
});

test("部分成功状态和阶段耗时正确", async function () {
  const modules = createModules({
    diagnosticCategory: "browser-network-error",
  });
  const result = await NetworkDiagnosis.runDiagnosis({
    target: "example.com",
    ...modules,
  });

  assert.equal(result.summary.status, "partial-success");
  for (const stage of [
    "dnsResults",
    "dnsComparison",
    "dnsDiagnostics",
    "httpResults",
  ]) {
    assert.equal(typeof result.stageTimings[stage].durationMs, "number");
    assert.equal(result.stageTimings[stage].durationMs >= 0, true);
    assert.equal(Number.isNaN(Date.parse(result.stageTimings[stage].startedAt)), false);
    assert.equal(Number.isNaN(Date.parse(result.stageTimings[stage].completedAt)), false);
  }
  assert.equal(result.totalDurationMs >= 0, true);
});

test("综合建议区分 NXDOMAIN、浏览器错误和 HEAD 范围", async function () {
  const modules = createModules({
    diagnosticOutcomes: [
      {
        provider: "Cloudflare",
        providerId: "cloudflare",
        requestSuccessful: true,
        requestStatus: "success",
        durationMs: 5,
        httpStatus: 200,
        dnsStatus: 3,
        dnsStatusName: "NXDOMAIN",
        category: "dns-error",
        errorDetail: "NXDOMAIN",
        testedAt: "2026-11-30T00:00:00.000Z",
      },
    ],
    httpOutcomes: [
      httpOutcome("https://example.com/"),
      httpOutcome("http://example.com/", {
        category: "browser-network-error",
        fetchResolved: false,
        responseReadable: false,
        httpStatus: null,
        httpSuccess: false,
        errorDetail: "浏览器网络错误",
      }),
    ],
  });
  const result = await NetworkDiagnosis.runDiagnosis({
    target: "example.com",
    ...modules,
  });
  const text = result.summary.recommendations.join(" ");

  assert.equal(text.includes("NXDOMAIN"), true);
  assert.equal(text.includes("浏览器网络错误"), true);
  assert.equal(text.includes("HEAD 成功只验证了响应头"), true);
});

test("DNS 记录和 HTTP 目标顺序稳定", async function () {
  const modules = createModules();
  const result = await NetworkDiagnosis.runDiagnosis({
    target: "example.com",
    ...modules,
  });

  assert.deepEqual(
    result.dnsResults.map((item) => item.recordType),
    NetworkDiagnosis.DNS_RECORD_TYPES
  );
  assert.deepEqual(
    result.httpResults.map((item) => item.safeUrl),
    ["https://example.com/", "http://example.com/"]
  );
});

test("报告复制和 JSON 导出会脱敏 URL", async function () {
  const modules = createModules({
    httpOutcomes: [
      httpOutcome("https://example.com/path?[查询参数已隐藏]", {
        finalUrl: "https://example.com/final?[查询参数已隐藏]",
      }),
      httpOutcome("http://example.com/", {
        category: "browser-network-error",
        fetchResolved: false,
        responseReadable: false,
        httpStatus: null,
        httpSuccess: false,
        errorDetail:
          "浏览器未能完成 https://example.com/private?token=secret#fragment",
      }),
    ],
  });
  const result = await NetworkDiagnosis.runDiagnosis({
    target: "example.com",
    ...modules,
  });
  const text = NetworkDiagnosis.buildCopyText(result);
  const json = NetworkDiagnosis.buildJsonReport(result);
  const serialized = JSON.stringify(json);

  assert.equal(text.includes("综合网络诊断报告"), true);
  assert.equal(text.includes("secret"), false);
  assert.equal(text.includes("fragment"), false);
  assert.equal(serialized.includes("secret"), false);
  assert.equal(serialized.includes("fragment"), false);
  assert.equal(json.schemaVersion, "1.0");
  assert.equal(json.diagnosisId, result.diagnosisId);
  assert.equal(json.dnsResults.length, 6);
  assert.doesNotThrow(function () {
    JSON.parse(serialized);
  });
});

test("JSON 报告不包含控制器或函数等不可序列化字段", async function () {
  const modules = createModules();
  const result = await NetworkDiagnosis.runDiagnosis({
    target: "example.com",
    ...modules,
  });
  const report = NetworkDiagnosis.buildJsonReport(result);

  assert.equal(JSON.stringify(report).includes("AbortController"), false);
  assert.equal(JSON.stringify(report).includes("controller"), false);
  assert.equal(JSON.stringify(report).includes("startedAtNumber"), false);
  assert.equal(typeof report, "object");
  assert.equal(Object.prototype.toString.call(report), "[object Object]");
});

test("JSON 导出文件名包含目标域名并排除查询参数", async function () {
  const modules = createModules();
  const result = await NetworkDiagnosis.runDiagnosis({
    target: "example.com",
    ...modules,
  });
  const fileName = NetworkDiagnosis.buildExportFileName(result);

  assert.equal(fileName.startsWith("network-diagnosis-example.com-"), true);
  assert.equal(fileName.endsWith(".json"), true);
  assert.equal(fileName.includes("?"), false);
  assert.equal(fileName.includes("#"), false);
});

test("无效目标不会启动网络请求", async function () {
  const modules = createModules();
  let called = false;
  modules.dnsCompare.queryProvider = async function () {
    called = true;
    return dnsOutcome("A");
  };

  assert.throws(function () {
    NetworkDiagnosis.createDiagnosisSession({
      target: "https://example.com/path",
      ...modules,
    });
  }, /只支持域名/);
  assert.equal(called, false);
});

test("fetch 适配器限制并发并响应取消", async function () {
  const controller = new AbortController();
  let active = 0;
  let maxActive = 0;
  const fetchImpl = function () {
    active += 1;
    maxActive = Math.max(maxActive, active);
    return new Promise(function (resolve, reject) {
      setTimeout(function () {
        active -= 1;
        resolve({ ok: true });
      }, 5);
    });
  };
  const adapter = NetworkDiagnosis.createFetchAdapter(
    fetchImpl,
    controller.signal,
    2
  );
  await Promise.all([
    adapter("https://example.com/1", {}),
    adapter("https://example.com/2", {}),
    adapter("https://example.com/3", {}),
    adapter("https://example.com/4", {}),
  ]);
  assert.equal(maxActive <= 2, true);

  const pending = adapter("https://example.com/slow", {});
  controller.abort();
  await assert.rejects(pending, function (error) {
    return error.name === "AbortError";
  });

  const preAborted = new AbortController();
  preAborted.abort();
  await assert.rejects(
    adapter("https://example.com/pre-aborted", {
      signal: preAborted.signal,
    }),
    function (error) {
      return error.name === "AbortError";
    }
  );
});
