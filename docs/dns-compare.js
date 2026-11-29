// DNS 多服务器查询与比较核心。
(function (globalScope) {
  const DEFAULT_TIMEOUT_MS = 12000;
  const DNS_TYPE_NAMES = {
    1: "A",
    2: "NS",
    5: "CNAME",
    15: "MX",
    16: "TXT",
    28: "AAAA",
  };
  const DNS_PROVIDERS = [
    {
      id: "cloudflare",
      name: "Cloudflare",
      protocol: "json",
      endpoint: "https://cloudflare-dns.com/dns-query",
    },
    {
      id: "google",
      name: "Google",
      protocol: "json",
      endpoint: "https://dns.google/resolve",
    },
    {
      id: "quad9",
      name: "Quad9",
      protocol: "wire",
      endpoint: "https://dns.quad9.net/dns-query",
    },
  ];
  const DNS_STATUS_MESSAGES = {
    0: "DNS 查询成功（NOERROR）",
    1: "DNS 请求格式错误（FORMERR）",
    2: "DNS 服务处理失败（SERVFAIL）",
    3: "域名不存在（NXDOMAIN）",
    4: "DNS 服务不支持该查询（NOTIMP）",
    5: "DNS 服务拒绝查询（REFUSED）",
  };

  // 浏览器使用页面已加载的 DnsWire，Node 测试使用同目录模块。
  function getDnsWire() {
    if (globalScope.DnsWire) {
      return globalScope.DnsWire;
    }

    if (typeof module !== "undefined" && module.exports) {
      return require("./dns-wire.js");
    }

    throw new Error("DNS Wire Format 模块未加载");
  }

  function createProviderError(type, message, details) {
    const error = new Error(message);
    error.failureType = type;
    Object.assign(error, details || {});
    return error;
  }

  function normalizeRecordType(value, fallback) {
    const text = String(value === null || value === undefined ? "" : value)
      .trim()
      .toUpperCase();

    if (DNS_TYPE_NAMES[text]) {
      return DNS_TYPE_NAMES[text];
    }

    return text || fallback;
  }

  function adaptJsonAnswer(answer, queryType) {
    const record =
      answer && typeof answer === "object" ? answer : {};
    const ttl = Number(record.TTL);

    return {
      name: String(record.name || "").trim(),
      type: normalizeRecordType(record.type, queryType),
      ttl: Number.isFinite(ttl) ? ttl : null,
      data: String(record.data === undefined ? "" : record.data).trim(),
    };
  }

  function adaptJsonResponse(data, queryType) {
    if (!data || typeof data !== "object") {
      throw createProviderError("json", "DNS JSON 响应格式错误");
    }

    const dnsStatus = Number(data.Status);

    if (
      data.Status === null ||
      data.Status === undefined ||
      data.Status === "" ||
      !Number.isInteger(dnsStatus) ||
      dnsStatus < 0 ||
      dnsStatus > 15
    ) {
      throw createProviderError("json", "DNS JSON 响应缺少有效状态码");
    }

    const answers = Array.isArray(data.Answer)
      ? data.Answer.map(function (answer) {
          return adaptJsonAnswer(answer, queryType);
        })
      : [];

    return {
      dnsStatus,
      truncated: data.TC === true,
      answers,
    };
  }

  function getHttpErrorMessage(status) {
    return "HTTP 状态 " + status;
  }

  function getDnsStatusMessage(status) {
    return DNS_STATUS_MESSAGES[status] || "DNS 返回状态码 " + status;
  }

  async function fetchJsonProvider(
    provider,
    domain,
    recordType,
    fetchImpl,
    signal
  ) {
    const requestUrl = new URL(provider.endpoint);
    requestUrl.searchParams.set("name", domain);
    requestUrl.searchParams.set("type", recordType);

    const response = await fetchImpl(requestUrl.toString(), {
      headers: {
        Accept: "application/dns-json",
      },
      cache: "no-store",
      signal,
    });

    if (!response.ok) {
      throw createProviderError(
        "http",
        getHttpErrorMessage(response.status),
        { httpStatus: response.status }
      );
    }

    let data;

    try {
      data = await response.json();
    } catch (error) {
      throw createProviderError(
        "json",
        "JSON 解析失败：" + error.message,
        { httpStatus: response.status }
      );
    }

    try {
      return {
        ...adaptJsonResponse(data, recordType),
        httpStatus: response.status,
      };
    } catch (error) {
      error.httpStatus = response.status;
      throw error;
    }
  }

  async function fetchWireProvider(
    provider,
    domain,
    recordType,
    fetchImpl,
    signal
  ) {
    const dnsWire = getDnsWire();
    let queryMessage;

    try {
      queryMessage = dnsWire.buildDnsQuery(domain, recordType);
    } catch (error) {
      throw createProviderError("validation", error.message);
    }

    const requestUrl = dnsWire.buildDohGetUrl(provider.endpoint, queryMessage);
    const response = await fetchImpl(requestUrl, {
      method: "GET",
      headers: {
        Accept: "application/dns-message",
      },
      cache: "no-store",
      signal,
    });

    if (!response.ok) {
      throw createProviderError(
        "http",
        getHttpErrorMessage(response.status),
        { httpStatus: response.status }
      );
    }

    let responseBuffer;

    try {
      responseBuffer = await response.arrayBuffer();
    } catch (error) {
      throw createProviderError(
        "binary",
        "DNS 二进制响应读取失败",
        { httpStatus: response.status }
      );
    }

    try {
      return {
        ...dnsWire.parseDnsResponse(responseBuffer, dnsWire.QUERY_ID),
        httpStatus: response.status,
      };
    } catch (error) {
      throw createProviderError(
        "binary",
        error.message,
        { httpStatus: response.status }
      );
    }
  }

  function getFailureType(error) {
    if (error.name === "AbortError") {
      return "timeout";
    }

    if (error.failureType) {
      return error.failureType;
    }

    if (error instanceof TypeError) {
      return "browser-network-error";
    }

    if (error.code === "DNS_BINARY_ERROR") {
      return "binary";
    }

    return "unknown";
  }

  function getFailureMessage(error, failureType, timeoutMs) {
    if (failureType === "timeout") {
      return (
        "请求超时（" +
        timeoutMs +
        " ms）：在截止时间前未获得完整 HTTP 响应，无法判断底层原因"
      );
    }

    if (failureType === "browser-network-error") {
      return "浏览器未能完成请求；具体原因可能来自网络、代理、浏览器策略或跨域限制，当前无法进一步判断";
    }

    return error.message || "请求失败";
  }

  // 每个服务单独计时和超时，最终返回同一套字段。
  async function queryProvider(
    provider,
    domain,
    recordType,
    fetchImpl,
    timeoutMs
  ) {
    const startedAt = Date.now();
    const testedAt = new Date(startedAt).toISOString();
    const controller = new AbortController();
    const timeoutId = setTimeout(function () {
      controller.abort();
    }, timeoutMs);
    try {
      const parsed =
        provider.protocol === "wire"
          ? await fetchWireProvider(
              provider,
              domain,
              recordType,
              fetchImpl,
              controller.signal
            )
          : await fetchJsonProvider(
              provider,
              domain,
              recordType,
              fetchImpl,
              controller.signal
            );
      const durationMs = Date.now() - startedAt;

      if (parsed.truncated) {
        return {
          provider: provider.name,
          providerId: provider.id,
          kind: "truncated",
          durationMs,
          httpStatus:
            typeof parsed.httpStatus === "number"
              ? parsed.httpStatus
              : null,
          dnsStatus: parsed.dnsStatus,
          answers: [],
          truncated: true,
          testedAt,
          error: {
            type: "truncated",
            message: "DNS 响应被截断，未将不完整答案作为成功结果",
          },
        };
      }

      if (parsed.dnsStatus !== 0 && parsed.dnsStatus !== 3) {
        return {
          provider: provider.name,
          providerId: provider.id,
          kind: "failed",
          durationMs,
          httpStatus:
            typeof parsed.httpStatus === "number"
              ? parsed.httpStatus
              : null,
          dnsStatus: parsed.dnsStatus,
          answers: [],
          truncated: false,
          testedAt,
          error: {
            type: "dns-status",
            message: getDnsStatusMessage(parsed.dnsStatus),
          },
        };
      }

      return {
        provider: provider.name,
        providerId: provider.id,
        kind:
          parsed.dnsStatus === 3
            ? "empty"
            : parsed.answers.length > 0
              ? "success"
              : "empty",
        durationMs,
        httpStatus:
          typeof parsed.httpStatus === "number"
            ? parsed.httpStatus
            : null,
        dnsStatus: parsed.dnsStatus,
        answers: parsed.dnsStatus === 3 ? [] : parsed.answers,
        truncated: false,
        testedAt,
        error: null,
      };
    } catch (error) {
      // 优先根据 AbortController 的状态识别超时，避免不同浏览器抛出不同错误类型。
      const failureType = controller.signal.aborted
        ? "timeout"
        : getFailureType(error);
      return {
        provider: provider.name,
        providerId: provider.id,
        kind: "failed",
        durationMs: Date.now() - startedAt,
        httpStatus:
          typeof error.httpStatus === "number" ? error.httpStatus : null,
        dnsStatus: null,
        answers: [],
        truncated: false,
        testedAt,
        error: {
          type: failureType,
          message: getFailureMessage(error, failureType, timeoutMs),
          httpStatus: error.httpStatus || null,
        },
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async function queryAllProviders(options) {
    const settings = options || {};
    const providers = settings.providers || DNS_PROVIDERS;
    const fetchImpl = settings.fetchImpl || globalScope.fetch;
    const timeoutMs = settings.timeoutMs || DEFAULT_TIMEOUT_MS;
    const requestPromises = providers.map(function (provider) {
      return queryProvider(
        provider,
        settings.domain,
        settings.recordType,
        fetchImpl,
        timeoutMs
      );
    });
    const settledResults = await Promise.allSettled(requestPromises);

    return settledResults.map(function (settledResult, index) {
      if (settledResult.status === "fulfilled") {
        return settledResult.value;
      }

      const provider = providers[index];
      return {
        provider: provider.name,
        providerId: provider.id,
        kind: "failed",
        durationMs: 0,
        httpStatus: null,
        dnsStatus: null,
        answers: [],
        truncated: false,
        testedAt: new Date().toISOString(),
        error: {
          type: getFailureType(settledResult.reason),
          message: getFailureMessage(
            settledResult.reason,
            getFailureType(settledResult.reason),
            timeoutMs
          ),
        },
      };
    });
  }

  function normalizeHostname(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/\.$/, "");
  }

  function normalizeIPv4(value) {
    const text = String(value || "").trim();
    const parts = text.split(".");

    if (parts.length !== 4) {
      return text;
    }

    const valid = parts.every(function (part) {
      return /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255;
    });

    return valid ? parts.map(Number).join(".") : text;
  }

  function normalizeIPv6(value) {
    const text = String(value || "").trim().toLowerCase();

    try {
      return new URL("http://[" + text + "]/").hostname.slice(1, -1);
    } catch (error) {
      return text;
    }
  }

  // TXT 的引号只是 DNS 展示格式；连接字符片段，但保留正文大小写。
  function normalizeTxtData(value) {
    const text = String(value || "").trim();

    if (!text.startsWith('"')) {
      return text;
    }

    const chunks = [];
    let index = 0;
    let valid = true;

    while (index < text.length) {
      while (index < text.length && /\s/.test(text[index])) {
        index += 1;
      }

      if (index >= text.length) {
        break;
      }

      if (text[index] !== '"') {
        valid = false;
        break;
      }

      index += 1;
      let chunk = "";
      let closed = false;

      while (index < text.length) {
        const character = text[index];

        if (character === "\\" && index + 1 < text.length) {
          chunk += text[index + 1];
          index += 2;
        } else if (character === '"') {
          index += 1;
          closed = true;
          break;
        } else {
          chunk += character;
          index += 1;
        }
      }

      if (!closed) {
        valid = false;
        break;
      }

      chunks.push(chunk);
    }

    return valid && chunks.length > 0 ? chunks.join("") : text;
  }

  function normalizeAnswer(answer, queryType) {
    const type = normalizeRecordType(answer.type, queryType);
    const name = normalizeHostname(answer.name);
    let data = String(answer.data === undefined ? "" : answer.data).trim();

    if (type === "A") {
      data = normalizeIPv4(data);
    } else if (type === "AAAA") {
      data = normalizeIPv6(data);
    } else if (type === "CNAME" || type === "NS") {
      data = normalizeHostname(data);
    } else if (type === "MX") {
      const match = data.match(/^(\d+)\s+(.+)$/);

      if (match) {
        const exchange = match[2].trim();
        data =
          Number(match[1]) +
          " " +
          (exchange === "." ? "." : normalizeHostname(exchange));
      }
    } else if (type === "TXT") {
      data = normalizeTxtData(data);
    }

    return { type, name, data };
  }

  function buildCanonicalAnswers(outcome, queryType) {
    return outcome.answers
      .map(function (answer) {
        return normalizeAnswer(answer, queryType);
      })
      .sort(function (left, right) {
        return JSON.stringify(left).localeCompare(JSON.stringify(right));
      });
  }

  function summarizeConsistency(outcomes, queryType) {
    const incompleteProviders = outcomes.filter(function (outcome) {
      return outcome.kind === "failed" || outcome.kind === "truncated";
    });

    if (incompleteProviders.length > 0) {
      return {
        status: "incomplete",
        title: "无法完整比较",
        message:
          incompleteProviders
            .map(function (outcome) {
              return (
                outcome.provider +
                (outcome.kind === "truncated" ? " 响应被截断" : " 请求失败")
              );
            })
            .join("、") + "，其他服务的结果仍已保留。",
      };
    }

    const canonicalGroups = outcomes.map(function (outcome) {
      return JSON.stringify(buildCanonicalAnswers(outcome, queryType));
    });
    const allEmpty = outcomes.every(function (outcome) {
      return outcome.answers.length === 0;
    });
    const allMatch = canonicalGroups.every(function (group) {
      return group === canonicalGroups[0];
    });

    if (allEmpty) {
      return {
        status: "empty",
        title: "全部无记录",
        message: "三个服务均正常响应，但没有找到对应记录。",
      };
    }

    if (allMatch) {
      return {
        status: "consistent",
        title: "结果一致",
        message: "三个服务的规范化解析记录相同，比较时忽略 TTL 和记录顺序。",
      };
    }

    return {
      status: "different",
      title: "结果不同",
      message: "规范化解析记录存在差异，这不一定代表某个 DNS 服务故障。",
    };
  }

  function buildComparisonCopyText(domain, recordType, outcomes, summary) {
    const lines = [
      "Network Toolbox - DNS 多服务器对比",
      "查询域名：" + domain,
      "记录类型：" + recordType,
      "",
    ];

    outcomes.forEach(function (outcome) {
      const kindLabel =
        outcome.kind === "success"
          ? "成功"
          : outcome.kind === "empty"
            ? "无记录"
            : outcome.kind === "truncated"
              ? "截断"
              : "失败";
      lines.push(
        outcome.provider +
          " | " +
          kindLabel +
          " | " +
          Math.max(0, Math.round(outcome.durationMs)) +
          " ms | " +
          (outcome.dnsStatus === null
            ? outcome.error && outcome.error.message
              ? outcome.error.message
              : "未取得 DNS 状态"
            : "状态码 " + outcome.dnsStatus)
      );

      if (outcome.kind === "failed" || outcome.kind === "truncated") {
        lines.push(
          "错误类型：" +
            (outcome.error ? outcome.error.type : "unknown")
        );
        lines.push(
          "错误信息：" +
            (outcome.error ? outcome.error.message : "请求失败")
        );
      } else if (outcome.kind === "empty") {
        lines.push("解析结果：无记录");
      } else {
        outcome.answers.forEach(function (answer) {
          lines.push(
            answer.type +
              " | " +
              answer.name +
              (answer.ttl === null ? "" : " | TTL " + answer.ttl) +
              " | " +
              answer.data
          );
        });
      }
      lines.push("");
    });

    lines.push("一致性：" + summary.title);
    lines.push(summary.message);
    return lines.join("\n");
  }

  const DnsCompare = {
    DEFAULT_TIMEOUT_MS,
    DNS_PROVIDERS,
    DNS_STATUS_MESSAGES,
    normalizeAnswer,
    buildCanonicalAnswers,
    summarizeConsistency,
    queryProvider,
    queryAllProviders,
    buildComparisonCopyText,
  };

  globalScope.DnsCompare = DnsCompare;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = DnsCompare;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
