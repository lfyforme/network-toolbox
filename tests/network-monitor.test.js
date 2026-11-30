const test = require("node:test");
const assert = require("node:assert/strict");

const HttpCheck = require("../docs/http-check.js");
const NetworkMonitor = require("../docs/network-monitor.js");

function createFakeClock() {
  let currentTime = 0;
  let nextId = 1;
  const timers = new Map();

  function setTimeoutImpl(callback, delay) {
    const id = nextId;
    nextId += 1;
    timers.set(id, {
      id,
      dueAt: currentTime + Math.max(0, delay || 0),
      callback,
    });
    return id;
  }

  function clearTimeoutImpl(id) {
    timers.delete(id);
  }

  function nextTimer() {
    return Array.from(timers.values()).sort(function (left, right) {
      return left.dueAt - right.dueAt || left.id - right.id;
    })[0];
  }

  function fireNext() {
    const timer = nextTimer();

    if (!timer) {
      return Promise.resolve(undefined);
    }

    currentTime = timer.dueAt;
    timers.delete(timer.id);
    return Promise.resolve().then(timer.callback);
  }

  async function advanceBy(milliseconds) {
    const targetTime = currentTime + milliseconds;
    let timer = nextTimer();

    while (timer && timer.dueAt <= targetTime) {
      currentTime = timer.dueAt;
      timers.delete(timer.id);
      await Promise.resolve().then(timer.callback);
      timer = nextTimer();
    }

    currentTime = targetTime;
  }

  return {
    now: function () {
      return currentTime;
    },
    setTimeoutImpl,
    clearTimeoutImpl,
    fireNext,
    advanceBy,
    tick: function (milliseconds) {
      currentTime += milliseconds;
    },
    pendingCount: function () {
      return timers.size;
    },
    nextDelay: function () {
      const timer = nextTimer();
      return timer ? timer.dueAt - currentTime : null;
    },
  };
}

function httpResult(url, options) {
  const settings = options || {};
  const category = settings.category || "success";
  const httpStatus =
    settings.httpStatus === undefined
      ? category === "success"
        ? 200
        : null
      : settings.httpStatus;

  return {
    safeUrl: url,
    requestMethod: "HEAD",
    fallbackUsed: false,
    fetchResolved:
      settings.fetchResolved === undefined
        ? category !== "browser-network-error" &&
          category !== "timeout" &&
          category !== "aborted"
        : settings.fetchResolved,
    responseReadable:
      settings.responseReadable === undefined
        ? category === "success" || category === "http-error"
        : settings.responseReadable,
    responseType: settings.responseType || "cors",
    httpSuccess: category === "success",
    httpStatus,
    durationMs: settings.durationMs === undefined ? 10 : settings.durationMs,
    finalUrl: url,
    redirected: false,
    bodyValidated: false,
    scope: "response-headers-only",
    category,
    errorDetail:
      category === "success" ? null : settings.errorDetail || category,
    timedOut: category === "timeout",
    testedAt:
      settings.testedAt || new Date(settings.now || 0).toISOString(),
  };
}

function createFakeHttpCheck(checkUrlsImpl) {
  const sessions = [];
  const module = {
    createCheckSession: function (options) {
      const session = {
        options,
        canceled: false,
        urls: null,
        cancel: function () {
          session.canceled = true;
        },
        checkUrls: async function (urls, runOptions) {
          session.urls = urls;
          return checkUrlsImpl(urls, runOptions || {}, session);
        },
      };
      sessions.push(session);
      return session;
    },
  };

  return { module, sessions };
}

