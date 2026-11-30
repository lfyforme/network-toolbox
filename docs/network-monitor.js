// 网络质量监测核心。浏览器挂到 window.NetworkMonitor，Node 测试使用模块导出。
(function (globalScope) {
  const MAX_TARGETS = 10;
  const DEFAULT_INTERVAL_MS = 30000;
  const SUPPORTED_INTERVALS = [5000, 10000, 30000, 60000];
  const MIN_RECOVERY_DELAY_MS = 1000;
  const DEFAULT_TIMEOUT_MS = 12000;
  let fallbackIdCounter = 0;

  function getDefaultIdFactory() {
    if (
      globalScope.crypto &&
      typeof globalScope.crypto.randomUUID === "function"
    ) {
      return function () {
        return globalScope.crypto.randomUUID();
      };
    }

    return function () {
      fallbackIdCounter += 1;
      return "monitor-" + Date.now() + "-" + fallbackIdCounter;
    };
  }

  function createTargetError(message, code) {
    const error = new RangeError(message);
    error.code = code;
    return error;
  }

  function normalizeTargetUrl(value) {
    const text = String(value || "").trim();

    if (!text) {
      return {
        valid: false,
        error: "目标地址不能为空。",
        code: "TARGET_URL_EMPTY",
      };
    }

    let url;

    try {
      url = new URL(text);
    } catch (error) {
      return {
        valid: false,
        error: "目标地址无效，请输入完整的 HTTP 或 HTTPS URL。",
        code: "TARGET_URL_INVALID",
      };
    }

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return {
        valid: false,
        error: "目标只支持 HTTP 或 HTTPS。",
        code: "TARGET_PROTOCOL_INVALID",
      };
    }

    if (url.username || url.password) {
      return {
        valid: false,
        error: "目标地址不能包含用户名或密码。",
        code: "TARGET_CREDENTIALS_INVALID",
      };
    }

    if (url.search) {
      return {
        valid: false,
        error: "目标地址不能包含查询参数。",
        code: "TARGET_QUERY_INVALID",
      };
    }

    if (!url.hostname) {
      return {
        valid: false,
        error: "目标地址缺少有效主机名。",
        code: "TARGET_HOST_INVALID",
      };
    }

    // fragment 不参与 HTTP 请求和本地标识，统一移除。
    url.hash = "";

    return {
      valid: true,
      url: url.toString(),
      error: null,
      code: null,
    };
  }

  function validateTarget(value, options) {
    const settings = options || {};
    const source =
      value && typeof value === "object" && !Array.isArray(value)
        ? value
        : { url: value };
    const normalized = normalizeTargetUrl(source.url);

    if (!normalized.valid) {
      return {
        valid: false,
        target: null,
        error: normalized.error,
        code: normalized.code,
      };
    }

    const name = String(source.name || "").trim() || new URL(normalized.url).hostname;

    if (name.length > 80) {
      return {
        valid: false,
        target: null,
        error: "目标名称不能超过 80 个字符。",
        code: "TARGET_NAME_TOO_LONG",
      };
    }

    const idFactory = settings.idFactory || getDefaultIdFactory();
    const now = typeof settings.now === "function" ? settings.now : Date.now;
    const createdAtDate =
      source.createdAt && !Number.isNaN(new Date(source.createdAt).getTime())
        ? new Date(source.createdAt)
        : new Date(now());

    return {
      valid: true,
      target: {
        id:
          typeof source.id === "string" && source.id.trim()
            ? source.id.trim()
            : idFactory(),
        name,
        url: normalized.url,
        safeUrl: normalized.url,
        createdAt: createdAtDate.toISOString(),
      },
      error: null,
      code: null,
    };
  }

  // 严格校验全部目标；重复 URL 保留第一次出现的目标。
  function normalizeTargets(values, options) {
    const settings = options || {};
    const input = Array.isArray(values) ? values : [];

    if (input.length === 0) {
      throw createTargetError("请至少添加一个监测目标。", "TARGETS_EMPTY");
    }
    if (input.length > MAX_TARGETS) {
      throw createTargetError(
        "一次最多添加 " + MAX_TARGETS + " 个监测目标。",
        "TARGETS_LIMIT"
      );
    }

    const targets = [];
    const seenUrls = new Set();
    const seenIds = new Set();

    input.forEach(function (value) {
      const result = validateTarget(value, settings);

      if (!result.valid) {
        throw createTargetError(result.error, result.code);
      }
      if (seenUrls.has(result.target.url)) {
        return;
      }
      if (seenIds.has(result.target.id)) {
        throw createTargetError(
          "监测目标 ID 不能重复。",
          "TARGET_ID_DUPLICATE"
        );
      }

      seenUrls.add(result.target.url);
      seenIds.add(result.target.id);
      targets.push(result.target);
    });

    if (targets.length === 0) {
      throw createTargetError("没有可用的监测目标。", "TARGETS_EMPTY");
    }

    return targets;
  }

  function copySampleList(samples) {
    return (Array.isArray(samples) ? samples : []).map(function (sample) {
      return { ...sample };
    });
  }

  function getSampleTime(sample) {
    const completed = Date.parse(sample.completedAt || "");
    const started = Date.parse(sample.startedAt || "");

    if (!Number.isNaN(completed)) {
      return completed;
    }
    return Number.isNaN(started) ? 0 : started;
  }

  function median(sortedValues) {
    if (sortedValues.length === 0) {
      return null;
    }

    const middle = Math.floor(sortedValues.length / 2);

    if (sortedValues.length % 2 === 1) {
      return sortedValues[middle];
    }

    return (sortedValues[middle - 1] + sortedValues[middle]) / 2;
  }

  function roundMetric(value) {
    return Math.round(value * 100) / 100;
  }

  // 纯统计函数不修改输入数组，并排除用户主动取消的样本。
  function calculateStatistics(values) {
    const considered = copySampleList(values)
      .filter(function (sample) {
        return sample.category !== "aborted";
      })
      .sort(function (left, right) {
        return getSampleTime(left) - getSampleTime(right);
      });
    const latencyValues = considered
      .filter(function (sample) {
        return (
          sample.responseReadable === true &&
          Number.isFinite(sample.durationMs) &&
          sample.durationMs >= 0
        );
      })
      .map(function (sample) {
        return sample.durationMs;
      })
      .sort(function (left, right) {
        return left - right;
      });
    const successCount = considered.filter(function (sample) {
      return sample.category === "success";
    }).length;
    const failureCount = considered.length - successCount;
    const timeoutCount = considered.filter(function (sample) {
      return sample.category === "timeout";
    }).length;
    let consecutiveFailures = 0;

    for (let index = considered.length - 1; index >= 0; index -= 1) {
      if (considered[index].category === "success") {
        break;
      }
      consecutiveFailures += 1;
    }

    const latencyCount = latencyValues.length;
    const averageDurationMs = latencyCount
      ? latencyValues.reduce(function (total, value) {
          return total + value;
        }, 0) / latencyCount
      : null;
    const p95Index = latencyCount
      ? Math.ceil(0.95 * latencyCount) - 1
      : -1;
    let standardDeviationMs = null;

    if (averageDurationMs !== null) {
      const variance =
        latencyValues.reduce(function (total, value) {
          const difference = value - averageDurationMs;
          return total + difference * difference;
        }, 0) / latencyCount;
      standardDeviationMs = Math.sqrt(variance);
    }

    return {
      sampleCount: considered.length,
      latencySampleCount: latencyCount,
      successCount,
      failureCount,
      averageDurationMs:
        averageDurationMs === null ? null : roundMetric(averageDurationMs),
      minDurationMs:
        latencyCount > 0 ? latencyValues[0] : null,
      maxDurationMs:
        latencyCount > 0 ? latencyValues[latencyCount - 1] : null,
      medianDurationMs:
        latencyCount > 0 ? roundMetric(median(latencyValues)) : null,
      p95DurationMs:
        p95Index >= 0 ? latencyValues[p95Index] : null,
      successRate: considered.length
        ? roundMetric((successCount / considered.length) * 100)
        : 0,
      failureRate: considered.length
        ? roundMetric((failureCount / considered.length) * 100)
        : 0,
      timeoutCount,
      consecutiveFailures,
      standardDeviationMs:
        standardDeviationMs === null ? null : roundMetric(standardDeviationMs),
    };
  }

  function calculateStatisticsByTarget(samples) {
    const groups = new Map();

    (Array.isArray(samples) ? samples : []).forEach(function (sample) {
      if (!groups.has(sample.targetId)) {
        groups.set(sample.targetId, []);
      }
      groups.get(sample.targetId).push(sample);
    });

    const result = {};
    groups.forEach(function (values, targetId) {
      result[targetId] = calculateStatistics(values);
    });
    return result;
  }

  function getDefaultHttpCheck(options) {
    if (options.httpCheck) {
      return options.httpCheck;
    }
    if (globalScope.HttpCheck) {
      return globalScope.HttpCheck;
    }
    if (typeof module !== "undefined" && module.exports) {
      return require("./http-check.js");
    }
    throw new Error("HTTP 检测模块不可用");
  }

  function getDefaultTimerFunctions(options) {
    const setTimeoutImpl =
      options.setTimeoutImpl ||
      (typeof globalScope.setTimeout === "function"
        ? globalScope.setTimeout.bind(globalScope)
        : null);
    const clearTimeoutImpl =
      options.clearTimeoutImpl ||
      (typeof globalScope.clearTimeout === "function"
        ? globalScope.clearTimeout.bind(globalScope)
        : null);

    if (!setTimeoutImpl || !clearTimeoutImpl) {
      throw new Error("必须注入定时器函数");
    }

    return { setTimeoutImpl, clearTimeoutImpl };
  }

  function calculateNextDelay(roundDurationMs, intervalMs) {
    if (roundDurationMs < intervalMs) {
      return Math.max(0, intervalMs - roundDurationMs);
    }
    return MIN_RECOVERY_DELAY_MS;
  }

  function notify(callback, value) {
    if (typeof callback !== "function") {
      return;
    }

    try {
      callback(value);
    } catch (error) {
      // 回调异常不应破坏监测轮次或定时器调度。
    }
  }

  function createMonitorSession(options) {
    const settings = options || {};
    const now = typeof settings.now === "function" ? settings.now : Date.now;
    const idFactory = settings.idFactory || getDefaultIdFactory();
    const intervalMs =
      SUPPORTED_INTERVALS.includes(settings.intervalMs)
        ? settings.intervalMs
        : DEFAULT_INTERVAL_MS;
    const targets = normalizeTargets(settings.targets, { now, idFactory });
    const httpCheck = getDefaultHttpCheck(settings);
    const timers = getDefaultTimerFunctions(settings);
    const sessionId = settings.sessionId || idFactory();
    const timeoutMs =
      typeof settings.timeoutMs === "number" && settings.timeoutMs > 0
        ? settings.timeoutMs
        : DEFAULT_TIMEOUT_MS;
    const state = {
      status: "idle",
      pauseReason: null,
      sessionId,
      intervalMs,
      roundId: 0,
      timerId: null,
      generation: 0,
      roundStartedAt: null,
      roundInFlight: false,
      activeRoundId: null,
      nextSampleAt: null,
      samples: [],
      currentCheckSession: null,
    };
    const listeners = new Set();

    function emitState() {
      notify(settings.onStateChange, getState());
      listeners.forEach(function (listener) {
        notify(listener, {
          type: "state",
          state: getState(),
        });
      });
    }

    function clearScheduledRound() {
      if (state.timerId !== null) {
        timers.clearTimeoutImpl(state.timerId);
        state.timerId = null;
      }
      state.nextSampleAt = null;
    }

    function cancelCurrentRound() {
      state.generation += 1;
      if (state.currentCheckSession) {
        state.currentCheckSession.cancel();
        state.currentCheckSession = null;
      }
      state.activeRoundId = null;
      state.roundInFlight = false;
    }

    function finishRound(roundId) {
      if (state.activeRoundId !== roundId) {
        return false;
      }

      state.activeRoundId = null;
      state.roundInFlight = false;
      return true;
    }

    function getState() {
      return {
        status: state.status,
        pauseReason: state.pauseReason,
        sessionId,
        intervalMs,
        roundId: state.roundId,
        roundInFlight: state.roundInFlight,
        nextSampleAt: state.nextSampleAt,
        sampleCount: state.samples.length,
      };
    }

    function getSamples() {
      return copySampleList(state.samples);
    }

    function getStatistics(targetId) {
      const samples = targetId
        ? state.samples.filter(function (sample) {
            return sample.targetId === targetId;
          })
        : state.samples;

      return {
        overall: calculateStatistics(samples),
        byTarget: calculateStatisticsByTarget(samples),
      };
    }

    function createSample(target, result, roundId, roundStartedAt) {
      const startedAt = result.testedAt || new Date(roundStartedAt).toISOString();
      const startedTime = Date.parse(startedAt);
      const durationMs = Math.max(0, Math.round(result.durationMs || 0));
      const completedTime =
        Number.isNaN(startedTime) ? roundStartedAt + durationMs : startedTime + durationMs;
      const category = result.category || "unknown-error";

      return {
        id: idFactory(),
        sessionId,
        roundId,
        targetId: target.id,
        targetName: target.name,
        safeUrl: result.safeUrl || target.safeUrl,
        startedAt,
        completedAt: new Date(completedTime).toISOString(),
        durationMs,
        httpStatus:
          typeof result.httpStatus === "number" ? result.httpStatus : null,
        responseReadable: result.responseReadable === true,
        category,
        errorCategory:
          category === "success" || category === "aborted" ? null : category,
        requestMethod: result.requestMethod || null,
        redirected: result.redirected === true,
        finalUrl: result.finalUrl || null,
      };
    }

    async function executeRound() {
      if (state.status !== "running" || state.roundInFlight) {
        return;
      }

      clearScheduledRound();
      state.roundInFlight = true;
      state.roundStartedAt = now();
      state.roundId += 1;
      const roundId = state.roundId;
      state.activeRoundId = roundId;
      const generation = state.generation;
      const checkSession = httpCheck.createCheckSession({
        fetchImpl: settings.fetchImpl,
        timeoutMs,
        concurrency: 2,
      });
      state.currentCheckSession = checkSession;
      notify(settings.onRoundStart, {
        sessionId,
        roundId,
        startedAt: new Date(state.roundStartedAt).toISOString(),
      });

      let results = [];
      let roundError = null;

      try {
        results = await checkSession.checkUrls(
          targets.map(function (target) {
            return target.url;
          }),
          {
            onProgress: function () {
              if (typeof settings.onProgress !== "function") {
                return;
              }

              try {
                settings.onProgress.apply(null, arguments);
              } catch (error) {
                // 进度回调失败不影响采样本身。
              }
            },
          }
        );
      } catch (error) {
        roundError = {
          category: "unknown-error",
          message: "采样轮次未能完成。",
        };
      } finally {
        // 只有当前轮次才能清理会话，旧轮次不能覆盖新轮次。
        if (state.currentCheckSession === checkSession) {
          state.currentCheckSession = null;
        }
      }

      if (
        generation !== state.generation ||
        state.status !== "running"
      ) {
        finishRound(roundId);
        return;
      }

      if (roundError) {
        notify(settings.onError, roundError);
        if (finishRound(roundId)) {
          scheduleNextRound();
        }
        return;
      }

      const hasCanceledResult = results.some(function (result) {
        return result.category === "aborted";
      });

      if (hasCanceledResult) {
        finishRound(roundId);
        return;
      }

      const samples = targets.map(function (target, index) {
        return createSample(
          target,
          results[index] || {
            safeUrl: target.safeUrl,
            durationMs: 0,
            category: "unknown-error",
            responseReadable: false,
          },
          roundId,
          state.roundStartedAt
        );
      });
      state.samples.push(...samples);
      samples.forEach(function (sample) {
        notify(settings.onSample, { ...sample });
        listeners.forEach(function (listener) {
          notify(listener, { type: "sample", sample: { ...sample } });
        });
      });
      const completedAt = now();
      const roundDurationMs = Math.max(
        0,
        completedAt - state.roundStartedAt
      );
      notify(settings.onRoundComplete, {
        sessionId,
        roundId,
        startedAt: new Date(state.roundStartedAt).toISOString(),
        completedAt: new Date(completedAt).toISOString(),
        durationMs: roundDurationMs,
        samples: copySampleList(samples),
        statistics: getStatistics().overall,
      });
      if (finishRound(roundId)) {
        scheduleNextRound(roundDurationMs);
      }
    }

    function scheduleNextRound(roundDurationMs) {
      if (state.status !== "running") {
        return;
      }

      clearScheduledRound();
      const duration =
        typeof roundDurationMs === "number"
          ? roundDurationMs
          : 0;
      const delay = calculateNextDelay(duration, intervalMs);
      state.nextSampleAt = new Date(now() + delay).toISOString();
      state.timerId = timers.setTimeoutImpl(function () {
        state.timerId = null;
        state.nextSampleAt = null;
        return executeRound();
      }, delay);
    }

    function start() {
      if (state.status === "running" || state.status === "stopped") {
        return false;
      }

      state.status = "running";
      state.pauseReason = null;
      state.generation += 1;
      emitState();
      scheduleNextRound(0);
      return true;
    }

    function pause(reason) {
      if (state.status !== "running") {
        return false;
      }

      state.status = "paused";
      state.pauseReason = reason || "user";
      state.generation += 1;
      clearScheduledRound();
      cancelCurrentRound();
      state.roundInFlight = false;
      emitState();
      return true;
    }

    function resume() {
      if (state.status !== "paused") {
        return false;
      }

      state.status = "running";
      state.pauseReason = null;
      state.generation += 1;
      emitState();
      scheduleNextRound(0);
      return true;
    }

    function stop() {
      if (state.status === "stopped") {
        return false;
      }

      state.status = "stopped";
      state.pauseReason = null;
      state.generation += 1;
      clearScheduledRound();
      cancelCurrentRound();
      state.roundInFlight = false;
      emitState();
      return true;
    }

    function handleVisibilityChange(isVisible) {
      if (isVisible) {
        if (
          state.status === "paused" &&
          state.pauseReason === "visibility"
        ) {
          return resume();
        }
        return false;
      }

      if (state.status === "running") {
        return pause("visibility");
      }
      return false;
    }

    function subscribe(listener) {
      if (typeof listener !== "function") {
        return function () {};
      }

      listeners.add(listener);
      return function () {
        listeners.delete(listener);
      };
    }

    return {
      sessionId,
      intervalMs,
      targets: targets.map(function (target) {
        return { ...target };
      }),
      start,
      pause,
      resume,
      stop,
      getState,
      getSamples,
      getStatistics,
      handleVisibilityChange,
      subscribe,
      runRoundNow: executeRound,
    };
  }

  const NetworkMonitor = {
    MAX_TARGETS,
    DEFAULT_INTERVAL_MS,
    SUPPORTED_INTERVALS,
    MIN_RECOVERY_DELAY_MS,
    normalizeTargetUrl,
    validateTarget,
    normalizeTargets,
    calculateStatistics,
    calculateStatisticsByTarget,
    calculateNextDelay,
    createMonitorSession,
  };

  globalScope.NetworkMonitor = NetworkMonitor;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = NetworkMonitor;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
