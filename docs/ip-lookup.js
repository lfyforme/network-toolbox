// 公网 IP 查询核心。浏览器中挂到 window.IpLookup，Node 测试中导出模块。
(function (globalScope) {
  const DEFAULT_TIMEOUT_MS = 12000;
  const DEFAULT_ENDPOINTS = [
    {
      id: "ipify-compatible",
      name: "IPify 兼容接口",
      url: "https://api64.ipify.org?format=json",
      format: "json",
    },
    {
      id: "ipapi",
      name: "ipapi.co",
      url: "https://ipapi.co/ip/",
      format: "text",
    },
    {
      id: "ipify",
      name: "IPify 主接口",
      url: "https://api.ipify.org?format=json",
      format: "json",
    },
  ];

  function isValidIPv4Address(address) {
    const octets = address.split(".");

    if (octets.length !== 4) {
      return false;
    }

    return octets.every(function (octet) {
      if (!/^(0|[1-9]\d{0,2})$/.test(octet)) {
        return false;
      }

      const number = Number(octet);
      return number >= 0 && number <= 255;
    });
  }

  function isValidIPv6Address(address) {
    if (!address.includes(":")) {
      return false;
    }

    try {
      new URL("http://[" + address + "]/");
      return true;
    } catch (error) {
      return false;
    }
  }

  function isValidPublicIp(value) {
    if (typeof value !== "string") {
      return false;
    }

    const address = value.trim();

    if (!address || address.length > 45 || /\s/.test(address)) {
      return false;
    }

    return (
      isValidIPv4Address(address) || isValidIPv6Address(address)
    );
  }

  function createFailure(endpoint, values) {
    return {
      publicIp: "",
      diagnostic: {
        endpointName: endpoint.name,
        endpointUrl: endpoint.url,
        startedAt: values.startedAt,
        durationMs: values.durationMs,
        httpStatus: values.httpStatus,
        success: false,
        errorType: values.errorType,
        errorMessage: values.errorMessage,
      },
    };
  }

  // 请求一个接口，并把成功或失败都转换成结构化诊断结果。
  async function requestEndpoint(endpoint, fetchImpl, timeoutMs) {
    const startedAtNumber = Date.now();
    const startedAt = new Date(startedAtNumber).toISOString();
    const controller = new AbortController();
    let didTimeout = false;
    let httpStatus = null;
    const timeoutId = setTimeout(function () {
      didTimeout = true;
      controller.abort();
    }, timeoutMs);

    try {
      if (typeof fetchImpl !== "function") {
        throw new TypeError("Fetch API 不可用");
      }

      const response = await fetchImpl(endpoint.url, {
        cache: "no-store",
        headers: {
          Accept:
            endpoint.format === "text"
              ? "text/plain"
              : "application/json",
        },
        signal: controller.signal,
      });
      httpStatus = response.status;

      if (!response.ok) {
        return createFailure(endpoint, {
          startedAt,
          durationMs: Date.now() - startedAtNumber,
          httpStatus,
          errorType: "http",
          errorMessage: "HTTP 状态 " + response.status,
        });
      }

      let data;

      try {
        data =
          endpoint.format === "text"
            ? await response.text()
            : await response.json();
      } catch (error) {
        return createFailure(endpoint, {
          startedAt,
          durationMs: Date.now() - startedAtNumber,
          httpStatus,
          errorType: "json",
          errorMessage: "JSON 格式错误：" + error.message,
        });
      }

      let publicIp = "";

      if (endpoint.format === "text") {
        publicIp = String(data || "").trim();
      } else if (data && typeof data === "object" && typeof data.ip === "string") {
        publicIp = data.ip.trim();
      } else {
        return createFailure(endpoint, {
          startedAt,
          durationMs: Date.now() - startedAtNumber,
          httpStatus,
          errorType: "json",
          errorMessage: "JSON 响应缺少有效的 ip 字段",
        });
      }

      if (!isValidPublicIp(publicIp)) {
        return createFailure(endpoint, {
          startedAt,
          durationMs: Date.now() - startedAtNumber,
          httpStatus,
          errorType: "invalid-ip",
          errorMessage: "接口未返回有效的 IPv4 或 IPv6 地址",
        });
      }

      return {
        publicIp,
        diagnostic: {
          endpointName: endpoint.name,
          endpointUrl: endpoint.url,
          startedAt,
          durationMs: Date.now() - startedAtNumber,
          httpStatus,
          success: true,
          errorType: null,
          errorMessage: "",
        },
      };
    } catch (error) {
      let errorType = "unknown";
      let errorMessage = error.message || "未知错误";

      if (didTimeout || error.name === "AbortError") {
        errorType = "timeout";
        errorMessage = "请求超时（" + timeoutMs + " ms）";
      } else if (error instanceof TypeError) {
        errorType = "network";
        errorMessage =
          "网络连接失败，或 CORS/浏览器策略阻止了请求";
      }

      return createFailure(endpoint, {
        startedAt,
        durationMs: Date.now() - startedAtNumber,
        httpStatus,
        errorType,
        errorMessage,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  }

  // 按顺序尝试接口；每个接口都有独立超时，失败不会阻止下一个接口。
  async function lookupPublicIp(options) {
    const settings = options || {};
    const endpoints = settings.endpoints || DEFAULT_ENDPOINTS;
    const fetchImpl = settings.fetchImpl || globalScope.fetch;
    const timeoutMs = settings.timeoutMs || DEFAULT_TIMEOUT_MS;
    const diagnostics = [];

    for (const endpoint of endpoints) {
      const result = await requestEndpoint(endpoint, fetchImpl, timeoutMs);
      diagnostics.push(result.diagnostic);

      if (result.publicIp) {
        return {
          publicIp: result.publicIp,
          diagnostics,
        };
      }
    }

    return {
      publicIp: "",
      diagnostics,
    };
  }

  const IpLookup = {
    DEFAULT_ENDPOINTS,
    isValidIPv4Address,
    isValidIPv6Address,
    isValidPublicIp,
    lookupPublicIp,
  };

  globalScope.IpLookup = IpLookup;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = IpLookup;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