function createMonitor(options) {
  const settings = options || {};
  const clock = settings.clock || createFakeClock();
  const fakeHttp = settings.fakeHttp;
  const targets =
    settings.targets ||
    [
      {
        name: "主站",
        url: "https://example.com/",
      },
    ];
  let id = 0;
  const monitor = NetworkMonitor.createMonitorSession({
    targets,
    intervalMs: settings.intervalMs || 5000,
    httpCheck: fakeHttp.module,
    setTimeoutImpl: clock.setTimeoutImpl,
    clearTimeoutImpl: clock.clearTimeoutImpl,
    now: clock.now,
    idFactory: function () {
      id += 1;
      return "test-id-" + id;
    },
    sessionId: settings.sessionId || "session-test",
    onSample: settings.onSample,
    onRoundStart: settings.onRoundStart,
    onRoundComplete: settings.onRoundComplete,
    onError: settings.onError,
    onStateChange: settings.onStateChange,
    timeoutMs: settings.timeoutMs,
  });

  return { monitor, clock };
}

test("目标校验支持 HTTP/HTTPS 并拒绝不安全 URL", function () {
  assert.deepEqual(
    NetworkMonitor.normalizeTargetUrl("https://example.com/path"),
    {
      valid: true,
      url: "https://example.com/path",
      error: null,
      code: null,
    }
  );
  assert.equal(
    NetworkMonitor.normalizeTargetUrl("http://example.com").valid,
    true
  );

  const invalid = [
    ["", "TARGET_URL_EMPTY"],
    ["not-a-url", "TARGET_URL_INVALID"],
    ["ftp://example.com/file", "TARGET_PROTOCOL_INVALID"],
    ["https://user:pass@example.com/", "TARGET_CREDENTIALS_INVALID"],
    ["https://user@example.com/", "TARGET_CREDENTIALS_INVALID"],
    ["https://example.com/?token=secret", "TARGET_QUERY_INVALID"],
  ];

  invalid.forEach(function (entry) {
    const result = NetworkMonitor.normalizeTargetUrl(entry[0]);
    assert.equal(result.valid, false, entry[0]);
    assert.equal(result.code, entry[1], entry[0]);
  });
});

test("自动移除 fragment 并按规范化 URL 去重", function () {
  let id = 0;
  const targets = NetworkMonitor.normalizeTargets(
    [
      {
        name: "目标一",
        url: "https://example.com/path#section",
      },
      {
        name: "重复目标",
        url: "https://example.com/path#other",
      },
      {
        name: "目标二",
        url: "https://example.org/",
      },
    ],
    {
      now: function () {
        return 0;
      },
      idFactory: function () {
        id += 1;
        return "target-" + id;
      },
    }
  );

  assert.equal(targets.length, 2);
  assert.equal(targets[0].url, "https://example.com/path");
  assert.equal(targets[1].url, "https://example.org/");
});

test("目标列表拒绝空列表和超过十个目标", function () {
  assert.throws(
    function () {
      NetworkMonitor.normalizeTargets([]);
    },
    /至少添加一个/
  );

  const elevenTargets = Array.from({ length: 11 }, function (_, index) {
    return {
      name: "目标 " + index,
      url: "https://example.com/" + index,
    };
  });

  assert.throws(
    function () {
      NetworkMonitor.normalizeTargets(elevenTargets);
    },
    /最多添加 10 个/
  );
});

test("采样间隔只接受 5、10、30、60 秒并默认 30 秒", function () {
  assert.deepEqual(NetworkMonitor.SUPPORTED_INTERVALS, [
    5000,
    10000,
    30000,
    60000,
  ]);

  const fakeHttp = createFakeHttpCheck(function (urls) {
    return [httpResult(urls[0])];
  });
  const clock = createFakeClock();
  const monitor = NetworkMonitor.createMonitorSession({
    targets: [{ name: "默认", url: "https://example.com/" }],
    intervalMs: 7000,
    httpCheck: fakeHttp.module,
    setTimeoutImpl: clock.setTimeoutImpl,
    clearTimeoutImpl: clock.clearTimeoutImpl,
    now: clock.now,
  });

  assert.equal(monitor.intervalMs, 30000);
  assert.equal(monitor.getState().status, "idle");
});

