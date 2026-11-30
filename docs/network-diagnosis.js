// 综合网络诊断协调器。浏览器中挂到 window.NetworkDiagnosis，Node 测试中导出模块。
(function (globalScope) {
  const DNS_RECORD_TYPES = ["A", "AAAA", "CNAME", "MX", "TXT", "NS"];
  const COMPARISON_RECORD_TYPE = "A";
  const DEFAULT_MAX_CONCURRENT_REQUESTS = 4;
  const STAGE_ORDER = [
    "dnsResults",
    "dnsComparison",
    "dnsDiagnostics",
    "httpResults",
  ];
  const STAGE_LABELS = {
    dnsResults: "DNS 基础解析",
    dnsComparison: "DNS 多服务器对比",
    dnsDiagnostics: "DNS 服务连接诊断",
    httpResults: "HTTP / HTTPS 检测",
  };
  let activeSession = null;

  function getNow() {
    return typeof globalScope.performance !== "undefined" &&
      typeof globalScope.performance.now === "function"
      ? globalScope.performance.now()
      : Date.now();
  }

  function getDnsCompare(settings) {
    if (settings.dnsCompare) {
      return settings.dnsCompare;
    }
    if (globalScope.DnsCompare) {
      return globalScope.DnsCompare;
    }
    if (typeof module !== "undefined" && module.exports) {
      return require("./dns-compare.js");
    }
    throw new Error("DNS 对比模块未加载");
  }

  function getDnsDiagnostics(settings) {
    if (settings.dnsDiagnostics) {
      return settings.dnsDiagnostics;
    }
    if (globalScope.DnsDiagnostics) {
      return globalScope.DnsDiagnostics;
    }
    if (typeof module !== "undefined" && module.exports) {
      return require("./dns-diagnostics.js");
    }
    throw new Error("DNS 连接诊断模块未加载");
  }

  function getHttpCheck(settings) {
    if (settings.httpCheck) {
      return settings.httpCheck;
    }
    if (globalScope.HttpCheck) {
      return globalScope.HttpCheck;
    }
    if (typeof module !== "undefined" && module.exports) {
      return require("./http-check.js");
    }
    throw new Error("HTTP 检测模块未加载");
  }

  // 域名只允许普通 DNS 标签，避免用户输入 URL、端口或控制字符。
  function normalizeTarget(value) {
    const target = String(value || "").trim().toLowerCase().replace(/\.$/, "");

    if (!target || target.length > 253) {
      return {
        valid: false,
        target: "",
        error: "请输入有效域名，例如 example.com。",
      };
    }

    if (
      target.includes("://") ||
      target.includes("/") ||
      target.includes("?") ||
      target.includes("#") ||
      target.includes("@") ||
      target.includes(":") ||
      /\s/.test(target)
    ) {
      return {
        valid: false,
        target: "",
        error: "只支持域名，不要输入协议、路径、端口或查询参数。",
      };
    }

    const labels = target.split(".");
    const valid = labels.length >= 2 && labels.every(function (label) {
      return (
        label.length > 0 &&
        label.length <= 63 &&
        /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label)
      );
    });

    return valid
      ? { valid: true, target, error: null }
      : {
          valid: false,
          target: "",
          error: "域名格式无效，请检查各段字符和长度。",
        };
  }

  function createDiagnosisId() {
    if (
      globalScope.crypto &&
      typeof globalScope.crypto.randomUUID === "function"
    ) {
      return globalScope.crypto.randomUUID();
    }

    return (
      "diagnosis-" +
      Date.now() +
      "-" +
      Math.random().toString(36).slice(2, 10)
    );
  }

  function createAbortError() {
    const error = new Error("诊断已取消");
    error.name = "AbortError";
    return error;
  }

  function awaitWithAbort(promise, signal) {
    if (signal.aborted) {
      return Promise.reject(createAbortError());
    }

    return new Promise(function (resolve, reject) {
      let settled = false;
      function finish(callback, value) {
        if (settled) {
          return;
        }
        settled = true;
        signal.removeEventListener("abort", onAbort);
        callback(value);
      }
      function onAbort() {
        finish(reject, createAbortError());
      }

      signal.addEventListener("abort", onAbort, { once: true });
      promise.then(
        function (value) {
          finish(resolve, value);
        },
        function (error) {
          finish(reject, error);
        }
      );
    });
  }

  // 为旧模块提供统一的外部取消和全局请求并发上限。
  function createFetchAdapter(baseFetch, signal, maxConcurrent) {
    if (typeof baseFetch !== "function") {
      throw new TypeError("Fetch API 不可用");
    }

    const limit = Math.max(
      1,
      Math.round(maxConcurrent || DEFAULT_MAX_CONCURRENT_REQUESTS)
    );
    const queue = [];
    let activeCount = 0;

    function drain() {
      while (activeCount < limit && queue.length > 0) {
        const item = queue.shift();

        if (item.canceled || signal.aborted) {
          item.canceled = true;
          item.cleanup();
          item.reject(createAbortError());
          continue;
        }

        item.started = true;
        activeCount += 1;
        item.controller = new AbortController();
        const cancellation = new Promise(function (resolve, reject) {
          item.rejectCancellation = function () {
            reject(createAbortError());
          };
        });
        item.cleanup = function () {
          signal.removeEventListener("abort", item.onAbort);
          if (item.originalSignal) {
            item.originalSignal.removeEventListener(
              "abort",
              item.onOriginalAbort
            );
          }
          if (item.onQueuedOriginalAbort) {
            item.originalSignal.removeEventListener(
              "abort",
              item.onQueuedOriginalAbort
            );
          }
        };
        item.onAbort = function () {
          item.controller.abort();
          item.rejectCancellation();
        };
        item.onOriginalAbort = function () {
          item.controller.abort();
          item.rejectCancellation();
        };
        signal.addEventListener("abort", item.onAbort, { once: true });
        if (item.originalSignal) {
          item.originalSignal.addEventListener(
            "abort",
            item.onOriginalAbort,
            { once: true }
          );
        }

        if (item.originalSignal && item.originalSignal.aborted) {
          item.controller.abort();
          item.rejectCancellation();
        }

        Promise.race([
          Promise.resolve().then(function () {
            return baseFetch(item.url, {
              ...item.options,
              signal: item.controller.signal,
            });
          }),
          cancellation,
        ])
          .then(item.resolve, item.reject)
          .finally(function () {
            activeCount -= 1;
            item.cleanup();
            drain();
          });
      }
    }

    function fetchWithLimit(url, options) {
      const requestOptions = options || {};
      const originalSignal = requestOptions.signal;

      if (signal.aborted) {
        return Promise.reject(createAbortError());
      }

      return new Promise(function (resolve, reject) {
        const item = {
          url,
          options: requestOptions,
          resolve,
          reject,
          originalSignal,
          started: false,
          canceled: false,
          controller: null,
          cleanup: function () {},
          onAbort: null,
          onOriginalAbort: null,
        };

        // 等待队列中的请求也要能被外部取消立即唤醒。
        if (originalSignal) {
          item.onQueuedOriginalAbort = function () {
            if (!item.started) {
              item.canceled = true;
              reject(createAbortError());
              drain();
            }
          };
          originalSignal.addEventListener(
            "abort",
            item.onQueuedOriginalAbort,
            { once: true }
          );
        }

        queue.push(item);
        drain();
      });
    }

    return fetchWithLimit;
  }

  function createRunningSummary() {
    return {
      status: "running",
      title: "诊断进行中",
      message: "正在收集 DNS 和 HTTP 结果。",
      recommendations: [],
    };
  }

  function getArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function hasSuccessItem(item, stage) {
    if (!item) {
      return false;
    }

    if (stage === "dnsDiagnostics") {
      return item.category === "success";
    }

    if (stage === "httpResults") {
      return item.category === "success";
    }

    return item.kind === "success" || item.kind === "empty";
  }

  function hasTimeoutItem(item) {
    return Boolean(
      item &&
        (item.category === "timeout" ||
          item.kind === "timeout" ||
          (item.error && item.error.type === "timeout"))
    );
  }

  function getStageStatus(stage, items, canceled) {
    if (canceled) {
      return "canceled";
    }

    const values = getArray(items);

    if (values.length === 0) {
      return "failed";
    }

    const successes = values.filter(function (item) {
      return hasSuccessItem(item, stage);
    }).length;

    if (successes === values.length) {
      return "success";
    }

    if (successes > 0) {
      return "partial-success";
    }

    return values.some(hasTimeoutItem) ? "timeout" : "failed";
  }

  function buildRecommendations(result) {
    const recommendations = [];
    const dnsItems = [
      ...getArray(result.dnsResults),
      ...getArray(result.dnsComparison),
      ...getArray(result.dnsDiagnostics),
    ];
    const httpItems = getArray(result.httpResults);
    const hasNxDomain = dnsItems.some(function (item) {
      return item.dnsStatus === 3;
    });
    const hasBrowserNetworkError = httpItems.some(function (item) {
      return item.category === "browser-network-error";
    });
    const hasHttpError = httpItems.some(function (item) {
      return item.category === "http-error";
    });
    const hasTimeout = dnsItems.concat(httpItems).some(hasTimeoutItem);
    const hasHttpSuccess = httpItems.some(function (item) {
      return item.category === "success";
    });

    if (hasNxDomain) {
      recommendations.push(
        "DNS 返回 NXDOMAIN，请检查域名拼写、域名后缀和注册状态。"
      );
    }
    if (hasBrowserNetworkError) {
      recommendations.push(
        "浏览器网络错误可能来自跨域限制、DNS、TCP、TLS、代理或浏览器策略，不能据此直接认定服务器故障。"
      );
    }
    if (hasHttpError) {
      recommendations.push(
        "目标返回了 HTTP 错误状态，请结合具体状态码检查服务、路径和访问策略。"
      );
    }
    if (hasTimeout) {
      recommendations.push(
        "部分请求超时，请检查当前网络、代理或 VPN 后重新诊断。"
      );
    }
    if (hasHttpSuccess) {
      recommendations.push(
        "HEAD 成功只验证了响应头，网页正文、脚本、样式和图片仍需另行检查。"
      );
    }
    if (recommendations.length === 0) {
      recommendations.push(
        "如结果不符合预期，请更换网络环境后重新诊断，并对照各阶段状态判断。"
      );
    }

    return recommendations;
  }

  function buildSummary(result) {
    if (result.canceled) {
      return {
        status: "canceled",
        title: "诊断已取消",
        message: "本次诊断已被用户或新一轮诊断取消，已有部分结果仍会保留。",
        recommendations: ["需要最新结果时，请重新开始诊断。"],
      };
    }

    const statuses = STAGE_ORDER.map(function (stage) {
      return result.stageTimings[stage]
        ? result.stageTimings[stage].status
        : "failed";
    });
    const successCount = statuses.filter(function (status) {
      return status === "success";
    }).length;
    const partialCount = statuses.filter(function (status) {
      return status === "partial-success";
    }).length;
    const timeoutCount = statuses.filter(function (status) {
      return status === "timeout";
    }).length;
    const failedCount = statuses.filter(function (status) {
      return status === "failed";
    }).length;

    if (successCount === statuses.length) {
      return {
        status: "success",
        title: "综合检查完成",
        message: "DNS 和 HTTP 检查均获得可用结果。",
        recommendations: buildRecommendations(result),
      };
    }

    if (successCount + partialCount > 0) {
      return {
        status: "partial-success",
        title: "部分结果可用",
        message:
          "部分检查成功，部分检查失败或无法判断。单项失败不代表目标网站整体故障。",
        recommendations: buildRecommendations(result),
      };
    }

    if (timeoutCount > 0) {
      return {
        status: "timeout",
        title: "诊断超时",
        message: "在设定时间内未取得完整的网络响应。",
        recommendations: buildRecommendations(result),
      };
    }

    return {
      status: "failed",
      title: "诊断失败",
      message: failedCount > 0
        ? "本次检查未能取得可用结果。"
        : "本次检查没有可判断的结果。",
      recommendations: buildRecommendations(result),
    };
  }

  function sanitizeText(value) {
    return String(value === null || value === undefined ? "" : value).replace(
      /https?:\/\/[^\s"'<>]+/g,
      function (url) {
        return getHttpCheck({}).toSafeUrl(url);
      }
    );
  }

  function sanitizeValue(value, key) {
    if (value === null || value === undefined) {
      return value;
    }

    if (Array.isArray(value)) {
      return value.map(function (item) {
        return sanitizeValue(item, key);
      });
    }

    if (typeof value === "object") {
      const result = {};
      Object.keys(value).forEach(function (childKey) {
        result[childKey] = sanitizeValue(value[childKey], childKey);
      });
      return result;
    }

    if (typeof value === "string") {
      if (key === "safeUrl" || key === "finalUrl") {
        return getHttpCheck({}).toSafeUrl(value);
      }
      return sanitizeText(value);
    }

    return value;
  }

  function buildReport(result) {
    const stageTimings = {};

    Object.keys(result.stageTimings || {}).forEach(function (stage) {
      const timing = result.stageTimings[stage] || {};
      stageTimings[stage] = {
        startedAt: timing.startedAt || null,
        completedAt: timing.completedAt || null,
        durationMs: timing.durationMs || 0,
        status: timing.status || "running",
      };
    });

    return sanitizeValue({
      schemaVersion: "1.0",
      diagnosisId: result.diagnosisId,
      target: result.target,
      status: result.status,
      startedAt: result.startedAt,
      completedAt: result.completedAt,
      totalDurationMs: result.totalDurationMs,
      dnsResults: getArray(result.dnsResults),
      dnsComparison: getArray(result.dnsComparison),
      dnsDiagnostics: getArray(result.dnsDiagnostics),
      httpResults: getArray(result.httpResults),
      stageTimings,
      summary: result.summary,
      errors: getArray(result.errors),
    });
  }

  function getErrorDetail(item, stage) {
    if (!item) {
      return "未取得结果";
    }
    if (stage === "httpResults" || stage === "dnsDiagnostics") {
      return item.errorDetail || item.error && item.error.message || "无可用结果";
    }
    return item.error && item.error.message || item.kind || "无可用结果";
  }

  function collectErrors(result) {
    const errors = [];

    STAGE_ORDER.forEach(function (stage) {
      getArray(result[stage]).forEach(function (item) {
        if (hasSuccessItem(item, stage)) {
          return;
        }
        errors.push({
          stage,
          provider: item.provider || item.providerId || null,
          type:
            item.category ||
            item.kind ||
            item.error && item.error.type ||
            "unknown",
          message: sanitizeText(getErrorDetail(item, stage)),
        });
      });
    });

    return errors;
  }

  function createStageTimer() {
    const startedAtNumber = getNow();
    return {
      startedAt: new Date().toISOString(),
      startedAtNumber,
      durationMs: 0,
      status: "running",
    };
  }

  function summarizeStage(stage, items, canceled) {
    return getStageStatus(stage, items, canceled);
  }

  function createDiagnosisSession(options) {
    const settings = options || {};
    const normalized = normalizeTarget(settings.target);

    if (!normalized.valid) {
      throw new RangeError(normalized.error);
    }

    const dnsCompare = getDnsCompare(settings);
    const dnsDiagnostics = getDnsDiagnostics(settings);
    const httpCheck = getHttpCheck(settings);
    const baseFetch = settings.fetchImpl || globalScope.fetch;
    const controller = new AbortController();
    const diagnosisId = settings.diagnosisId || createDiagnosisId();
    const startedAtNumber = getNow();
    const result = {
      diagnosisId,
      target: normalized.target,
      status: "running",
      startedAt: new Date().toISOString(),
      completedAt: null,
      totalDurationMs: 0,
      dnsResults: [],
      dnsComparison: [],
      dnsDiagnostics: [],
      httpResults: [],
      stageTimings: {},
      summary: createRunningSummary(),
      errors: [],
      canceled: false,
    };
    const timeoutMs =
      typeof settings.timeoutMs === "number" && settings.timeoutMs > 0
        ? settings.timeoutMs
        : dnsCompare.DEFAULT_TIMEOUT_MS;
    const fetchAdapter = createFetchAdapter(
      baseFetch,
      controller.signal,
      settings.maxConcurrentRequests
    );
    let httpSession = null;

    function emit(type, stage) {
      if (typeof settings.onUpdate !== "function") {
        return;
      }

      settings.onUpdate({
        type,
        stage: stage || null,
        diagnosisId,
        diagnosis: buildReport({
          ...result,
          summary: result.summary,
        }),
      });
    }

    function cancel() {
      if (controller.signal.aborted) {
        return;
      }
      controller.abort();
      if (httpSession) {
        httpSession.cancel();
      }
    }

    async function runStage(stage, task) {
      const timer = createStageTimer();
      result.stageTimings[stage] = timer;
      result.summary = createRunningSummary();
      emit("stage-start", stage);

      try {
        const value = await awaitWithAbort(task(), controller.signal);
        result[stage] = getArray(value);
      } catch (error) {
        if (
          controller.signal.aborted ||
          (error && error.name === "AbortError")
        ) {
          result.canceled = true;
        } else {
          result.errors.push({
            stage,
            provider: null,
            type: "stage-error",
            message: sanitizeText(error.message || "阶段执行失败"),
          });
        }
      } finally {
        timer.completedAt = new Date().toISOString();
        timer.durationMs = Math.max(0, getNow() - timer.startedAtNumber);
        timer.status = summarizeStage(
          stage,
          result[stage],
          controller.signal.aborted
        );
        result.summary = buildSummary(result);
        emit("stage-complete", stage);
      }
    }

    async function runBasicDns() {
      const cloudflare = dnsCompare.DNS_PROVIDERS[0];
      const values = new Array(DNS_RECORD_TYPES.length);
      const requests = DNS_RECORD_TYPES.map(function (recordType, index) {
        return awaitWithAbort(
          dnsCompare.queryProvider(
            cloudflare,
            result.target,
            recordType,
            fetchAdapter,
            timeoutMs
          ),
          controller.signal
        ).then(
          function (outcome) {
            values[index] = { recordType, ...outcome };
            result.dnsResults = values.filter(Boolean);
            result.summary = createRunningSummary();
            emit("result", "dnsResults");
          },
          function (error) {
            if (error.name === "AbortError") {
              throw error;
            }
            values[index] = {
              recordType,
              provider: cloudflare.name,
              providerId: cloudflare.id,
              kind: "failed",
              durationMs: 0,
              httpStatus: null,
              dnsStatus: null,
              answers: [],
              truncated: false,
              error: {
                type: "unknown",
                message: sanitizeText(error.message || "DNS 查询失败"),
              },
            };
            result.dnsResults = values.filter(Boolean);
            emit("result", "dnsResults");
          }
        );
      });
      await Promise.all(requests);
      return values.filter(Boolean);
    }

    async function runComparison() {
      return awaitWithAbort(
        dnsCompare.queryAllProviders({
          domain: result.target,
          recordType: COMPARISON_RECORD_TYPE,
          fetchImpl: fetchAdapter,
          timeoutMs,
        }),
        controller.signal
      );
    }

    async function runDnsDiagnostics() {
      return awaitWithAbort(
        dnsDiagnostics.runDnsDiagnostics({
          domain: result.target,
          recordType: COMPARISON_RECORD_TYPE,
          fetchImpl: fetchAdapter,
          timeoutMs,
        }),
        controller.signal
      );
    }

    async function runHttpChecks() {
      httpSession = httpCheck.createCheckSession({
        fetchImpl: fetchAdapter,
        timeoutMs,
      });
      const urls = [
        "https://" + result.target + "/",
        "http://" + result.target + "/",
      ];

      return awaitWithAbort(
        httpSession.checkUrls(urls, {
          onProgress: function () {
            emit("progress", "httpResults");
          },
        }),
        controller.signal
      );
    }

    const session = {
      diagnosisId,
      controller,
      result,
      cancel,
      async run() {
        try {
          const stages = [
            runStage("dnsResults", runBasicDns),
            runStage("dnsComparison", runComparison),
            runStage("dnsDiagnostics", runDnsDiagnostics),
            runStage("httpResults", runHttpChecks),
          ];
          await Promise.allSettled(stages);
          result.canceled = controller.signal.aborted;
          result.status = result.canceled ? "canceled" : "completed";
          result.completedAt = new Date().toISOString();
          result.totalDurationMs = Math.max(
            0,
            getNow() - startedAtNumber
          );
          result.errors = collectErrors(result);
          result.summary = buildSummary(result);
          return buildReport(result);
        } catch (error) {
          if (error.name === "AbortError") {
            result.canceled = true;
            result.status = "canceled";
          } else {
            result.status = "failed";
            result.errors.push({
              stage: "diagnosis",
              provider: null,
              type: "unknown",
              message: sanitizeText(error.message || "诊断失败"),
            });
          }
          result.completedAt = new Date().toISOString();
          result.totalDurationMs = Math.max(
            0,
            getNow() - startedAtNumber
          );
          result.summary = buildSummary(result);
          return buildReport(result);
        }
      },
    };

    return session;
  }

  function startDiagnosis(options) {
    if (activeSession) {
      activeSession.cancel();
    }

    const session = createDiagnosisSession(options);
    activeSession = session;
    const promise = session.run().finally(function () {
      if (activeSession === session) {
        activeSession = null;
      }
    });

    return {
      diagnosisId: session.diagnosisId,
      cancel: session.cancel,
      promise,
    };
  }

  function runDiagnosis(options) {
    return createDiagnosisSession(options).run();
  }

  function formatDuration(durationMs) {
    return Math.max(0, Math.round(durationMs || 0)) + " ms";
  }

  function formatStageStatus(status) {
    const labels = {
      running: "进行中",
      success: "成功",
      "partial-success": "部分成功",
      failed: "失败",
      timeout: "超时",
      canceled: "已取消",
    };
    return labels[status] || "未判断";
  }

  function formatResultStatus(item) {
    const labels = {
      success: "成功",
      empty: "无记录",
      truncated: "截断",
      failed: "失败",
      timeout: "超时",
      aborted: "已取消",
      "browser-network-error": "浏览器网络错误",
      "http-error": "HTTP 错误",
      "dns-error": "DNS 错误",
      "dns-truncated": "DNS 响应截断",
      "parse-error": "响应解析失败",
      "opaque-response": "无法读取 HTTP 状态",
      "invalid-url": "无效 URL",
      unknown: "未知",
    };
    return labels[item.category || item.kind] || "其他状态";
  }

  function buildCopyText(input) {
    const report = buildReport(input);
    const lines = [
      "Network Toolbox - 综合网络诊断报告",
      "诊断编号：" + report.diagnosisId,
      "诊断目标：" + report.target,
      "诊断状态：" + report.summary.title,
      "开始时间：" + report.startedAt,
      "完成时间：" + (report.completedAt || "未完成"),
      "总耗时：" + formatDuration(report.totalDurationMs),
      "",
      "阶段耗时：",
    ];

    STAGE_ORDER.forEach(function (stage) {
      const timing = report.stageTimings[stage] || {};
      lines.push(
        "- " +
          STAGE_LABELS[stage] +
          "：" +
          formatStageStatus(timing.status) +
          "，" +
          formatDuration(timing.durationMs)
      );
    });

    lines.push("", "DNS 基础解析：");
    getArray(report.dnsResults).forEach(function (item) {
      lines.push(
        "- " +
          (item.recordType || "未知类型") +
          " | " +
          formatResultStatus(item) +
          " | " +
          (item.dnsStatus === null || item.dnsStatus === undefined
            ? "无 RCODE"
            : "RCODE " + item.dnsStatus) +
          " | " +
          formatDuration(item.durationMs)
      );
      getArray(item.answers).forEach(function (answer) {
        lines.push(
          "  " +
            (answer.type || "") +
            " " +
            (answer.name || "") +
            " " +
            (answer.data || "")
        );
      });
    });

    lines.push("", "DNS 多服务器对比：");
    getArray(report.dnsComparison).forEach(function (item) {
      lines.push(
        "- " +
          (item.provider || "未知服务") +
          " | " +
          formatResultStatus(item) +
          " | " +
          formatDuration(item.durationMs)
      );
    });

    lines.push("", "DNS 服务连接诊断：");
    getArray(report.dnsDiagnostics).forEach(function (item) {
      lines.push(
        "- " +
          (item.provider || "未知服务") +
          " | " +
          formatResultStatus(item) +
          " | HTTP " +
          (item.httpStatus === null || item.httpStatus === undefined
            ? "未取得"
            : item.httpStatus)
      );
    });

    lines.push("", "HTTP / HTTPS 检测：");
    getArray(report.httpResults).forEach(function (item) {
      lines.push(
        "- " +
          (item.safeUrl || "无效 URL") +
          " | " +
          formatResultStatus(item) +
          " | HTTP " +
          (item.httpStatus === null || item.httpStatus === undefined
            ? "未取得"
            : item.httpStatus) +
          " | " +
          formatDuration(item.durationMs)
      );
    });

    lines.push("", "综合结论：", report.summary.message);
    if (report.summary.recommendations.length > 0) {
      lines.push("建议：");
      report.summary.recommendations.forEach(function (item) {
        lines.push("- " + item);
      });
    }
    lines.push(
      "",
      "说明：HTTP 总耗时不等于 TCP 握手或真实 DNS 解析耗时；HEAD 成功不代表网页正文和资源可正常加载。"
    );
    return lines.join("\n");
  }

  function buildJsonReport(input) {
    return buildReport(input);
  }

  function buildExportFileName(input) {
    const report = buildReport(input);
    const safeTarget = String(report.target || "domain")
      .replace(/[^a-z0-9.-]/gi, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase();
    const date = new Date(report.completedAt || Date.now());
    const stamp = Number.isNaN(date.getTime())
      ? String(Date.now())
      : date.toISOString().replace(/[:.]/g, "-");
    return "network-diagnosis-" + safeTarget + "-" + stamp + ".json";
  }

  const NetworkDiagnosis = {
    DNS_RECORD_TYPES,
    COMPARISON_RECORD_TYPE,
    DEFAULT_MAX_CONCURRENT_REQUESTS,
    normalizeTarget,
    createFetchAdapter,
    createDiagnosisSession,
    startDiagnosis,
    runDiagnosis,
    buildReport,
    buildCopyText,
    buildJsonReport,
    buildExportFileName,
    formatStageStatus,
    getStageStatus,
  };

  globalScope.NetworkDiagnosis = NetworkDiagnosis;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = NetworkDiagnosis;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
