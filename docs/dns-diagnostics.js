// DNS 服务连接诊断。浏览器中挂到 window.DnsDiagnostics，Node 测试中导出模块。
(function (globalScope) {
  const DIAGNOSTIC_DOMAIN = "example.com";
  const DIAGNOSTIC_RECORD_TYPE = "A";
  const DNS_STATUS_NAMES = {
    0: "NOERROR",
    1: "FORMERR",
    2: "SERVFAIL",
    3: "NXDOMAIN",
    4: "NOTIMP",
    5: "REFUSED",
  };
  const DIAGNOSTIC_LABELS = {
    success: "连接与 DNS 查询成功",
    timeout: "请求超时",
    "browser-network-error": "浏览器网络错误",
    "http-error": "HTTP 错误",
    "dns-error": "DNS 错误",
    "dns-truncated": "DNS 响应截断",
    "parse-error": "DNS 响应解析失败",
    "unknown-error": "未知错误",
  };

  // 浏览器使用页面已加载的 DnsCompare，Node 测试使用同目录模块。
  function getDnsCompare() {
    if (globalScope.DnsCompare) {
      return globalScope.DnsCompare;
    }

    if (typeof module !== "undefined" && module.exports) {
      return require("./dns-compare.js");
    }

    throw new Error("DNS 对比模块未加载");
  }

  function isHttpSuccess(status) {
    return typeof status === "number" && status >= 200 && status < 300;
  }

  // 将查询结果归类为诊断界面需要显示的状态。
  function classifyDiagnostic(outcome) {
    const errorType = outcome.error ? outcome.error.type : null;

    if (outcome.kind === "truncated" || errorType === "truncated") {
      return "dns-truncated";
    }

    if (errorType === "timeout") {
      return "timeout";
    }

    if (errorType === "browser-network-error") {
      return "browser-network-error";
    }

    if (errorType === "http") {
      return "http-error";
    }

    if (
      errorType === "json" ||
      errorType === "binary" ||
      errorType === "validation"
    ) {
      return "parse-error";
    }

    if (errorType === "dns-status" || outcome.dnsStatus === 3) {
      return "dns-error";
    }

    if (outcome.dnsStatus === 0) {
      return "success";
    }

    return "unknown-error";
  }

  function getDnsStatusName(status) {
    if (typeof status !== "number") {
      return null;
    }

    return DNS_STATUS_NAMES[status] || "RCODE " + status;
  }

  function getRequestStatus(outcome, requestSuccessful) {
    const errorType = outcome.error ? outcome.error.type : null;

    if (requestSuccessful) {
      return "success";
    }

    if (errorType === "timeout") {
      return "timeout";
    }

    if (errorType === "browser-network-error") {
      return "browser-network-error";
    }

    if (errorType === "http") {
      return "http-error";
    }

    return "unknown-error";
  }

  // 将 DNS 对比模块的结果转换成独立、扁平的诊断数据结构。
  function mapOutcomeToDiagnostic(outcome) {
    const category = classifyDiagnostic(outcome);
    const httpStatus =
      typeof outcome.httpStatus === "number" ? outcome.httpStatus : null;
    const dnsStatus =
      typeof outcome.dnsStatus === "number" ? outcome.dnsStatus : null;
    const requestSuccessful = isHttpSuccess(httpStatus);
    const errorDetail =
      outcome.error && outcome.error.message
        ? outcome.error.message
        : null;

    return {
      provider: outcome.provider,
      providerId: outcome.providerId,
      requestSuccessful,
      requestStatus: getRequestStatus(outcome, requestSuccessful),
      durationMs: Math.max(0, Math.round(outcome.durationMs || 0)),
      httpStatus,
      dnsStatus,
      dnsStatusName: getDnsStatusName(dnsStatus),
      category,
      errorDetail,
      testedAt: outcome.testedAt || new Date().toISOString(),
    };
  }

  function getDiagnosticLabel(category) {
    return DIAGNOSTIC_LABELS[category] || DIAGNOSTIC_LABELS["unknown-error"];
  }

  // 三个服务使用同一固定查询并行诊断，各自拥有独立超时。
  async function runDnsDiagnostics(options) {
    const settings = options || {};
    const dnsCompare = getDnsCompare();
    const providers = settings.providers || dnsCompare.DNS_PROVIDERS;
    const fetchImpl = settings.fetchImpl || globalScope.fetch;
    const timeoutMs = settings.timeoutMs || dnsCompare.DEFAULT_TIMEOUT_MS;
    const domain = settings.domain || DIAGNOSTIC_DOMAIN;
    const recordType = settings.recordType || DIAGNOSTIC_RECORD_TYPE;
    const requestPromises = providers.map(function (provider) {
      return dnsCompare.queryProvider(
        provider,
        domain,
        recordType,
        fetchImpl,
        timeoutMs
      );
    });
    const settledResults = await Promise.allSettled(requestPromises);

    return settledResults.map(function (settledResult, index) {
      if (settledResult.status === "fulfilled") {
        return mapOutcomeToDiagnostic(settledResult.value);
      }

      const provider = providers[index];
      return mapOutcomeToDiagnostic({
        provider: provider.name,
        providerId: provider.id,
        kind: "failed",
        durationMs: 0,
        httpStatus: null,
        dnsStatus: null,
        testedAt: new Date().toISOString(),
        error: {
          type:
            settledResult.reason instanceof TypeError
              ? "browser-network-error"
              : "unknown",
          message:
            settledResult.reason && settledResult.reason.message
              ? settledResult.reason.message
              : "诊断请求发生未知错误",
        },
      });
    });
  }

  function formatCopyTime(testedAt) {
    const date = new Date(testedAt);

    if (Number.isNaN(date.getTime())) {
      return "未知";
    }

    return date.toISOString();
  }

  // 生成纯文本报告，不包含用户的公网 IP 或浏览器环境信息。
  function buildDiagnosticsCopyText(results) {
    const lines = [
      "Network Toolbox - DNS 服务连接诊断",
      "测试查询：" + DIAGNOSTIC_DOMAIN + " · " + DIAGNOSTIC_RECORD_TYPE,
      "说明：HTTP 成功不代表 DNS 解析成功。",
    ];

    results.forEach(function (result) {
      lines.push("");
      lines.push("服务：" + result.provider);
      lines.push("诊断状态：" + getDiagnosticLabel(result.category));
      lines.push("测试时间：" + formatCopyTime(result.testedAt));
      lines.push("请求耗时：" + result.durationMs + " ms");
      lines.push(
        "HTTP 请求成功：" + (result.requestSuccessful ? "是" : "否")
      );
      lines.push(
        "HTTP 状态：" +
          (result.httpStatus === null
            ? "未取得"
            : String(result.httpStatus))
      );
      lines.push(
        "DNS RCODE：" +
          (result.dnsStatus === null
            ? "未取得"
            : result.dnsStatus + " (" + result.dnsStatusName + ")")
      );
      lines.push(
        "错误说明：" + (result.errorDetail || "无")
      );
    });

    return lines.join("\n");
  }

  const DnsDiagnostics = {
    DIAGNOSTIC_DOMAIN,
    DIAGNOSTIC_RECORD_TYPE,
    DNS_STATUS_NAMES,
    runDnsDiagnostics,
    mapOutcomeToDiagnostic,
    classifyDiagnostic,
    getDiagnosticLabel,
    buildDiagnosticsCopyText,
  };

  globalScope.DnsDiagnostics = DnsDiagnostics;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = DnsDiagnostics;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