test("空统计返回安全结果", function () {
  assert.deepEqual(NetworkMonitor.calculateStatistics([]), {
    sampleCount: 0,
    latencySampleCount: 0,
    successCount: 0,
    failureCount: 0,
    averageDurationMs: null,
    minDurationMs: null,
    maxDurationMs: null,
    medianDurationMs: null,
    p95DurationMs: null,
    successRate: 0,
    failureRate: 0,
    timeoutCount: 0,
    consecutiveFailures: 0,
    standardDeviationMs: null,
  });
});

test("单样本统计标准差为零", function () {
  const stats = NetworkMonitor.calculateStatistics([
    {
      category: "success",
      responseReadable: true,
      durationMs: 120,
      completedAt: "2026-11-30T00:00:00.000Z",
    },
  ]);

  assert.equal(stats.sampleCount, 1);
  assert.equal(stats.averageDurationMs, 120);
  assert.equal(stats.medianDurationMs, 120);
  assert.equal(stats.p95DurationMs, 120);
  assert.equal(stats.standardDeviationMs, 0);
  assert.equal(stats.successRate, 100);
  assert.equal(stats.failureRate, 0);
});

test("中位数、P95 和总体标准差计算正确", function () {
  const samples = [100, 200, 300, 400].map(function (durationMs, index) {
    return {
      category: "success",
      responseReadable: true,
      durationMs,
      completedAt:
        "2026-11-30T00:00:0" + index + ".000Z",
    };
  });
  const stats = NetworkMonitor.calculateStatistics(samples);

  assert.equal(stats.averageDurationMs, 250);
  assert.equal(stats.minDurationMs, 100);
  assert.equal(stats.maxDurationMs, 400);
  assert.equal(stats.medianDurationMs, 250);
  assert.equal(stats.p95DurationMs, 400);
  assert.equal(stats.standardDeviationMs, 111.8);
});

test("奇数中位数和 4xx/5xx 延迟统计正确", function () {
  const samples = [
    {
      category: "success",
      responseReadable: true,
      durationMs: 300,
      completedAt: "2026-11-30T00:00:01.000Z",
    },
    {
      category: "http-error",
      responseReadable: true,
      httpStatus: 404,
      durationMs: 100,
      completedAt: "2026-11-30T00:00:02.000Z",
    },
    {
      category: "http-error",
      responseReadable: true,
      httpStatus: 503,
      durationMs: 200,
      completedAt: "2026-11-30T00:00:03.000Z",
    },
    {
      category: "browser-network-error",
      responseReadable: false,
      durationMs: 900,
      completedAt: "2026-11-30T00:00:04.000Z",
    },
  ];
  const stats = NetworkMonitor.calculateStatistics(samples);

  assert.equal(stats.latencySampleCount, 3);
  assert.equal(stats.medianDurationMs, 200);
  assert.equal(stats.p95DurationMs, 300);
  assert.equal(stats.successCount, 1);
  assert.equal(stats.failureCount, 3);
  assert.equal(stats.successRate, 25);
  assert.equal(stats.failureRate, 75);
});

test("超时、失败率和连续失败计算正确", function () {
  const samples = [
    {
      category: "success",
      responseReadable: true,
      durationMs: 80,
      completedAt: "2026-11-30T00:00:01.000Z",
    },
    {
      category: "http-error",
      responseReadable: true,
      durationMs: 120,
      completedAt: "2026-11-30T00:00:02.000Z",
    },
    {
      category: "timeout",
      responseReadable: false,
      durationMs: 12000,
      completedAt: "2026-11-30T00:00:03.000Z",
    },
    {
      category: "browser-network-error",
      responseReadable: false,
      durationMs: 500,
      completedAt: "2026-11-30T00:00:04.000Z",
    },
  ];
  const stats = NetworkMonitor.calculateStatistics(samples);

  assert.equal(stats.sampleCount, 4);
  assert.equal(stats.timeoutCount, 1);
  assert.equal(stats.consecutiveFailures, 3);
  assert.equal(stats.successRate, 25);
  assert.equal(stats.failureRate, 75);
});

