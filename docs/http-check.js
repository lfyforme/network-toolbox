// HTTP/HTTPS 响应检测。浏览器中挂到 window.HttpCheck，Node 测试中导出模块。
(function (globalScope) {
  const DEFAULT_TIMEOUT_MS = 12000;
  const DEFAULT_CONCURRENCY = 2;
  const MAX_URLS = 10;
  const MAX_URL_LENGTH = 2048;
  const CATEGORY_LABELS = {
    success: "检测成功",
    "http-error": "HTTP 错误",
    timeout: "请求超时",
    aborted: "请求已取消",
    "browser-network-error": "浏览器网络错误",
    "opaque-response": "无法读取 HTTP 状态",
    "invalid-url": "无效 URL",
    "unknown-error": "未知错误",
  };
  let activeSession = null;

  function getNow() {
    return typeof globalScope.performance !== "undefined" &&
      typeof globalScope.performance.now === "function"
      ? globalScope.performance.now()
      : Date.now();
  }

  function getResultLabel(category) {
    return CATEGORY_LABELS[category] || CATEGORY_LABELS["unknown-error"];
  }

  function parseInputUrls(value) {
    const urls = String(value || "")
      .split(/\r?\n/)
      .map(function (line) {
        return line.trim();
      })
      .filter(function (line) {
        return line.length > 0;
      });

    if (urls.length === 0) {
      return {
        urls: [],
        error: "请至少输入一个网址。",
      };
    }

    if (urls.length > MAX_URLS) {
      return {
        urls: [],
        error: "一次最多检测 " + MAX_URLS + " 个网址。",
      };
    }

    return { urls, error: null };
  }

  // URL 展示时隐藏查询参数和 fragment。路径仍可能含敏感内容。
  function toSafeUrl(value) {
    try {
      const url =
        value instanceof URL ? new URL(value.href) : new URL(String(value).trim());

      if (url.protocol !== "http:" && url.protocol !== "https:") {
        return "不支持的 URL";
      }

      return (
        url.origin +
        url.pathname +
        (url.search ? "?[查询参数已隐藏]" : "")
      );
    } catch (error) {
      return "无效 URL";
    }
  }

  function validateUrl(value) {
    const text = String(value || "").trim();

    if (!text || text.length > MAX_URL_LENGTH) {
      return {
        valid: false,
        errorDetail: "网址为空或长度超过浏览器可安全处理的范围。",
      };
    }

    let url;

    try {
      url = new URL(text);
    } catch (error) {
      return {
        valid: false,
        errorDetail:
          "请输入完整网址，例如 https://example.com，不支持相对地址。",
      };
    }

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return {
        valid: false,
        errorDetail: "只支持 HTTP 和 HTTPS 协议。",
      };
    }

    if (url.username || url.password) {
      return {
        valid: false,
        errorDetail: "网址不能包含用户名或密码。",
      };
    }

    url.hash = "";

    return {
      valid: true,
      url,
      safeUrl: toSafeUrl(url),
      errorDetail: null,
    };
  }

  function createInvalidResult(input, validation) {
    return {
      safeUrl: toSafeUrl(input),
      requestMethod: null,
      fallbackUsed: false,
      fetchResolved: false,
      responseReadable: false,
      responseType: null,
      httpSuccess: false,
      httpStatus: null,
      durationMs: 0,
      finalUrl: null,
      redirected: false,
      bodyValidated: false,
      scope: "response-headers-only",
      category: "invalid-url",
      errorDetail: validation.errorDetail,
      timedOut: false,
      testedAt: new Date().toISOString(),
    };
  }

  function createEmptyResult(safeUrl, values) {
    const settings = values || {};

    return {
      safeUrl,
      requestMethod: settings.requestMethod || null,
      fallbackUsed: Boolean(settings.fallbackUsed),
      fetchResolved: Boolean(settings.fetchResolved),
      responseReadable: Boolean(settings.responseReadable),
      responseType: settings.responseType || null,
      httpSuccess: Boolean(settings.httpSuccess),
      httpStatus:
        typeof settings.httpStatus === "number" ? settings.httpStatus : null,
      durationMs: Math.max(0, Math.round(settings.durationMs || 0)),
      finalUrl: settings.finalUrl || null,
      redirected: Boolean(settings.redirected),
      bodyValidated: false,
      scope: "response-headers-only",
      category: settings.category || "unknown-error",
      errorDetail: settings.errorDetail || null,
      timedOut: Boolean(settings.timedOut),
      testedAt: settings.testedAt || new Date().toISOString(),
    };
  }

  function cancelResponseBody(response) {
    try {
      if (response && response.body && typeof response.body.cancel === "function") {
        const cancelPromise = response.body.cancel();

        if (cancelPromise && typeof cancelPromise.catch === "function") {
          cancelPromise.catch(function () {
            // 取消正文失败不影响已经取得的响应头和 HTTP 状态。
          });
        }
      }
    } catch (error) {
      // 部分浏览器不允许取消已经结束的正文，此处保持静默。
    }
  }

  function getReadableResponseValues(response, requestMethod, fallbackUsed) {
    const responseType = response.type || null;
    const fetchResolved = true;
    const responseReadable =
      responseType === "basic" || responseType === "cors";
    const httpStatus =
      responseReadable && Number.isInteger(response.status) && response.status > 0
        ? response.status
        : null;
    const httpSuccess =
      typeof httpStatus === "number" && httpStatus >= 200 && httpStatus < 300;
    let category = "unknown-error";
    let errorDetail = "浏览器返回了无法识别的响应类型。";

    if (responseType === "opaque") {
      category = "opaque-response";
      errorDetail =
        "浏览器得到了 opaque 响应，但无法读取 HTTP 状态码，因此不能判定检测成功。";
    } else if (responseReadable) {
      category = httpSuccess ? "success" : "http-error";
      errorDetail = httpSuccess
        ? null
        : httpStatus >= 300 && httpStatus < 400
          ? "目标返回 HTTP " + httpStatus + "，浏览器未得到可读取的最终页面。"
          : "目标返回 HTTP " + httpStatus + "。";
    }

    return {
      responseType,
      fetchResolved,
      responseReadable,
      httpStatus,
      httpSuccess,
      category,
      errorDetail,
      finalUrl:
        responseReadable && response.url ? toSafeUrl(response.url) : null,
      redirected: responseReadable ? Boolean(response.redirected) : false,
      requestMethod,
      fallbackUsed,
    };
  }

  function buildFetchOptions(method, signal) {
    return {
      method,
      mode: "cors",
      redirect: "follow",
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal,
    };
  }

  // 一个 URL 只创建一个控制器和一个 12 秒总预算，HEAD 与 GET 共同使用。
  async function checkValidUrl(session, url, safeUrl) {
    if (session.canceled) {
      return createEmptyResult(safeUrl, {
        category: "aborted",
        errorDetail: "新一轮检测已开始，本次请求已取消。",
      });
    }

    const startedAtNumber = getNow();
    const testedAt = new Date().toISOString();
    const controller = new AbortController();
    let timedOut = false;
    let requestMethod = "HEAD";
    let fallbackUsed = false;
    session.controllers.add(controller);

    const timeoutId = setTimeout(function () {
      timedOut = true;
      controller.abort();
    }, session.timeoutMs);

    try {
      let response = await session.fetchImpl(
        url.toString(),
        buildFetchOptions("HEAD", controller.signal)
      );
      let values = getReadableResponseValues(response, "HEAD", false);
      cancelResponseBody(response);

      if (
        values.responseReadable &&
        (values.httpStatus === 405 || values.httpStatus === 501) &&
        !controller.signal.aborted &&
        !session.canceled
      ) {
        requestMethod = "GET";
        fallbackUsed = true;
        response = await session.fetchImpl(
          url.toString(),
          buildFetchOptions("GET", controller.signal)
        );
        values = getReadableResponseValues(response, "GET", true);
        cancelResponseBody(response);
      }

      if (session.canceled) {
        return createEmptyResult(safeUrl, {
          requestMethod,
          fallbackUsed,
          fetchResolved: values.fetchResolved,
          responseReadable: values.responseReadable,
          responseType: values.responseType,
          httpStatus: values.httpStatus,
          durationMs: getNow() - startedAtNumber,
          category: "aborted",
          errorDetail: "新一轮检测已开始，本次请求已取消。",
          testedAt,
        });
      }

      return createEmptyResult(safeUrl, {
        ...values,
        durationMs: getNow() - startedAtNumber,
        testedAt,
      });
    } catch (error) {
      const durationMs = getNow() - startedAtNumber;

      if (session.canceled) {
        return createEmptyResult(safeUrl, {
          requestMethod,
          fallbackUsed,
          durationMs,
          category: "aborted",
          errorDetail: "新一轮检测已开始，本次请求已取消。",
          timedOut,
          testedAt,
        });
      }

      if (timedOut) {
        return createEmptyResult(safeUrl, {
          requestMethod,
          fallbackUsed,
          durationMs,
          category: "timeout",
          errorDetail:
            "在 " +
            session.timeoutMs +
            " 毫秒总预算内未获得完整的 HTTP 响应；无法判断底层网络原因。",
          timedOut: true,
          testedAt,
        });
      }

      if (controller.signal.aborted) {
        return createEmptyResult(safeUrl, {
          requestMethod,
          fallbackUsed,
          durationMs,
          category: "aborted",
          errorDetail: "请求被取消，但这不代表请求超时。",
          testedAt,
        });
      }

      if (error.name === "AbortError") {
        return createEmptyResult(safeUrl, {
          requestMethod,
          fallbackUsed,
          durationMs,
          category: "aborted",
          errorDetail: "请求被取消，但这不代表请求超时。",
          testedAt,
        });
      }

      if (error instanceof TypeError) {
        return createEmptyResult(safeUrl, {
          requestMethod,
          fallbackUsed,
          durationMs,
          category: "browser-network-error",
          errorDetail:
            "浏览器未能完成请求；可能由跨域限制、DNS、TCP、TLS、代理或浏览器策略导致，当前无法进一步判断。",
          testedAt,
        });
      }

      return createEmptyResult(safeUrl, {
        requestMethod,
        fallbackUsed,
        durationMs,
        category: "unknown-error",
        errorDetail: "检测过程中发生未预期错误。",
        testedAt,
      });
    } finally {
      clearTimeout(timeoutId);
      session.controllers.delete(controller);
    }
  }

  function createCheckSession(options) {
    const settings = options || {};
    const sourceFetch = settings.fetchImpl || globalScope.fetch;

    if (typeof sourceFetch !== "function") {
      throw new TypeError("Fetch API 不可用");
    }

    // 浏览器原生 fetch 依赖 window 作为调用上下文，绑定后再存入会话对象。
    const fetchImpl = sourceFetch.bind(globalScope);
    const timeoutMs =
      typeof settings.timeoutMs === "number" && settings.timeoutMs > 0
        ? settings.timeoutMs
        : DEFAULT_TIMEOUT_MS;
    const requestedConcurrency =
      typeof settings.concurrency === "number"
        ? settings.concurrency
        : DEFAULT_CONCURRENCY;
    const concurrency = Math.max(
      1,
      Math.min(DEFAULT_CONCURRENCY, Math.round(requestedConcurrency))
    );
    const session = {
      fetchImpl,
      timeoutMs,
      concurrency,
      controllers: new Set(),
      canceled: false,
    };

    session.cancel = function () {
      if (session.canceled) {
        return;
      }

      session.canceled = true;
      session.controllers.forEach(function (controller) {
        controller.abort();
      });
    };

    session.checkUrls = async function (inputs, runOptions) {
      const runSettings = runOptions || {};
      const onProgress =
        typeof runSettings.onProgress === "function"
          ? runSettings.onProgress
          : null;
      const inputList = Array.isArray(inputs) ? inputs : [];
      const results = new Array(inputList.length);
      const validJobs = [];
      let completedCount = 0;

      inputList.forEach(function (input, index) {
        const validation = validateUrl(input);

        if (!validation.valid) {
          results[index] = createInvalidResult(input, validation);
          return;
        }

        validJobs.push({
          index,
          safeUrl: validation.safeUrl,
          url: validation.url,
        });
      });

      let nextJobIndex = 0;

      async function worker() {
        while (true) {
          if (session.canceled) {
            // 已排队的任务也返回 aborted，保证每个输入都有对应结果。
            if (nextJobIndex >= validJobs.length) {
              return;
            }
          }

          const jobIndex = nextJobIndex;
          nextJobIndex += 1;

          if (jobIndex >= validJobs.length) {
            return;
          }

          const job = validJobs[jobIndex];
          const result = await checkValidUrl(session, job.url, job.safeUrl);
          results[job.index] = result;
          completedCount += 1;

          if (onProgress) {
            onProgress(completedCount, inputList.length, job.index, result);
          }
        }
      }

      const workerCount = Math.min(session.concurrency, validJobs.length);
      const workers = [];

      for (let index = 0; index < workerCount; index++) {
        workers.push(worker());
      }

      await Promise.all(workers);
      return results;
    };

    return session;
  }

  // 开始新一轮时主动取消上一轮所有尚未结束的请求。
  function startCheckSession(options) {
    if (activeSession) {
      activeSession.cancel();
    }

    activeSession = createCheckSession(options);
    return activeSession;
  }

  function cancelActiveCheckSession() {
    if (activeSession) {
      activeSession.cancel();
    }
  }

  async function checkUrls(inputs, options) {
    const session = createCheckSession(options);
    return session.checkUrls(inputs);
  }

  function buildHttpCheckCopyText(results) {
    const lines = [
      "Network Toolbox - HTTP/HTTPS 连通性检测",
      "说明：HEAD 成功只表示获得 HTTP 响应头，不代表网页正文或资源能够正常加载。",
      "隐私：查询参数和 fragment 已隐藏；路径本身仍可能包含敏感信息。",
    ];

    results.forEach(function (result) {
      lines.push("");
      lines.push("网址：" + result.safeUrl);
      lines.push("检测状态：" + getResultLabel(result.category));
      lines.push(
        "请求方法：" +
          (result.requestMethod || "未发出") +
          (result.fallbackUsed ? "（已从 HEAD 降级）" : "")
      );
      lines.push("请求耗时：" + result.durationMs + " ms");
      lines.push(
        "Fetch 已返回：" + (result.fetchResolved ? "是" : "否")
      );
      lines.push(
        "响应可读取：" + (result.responseReadable ? "是" : "否")
      );
      lines.push(
        "HTTP 状态：" +
          (result.httpStatus === null
            ? "未取得"
            : String(result.httpStatus))
      );
      lines.push("发生重定向：" + (result.redirected ? "是" : "否"));
      lines.push("最终网址：" + (result.finalUrl || "未取得"));
      lines.push("错误说明：" + (result.errorDetail || "无"));
    });

    return lines.join("\n");
  }

  const HttpCheck = {
    DEFAULT_TIMEOUT_MS,
    DEFAULT_CONCURRENCY,
    MAX_URLS,
    CATEGORY_LABELS,
    parseInputUrls,
    toSafeUrl,
    validateUrl,
    createCheckSession,
    startCheckSession,
    cancelActiveCheckSession,
    checkUrls,
    getResultLabel,
    buildHttpCheckCopyText,
  };

  globalScope.HttpCheck = HttpCheck;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = HttpCheck;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
