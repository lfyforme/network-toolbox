// 网络监测历史分析、时间段比较和 JSON 导出数据构建。
(function (globalScope) {
  const EXPORT_SCHEMA_VERSION = "1.0";
  const COMPARISON_FIELDS = [
    "sampleCount",
    "averageDurationMs",
    "p95DurationMs",
    "minDurationMs",
    "maxDurationMs",
    "successRate",
    "failureRate",
    "timeoutCount",
  ];

  function getMonitorCore(options) {
    if (options && options.monitorCore) {
      return options.monitorCore;
    }
    if (globalScope.NetworkMonitor) {
      return globalScope.NetworkMonitor;
    }
    if (typeof module !== "undefined" && module.exports) {
      return require("./network-monitor.js");
    }
    throw new Error("网络监测核心未加载");
  }

  function normalizeSafeUrl(value) {
    const text = String(value || "").trim();
    if (!text) {
      return null;
    }

    try {
      const url = new URL(text);
      if (
        (url.protocol !== "http:" && url.protocol !== "https:") ||
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        !url.hostname
      ) {
        return null;
      }
      return url.toString();
    } catch (error) {
      return null;
    }
  }

  function normalizeFinalUrl(value) {
    const text = String(value || "").trim();
    if (!text) {
      return null;
    }

    try {
      const url = new URL(text);
      if (
        (url.protocol !== "http:" && url.protocol !== "https:") ||
        url.username ||
        url.password ||
        !url.hostname
      ) {
        return null;
      }
      return url.origin + url.pathname;
    } catch (error) {
      return null;
    }
  }

  function sanitizeText(value) {
    return String(value === null || value === undefined ? "" : value).replace(
      /https?:\/\/[^\s"'<>]+/g,
      function (url) {
        return normalizeSafeUrl(url) || "[URL 已隐藏]";
      }
    );
  }

  function sanitizeTarget(target) {
    return {
      id: String(target.id || ""),
      name: sanitizeText(target.name || ""),
      safeUrl: normalizeSafeUrl(target.safeUrl),
      createdAt: target.createdAt || null,
      updatedAt: target.updatedAt || null,
    };
  }

  function sanitizeSession(session) {
    return {
      id: String(session.id || ""),
      startedAt: session.startedAt || null,
      endedAt: session.endedAt || null,
      intervalMs: Number(session.intervalMs) || 0,
      targetSnapshots: Array.isArray(session.targetSnapshots)
        ? session.targetSnapshots.map(sanitizeTarget)
        : [],
      status: sanitizeText(session.status || ""),
    };
  }

  function sanitizeSample(sample) {
    return {
      id: String(sample.id || ""),
      sessionId: String(sample.sessionId || ""),
      roundId: Number(sample.roundId) || 0,
      targetId: String(sample.targetId || ""),
      targetName: sanitizeText(sample.targetName || ""),
      safeUrl: normalizeSafeUrl(sample.safeUrl),
      sampledAt: sample.sampledAt || sample.completedAt || null,
      startedAt: sample.startedAt || null,
      completedAt: sample.completedAt || null,
      durationMs: Number(sample.durationMs) || 0,
      httpStatus:
        typeof sample.httpStatus === "number" ? sample.httpStatus : null,
      responseReadable: sample.responseReadable === true,
      category: sanitizeText(sample.category || "unknown-error"),
      errorCategory: sample.errorCategory
        ? sanitizeText(sample.errorCategory)
        : null,
      requestMethod: sample.requestMethod || null,
      redirected: sample.redirected === true,
      finalUrl: normalizeFinalUrl(sample.finalUrl),
    };
  }

  function filterSamplesForTarget(samples, targetId) {
    return (Array.isArray(samples) ? samples : []).filter(function (sample) {
      return sample.targetId === targetId;
    });
  }

  function calculateChange(baselineValue, currentValue) {
    if (
      typeof baselineValue !== "number" ||
      typeof currentValue !== "number"
    ) {
      return {
        absolute: null,
        percent: null,
        percentUnavailable: true,
      };
    }

    const absolute = Math.round((currentValue - baselineValue) * 100) / 100;
    return {
      absolute,
      percent:
        baselineValue === 0
          ? null
          : Math.round((absolute / baselineValue) * 10000) / 100,
      percentUnavailable: baselineValue === 0,
    };
  }

  function comparePeriods(options) {
    const settings = options || {};
    const monitorCore = getMonitorCore(settings);
    const targetId =
      typeof settings.targetId === "string" ? settings.targetId.trim() : "";

    if (!targetId) {
      throw new RangeError("时间段比较必须选择同一个目标。");
    }

    const baselineSamples = filterSamplesForTarget(
      settings.baselineSamples,
      targetId
    );
    const currentSamples = filterSamplesForTarget(
      settings.currentSamples,
      targetId
    );
    const baseline = monitorCore.calculateStatistics(baselineSamples);
    const current = monitorCore.calculateStatistics(currentSamples);
    const changes = {};

    COMPARISON_FIELDS.forEach(function (field) {
      changes[field] = calculateChange(baseline[field], current[field]);
    });

    return {
      targetId,
      baseline: {
        startTime: settings.baselineStartTime || null,
        endTime: settings.baselineEndTime || null,
        statistics: baseline,
      },
      current: {
        startTime: settings.currentStartTime || null,
        endTime: settings.currentEndTime || null,
        statistics: current,
      },
      changes,
      empty: baseline.sampleCount === 0 || current.sampleCount === 0,
    };
  }

  function buildExportPayload(options) {
    const settings = options || {};
    const monitorCore = getMonitorCore(settings);
    const samples = (Array.isArray(settings.samples) ? settings.samples : [])
      .map(sanitizeSample);
    const sampleTargetIds = new Set(
      samples.map(function (sample) {
        return sample.targetId;
      })
    );
    const sampleSessionIds = new Set(
      samples.map(function (sample) {
        return sample.sessionId;
      })
    );
    // 导出只包含样本实际引用的目标与会话，避免筛选单个目标时泄露其他目标。
    const targets = (Array.isArray(settings.targets) ? settings.targets : [])
      .filter(function (target) {
        return sampleTargetIds.has(String(target.id || ""));
      })
      .map(sanitizeTarget);
    const sessions = (Array.isArray(settings.sessions) ? settings.sessions : [])
      .filter(function (session) {
        return sampleSessionIds.has(String(session.id || ""));
      })
      .map(function (session) {
        const sanitized = sanitizeSession({
          ...session,
          targetSnapshots: Array.isArray(session.targetSnapshots)
            ? session.targetSnapshots.filter(function (target) {
                return sampleTargetIds.has(String(target.id || ""));
              })
            : [],
        });
        return sanitized;
      });
    const filters = settings.filters || {};

    return {
      schemaVersion: EXPORT_SCHEMA_VERSION,
      exportedAt: new Date(settings.now ? settings.now() : Date.now()).toISOString(),
      filters: {
        targetId: filters.targetId || null,
        startTime: filters.startTime || null,
        endTime: filters.endTime || null,
        preset: filters.preset || null,
      },
      targets,
      sessions,
      samples,
      statistics: {
        overall: monitorCore.calculateStatistics(samples),
        byTarget: monitorCore.calculateStatisticsByTarget(samples),
      },
    };
  }

  function buildExportFileName(dateValue) {
    const date = new Date(dateValue || Date.now());
    const stamp = Number.isNaN(date.getTime())
      ? "unknown-time"
      : date.toISOString().replace(/[:.]/g, "-");
    return "network-monitor-history-" + stamp + ".json";
  }

  const NetworkMonitorAnalysis = {
    EXPORT_SCHEMA_VERSION,
    COMPARISON_FIELDS,
    normalizeSafeUrl,
    normalizeFinalUrl,
    sanitizeTarget,
    sanitizeSession,
    sanitizeSample,
    calculateChange,
    comparePeriods,
    buildExportPayload,
    buildExportFileName,
  };

  globalScope.NetworkMonitorAnalysis = NetworkMonitorAnalysis;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = NetworkMonitorAnalysis;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