test("取消样本不参与成功率和失败率且统计不修改输入", function () {
  const samples = [
    {
      category: "success",
      responseReadable: true,
      durationMs: 100,
      completedAt: "2026-11-30T00:00:01.000Z",
    },
    {
      category: "aborted",
      responseReadable: false,
      durationMs: 20,
      completedAt: "2026-11-30T00:00:02.000Z",
    },
    {
      category: "http-error",
      responseReadable: true,
      durationMs: 200,
      completedAt: "2026-11-30T00:00:03.000Z",
    },
  ];
  const original = JSON.stringify(samples);
  const stats = NetworkMonitor.calculateStatistics(samples);

  assert.equal(stats.sampleCount, 2);
  assert.equal(stats.successRate, 50);
  assert.equal(stats.failureRate, 50);
  assert.equal(stats.latencySampleCount, 2);
  assert.equal(JSON.stringify(samples), original);
});

test("单目标和多目标正常采样保持目标顺序", async function () {
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return urls.map(function (url) {
      return httpResult(url);
    });
  });
  const completed = [];
  const { monitor, clock } = createMonitor({
    fakeHttp,
    targets: [
      { name: "第一", url: "https://example.com/" },
      { name: "第二", url: "https://example.org/" },
    ],
    onRoundComplete: function (round) {
      completed.push(round);
    },
  });

  assert.equal(monitor.start(), true);
  await clock.fireNext();

  const samples = monitor.getSamples();
  assert.equal(samples.length, 2);
  assert.deepEqual(
    samples.map(function (sample) {
      return sample.targetName;
    }),
    ["第一", "第二"]
  );
  assert.equal(samples.every((sample) => sample.category === "success"), true);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].samples.length, 2);
  assert.equal(monitor.getStatistics().overall.successRate, 100);
});

test("采样回调不能修改监测核心内部样本", async function () {
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return [httpResult(urls[0])];
  });
  const { monitor, clock } = createMonitor({
    fakeHttp,
    onSample: function (sample) {
      sample.category = "timeout";
      sample.durationMs = 99999;
    },
  });

  monitor.start();
  await clock.fireNext();

  assert.equal(monitor.getSamples()[0].category, "success");
  assert.equal(monitor.getSamples()[0].durationMs, 10);
});

test("单目标失败和全部失败均生成样本", async function () {
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return urls.map(function (url, index) {
      return httpResult(url, {
        category: index === 0 ? "browser-network-error" : "timeout",
        responseReadable: false,
        durationMs: index === 0 ? 10 : 12000,
      });
    });
  });
  const { monitor, clock } = createMonitor({
    fakeHttp,
    targets: [
      { name: "失败", url: "https://example.com/" },
      { name: "超时", url: "https://example.org/" },
    ],
  });

  monitor.start();
  await clock.fireNext();
  const samples = monitor.getSamples();
  const stats = monitor.getStatistics().overall;

  assert.deepEqual(
    samples.map((sample) => sample.category),
    ["browser-network-error", "timeout"]
  );
  assert.equal(stats.successRate, 0);
  assert.equal(stats.failureRate, 100);
  assert.equal(stats.timeoutCount, 1);
});

test("单目标请求失败仍生成一条失败样本", async function () {
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return [
      httpResult(urls[0], {
        category: "browser-network-error",
        responseReadable: false,
      }),
    ];
  });
  const { monitor, clock } = createMonitor({ fakeHttp });

  monitor.start();
  await clock.fireNext();

  assert.equal(monitor.getSamples().length, 1);
  assert.equal(monitor.getSamples()[0].category, "browser-network-error");
  assert.equal(monitor.getSamples()[0].errorCategory, "browser-network-error");
  assert.equal(monitor.getStatistics().overall.failureRate, 100);
});

test("重复目标 ID 被拒绝", function () {
  assert.throws(
    function () {
      NetworkMonitor.normalizeTargets([
        { id: "same-id", name: "一", url: "https://example.com/" },
        { id: "same-id", name: "二", url: "https://example.org/" },
      ]);
    },
    /ID 不能重复/
  );
});

test("部分成功统计正确", async function () {
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return [
      httpResult(urls[0], { category: "success" }),
      httpResult(urls[1], {
        category: "http-error",
        httpStatus: 503,
        responseReadable: true,
      }),
    ];
  });
  const { monitor, clock } = createMonitor({
    fakeHttp,
    targets: [
      { name: "成功", url: "https://example.com/" },
      { name: "服务器错误", url: "https://example.org/" },
    ],
  });

  monitor.start();
  await clock.fireNext();

  assert.equal(monitor.getStatistics().overall.successRate, 50);
  assert.equal(monitor.getStatistics().overall.failureRate, 50);
});

test("实时统计同时提供总体和按目标统计", async function () {
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return [
      httpResult(urls[0], { category: "success", durationMs: 100 }),
      httpResult(urls[1], {
        category: "http-error",
        responseReadable: true,
        httpStatus: 503,
        durationMs: 300,
      }),
    ];
  });
  const { monitor, clock } = createMonitor({
    fakeHttp,
    targets: [
      { name: "成功", url: "https://example.com/" },
      { name: "失败", url: "https://example.org/" },
    ],
  });

  monitor.start();
  await clock.fireNext();
  const statistics = monitor.getStatistics();
  const targetIds = Object.keys(statistics.byTarget);

  assert.equal(statistics.overall.successRate, 50);
  assert.equal(targetIds.length, 2);
  assert.equal(
    Object.values(statistics.byTarget).some(function (targetStats) {
      return targetStats.successRate === 100;
    }),
    true
  );
  assert.equal(
    Object.values(statistics.byTarget).some(function (targetStats) {
      return targetStats.failureRate === 100;
    }),
    true
  );
});

test("实际 HttpCheck 采样并发不超过 2", async function () {
  const pending = [];
  let active = 0;
  let maxActive = 0;
  const fetchImpl = function (url) {
    active += 1;
    maxActive = Math.max(maxActive, active);

    return new Promise(function (resolve) {
      pending.push(function () {
        active -= 1;
        resolve({
          status: 200,
          ok: true,
          type: "cors",
          url,
          redirected: false,
          body: null,
        });
      });
    });
  };
  const clock = createFakeClock();
  let id = 0;
  const monitor = NetworkMonitor.createMonitorSession({
    targets: [
      { name: "一", url: "https://example.com/1" },
      { name: "二", url: "https://example.com/2" },
      { name: "三", url: "https://example.com/3" },
      { name: "四", url: "https://example.com/4" },
    ],
    intervalMs: 5000,
    httpCheck: HttpCheck,
    fetchImpl,
    setTimeoutImpl: clock.setTimeoutImpl,
    clearTimeoutImpl: clock.clearTimeoutImpl,
    now: clock.now,
    idFactory: function () {
      id += 1;
      return "concurrency-" + id;
    },
  });

  monitor.start();
  const roundPromise = clock.fireNext();
  await Promise.resolve();
  assert.equal(active, 2);
  pending.shift()();
  pending.shift()();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(active, 2);
  pending.shift()();
  pending.shift()();
  await roundPromise;

  assert.equal(maxActive, 2);
  assert.equal(monitor.getSamples().length, 4);
});

test("同一轮不会重叠且递归安排下一轮", async function () {
  let resolveRound;
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return new Promise(function (resolve) {
      resolveRound = function () {
        resolve([httpResult(urls[0])]);
      };
    });
  });
  const { monitor, clock } = createMonitor({
    fakeHttp,
    intervalMs: 5000,
  });

  monitor.start();
  const firstRound = clock.fireNext();
  await Promise.resolve();
  assert.equal(fakeHttp.sessions.length, 1);
  assert.equal(clock.pendingCount(), 0);
  await monitor.runRoundNow();
  assert.equal(fakeHttp.sessions.length, 1);
  resolveRound();
  await firstRound;
  assert.equal(clock.nextDelay(), 5000);
});

test("轮次耗时小于间隔时只等待剩余时间", async function () {
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return [httpResult(urls[0], { durationMs: 1200 })];
  });
  const { monitor, clock } = createMonitor({
    fakeHttp,
    intervalMs: 5000,
  });

  monitor.start();
  const roundPromise = clock.fireNext();
  await Promise.resolve();
  clock.tick(1200);
  await roundPromise;

  assert.equal(clock.nextDelay(), 3800);
});

test("轮次耗时超过间隔时至少等待一秒", async function () {
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return [httpResult(urls[0], { durationMs: 6000 })];
  });
  const { monitor, clock } = createMonitor({
    fakeHttp,
    intervalMs: 5000,
  });

  monitor.start();
  const roundPromise = clock.fireNext();
  await Promise.resolve();
  clock.tick(6000);
  await roundPromise;

  assert.equal(clock.nextDelay(), 1000);
});

test("超时样本记录 errorCategory=timeout", async function () {
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return [
      httpResult(urls[0], {
        category: "timeout",
        responseReadable: false,
        durationMs: 12000,
      }),
    ];
  });
  const { monitor, clock } = createMonitor({ fakeHttp });

  monitor.start();
  await clock.fireNext();

  assert.equal(monitor.getSamples()[0].category, "timeout");
  assert.equal(monitor.getSamples()[0].errorCategory, "timeout");
  assert.equal(monitor.getStatistics().overall.timeoutCount, 1);
});

test("暂停取消当前轮并丢弃取消结果", async function () {
  let resolveRound;
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return new Promise(function (resolve) {
      resolveRound = function () {
        resolve([
          httpResult(urls[0], {
            category: "aborted",
            responseReadable: false,
          }),
        ]);
      };
    });
  });
  const { monitor, clock } = createMonitor({ fakeHttp });

  monitor.start();
  const roundPromise = clock.fireNext();
  await Promise.resolve();
  assert.equal(monitor.pause(), true);
  assert.equal(fakeHttp.sessions[0].canceled, true);
  resolveRound();
  await roundPromise;

  assert.equal(monitor.getState().status, "paused");
  assert.equal(monitor.getState().pauseReason, "user");
  assert.equal(monitor.getSamples().length, 0);
  assert.equal(clock.pendingCount(), 0);
});

test("启动、暂停、恢复和停止不会创建重复定时器", function () {
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return [httpResult(urls[0])];
  });
  const { monitor, clock } = createMonitor({ fakeHttp });

  assert.equal(monitor.start(), true);
  assert.equal(monitor.start(), false);
  assert.equal(clock.pendingCount(), 1);
  assert.equal(monitor.pause(), true);
  assert.equal(clock.pendingCount(), 0);
  assert.equal(monitor.resume(), true);
  assert.equal(clock.pendingCount(), 1);
  assert.equal(monitor.stop(), true);
  assert.equal(clock.pendingCount(), 0);
  assert.equal(monitor.start(), false);
});

test("页面隐藏暂停，重新可见时自动恢复运行会话", async function () {
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return [httpResult(urls[0])];
  });
  const { monitor, clock } = createMonitor({ fakeHttp });

  monitor.start();
  assert.equal(monitor.handleVisibilityChange(false), true);
  assert.equal(monitor.getState().status, "paused");
  assert.equal(monitor.getState().pauseReason, "visibility");
  assert.equal(monitor.handleVisibilityChange(true), true);
  assert.equal(monitor.getState().status, "running");
  assert.equal(clock.pendingCount(), 1);
});

test("用户主动暂停后页面重新可见不会自动恢复", function () {
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return [httpResult(urls[0])];
  });
  const { monitor, clock } = createMonitor({ fakeHttp });

  monitor.start();
  monitor.pause();
  assert.equal(monitor.handleVisibilityChange(false), false);
  assert.equal(monitor.handleVisibilityChange(true), false);
  assert.equal(monitor.getState().status, "paused");
  assert.equal(monitor.getState().pauseReason, "user");
  assert.equal(clock.pendingCount(), 0);
});

test("隐藏后旧轮次返回不能覆盖恢复后的新轮次", async function () {
  const pending = [];
  const fakeHttp = createFakeHttpCheck(function (urls) {
    return new Promise(function (resolve) {
      pending.push({
        resolve: function () {
          resolve([httpResult(urls[0])]);
        },
      });
    });
  });
  const { monitor, clock } = createMonitor({ fakeHttp });

  monitor.start();
  const oldRound = clock.fireNext();
  await Promise.resolve();
  monitor.handleVisibilityChange(false);
  assert.equal(fakeHttp.sessions[0].canceled, true);
  monitor.handleVisibilityChange(true);
  pending[0].resolve();
  await oldRound;
  assert.equal(monitor.getSamples().length, 0);

  const newRound = clock.fireNext();
  await Promise.resolve();
  assert.equal(monitor.getState().roundInFlight, true);
  monitor.pause();
  assert.equal(fakeHttp.sessions[1].canceled, true);
  pending[1].resolve();
  await newRound;
  assert.equal(monitor.getSamples().length, 0);
  assert.equal(monitor.getState().status, "paused");
});

test("旧监测会话返回后不能覆盖新会话样本", async function () {
  let resolveOld;
  const oldHttp = createFakeHttpCheck(function (urls) {
    return new Promise(function (resolve) {
      resolveOld = function () {
        resolve([httpResult(urls[0])]);
      };
    });
  });
  const oldClock = createFakeClock();
  let oldId = 0;
  const oldMonitor = NetworkMonitor.createMonitorSession({
    targets: [{ name: "旧目标", url: "https://old.example/" }],
    intervalMs: 5000,
    httpCheck: oldHttp.module,
    setTimeoutImpl: oldClock.setTimeoutImpl,
    clearTimeoutImpl: oldClock.clearTimeoutImpl,
    now: oldClock.now,
    idFactory: function () {
      oldId += 1;
      return "old-" + oldId;
    },
    sessionId: "old-session",
  });
  oldMonitor.start();
  const oldRound = oldClock.fireNext();
  await Promise.resolve();

  const newHttp = createFakeHttpCheck(function (urls) {
    return [httpResult(urls[0])];
  });
  const { monitor: newMonitor, clock: newClock } = createMonitor({
    fakeHttp: newHttp,
    sessionId: "new-session",
    targets: [{ name: "新目标", url: "https://new.example/" }],
  });
  newMonitor.start();
  await newClock.fireNext();
  const before = JSON.stringify(newMonitor.getSamples());

  oldMonitor.stop();
  resolveOld();
  await oldRound;

  assert.equal(oldMonitor.getSamples().length, 0);
  assert.equal(JSON.stringify(newMonitor.getSamples()), before);
  assert.equal(newMonitor.getSamples()[0].sessionId, "new-session");
  assert.equal(newMonitor.getSamples()[0].targetName, "新目标");
});

test("停止后取消活动请求且不能继续调度", async function () {
  const fakeHttp = createFakeHttpCheck(function () {
    return new Promise(function () {});
  });
  const { monitor, clock } = createMonitor({ fakeHttp });

  monitor.start();
  const roundPromise = clock.fireNext();
  await Promise.resolve();
  monitor.stop();
  assert.equal(fakeHttp.sessions[0].canceled, true);
  await Promise.resolve();
  assert.equal(monitor.getState().status, "stopped");
  assert.equal(clock.pendingCount(), 0);
  assert.equal(monitor.resume(), false);
});

test("监测核心不访问 Console、LocalStorage 或 IndexedDB", function () {
  const source = require("fs").readFileSync(
    require("path").join(__dirname, "../docs/network-monitor.js"),
    "utf8"
  );

  assert.equal(source.includes("console."), false);
  assert.equal(source.includes("localStorage"), false);
  assert.equal(source.includes("indexedDB"), false);
});
