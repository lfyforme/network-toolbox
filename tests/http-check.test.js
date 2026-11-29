const test = require("node:test");
const assert = require("node:assert/strict");

const HttpCheck = require("../docs/http-check.js");

function corsResponse(options) {
  const settings = options || {};
  const status = settings.status === undefined ? 200 : settings.status;

  return {
    status,
    ok: status >= 200 && status < 300,
    type: settings.type || "cors",
    url:
      settings.url === undefined ? "https://example.com/" : settings.url,
    redirected: Boolean(settings.redirected),
    body: settings.body || null,
  };
}

test("拆分有效输入并忽略空行", function () {
  const parsed = HttpCheck.parseInputUrls(
    "\nhttps://example.com\n\nhttp://example.org/a\n"
  );

  assert.deepEqual(parsed.urls, [
    "https://example.com",
    "http://example.org/a",
  ]);
  assert.equal(parsed.error, null);
});

test("拒绝空输入和超过十个网址", function () {
  assert.equal(HttpCheck.parseInputUrls(" \n ").error, "请至少输入一个网址。");

  const elevenUrls = Array.from(
    { length: 11 },
    function (_, index) {
      return "https://example.com/" + index;
    }
  ).join("\n");
  const parsed = HttpCheck.parseInputUrls(elevenUrls);

  assert.deepEqual(parsed.urls, []);
  assert.equal(parsed.error, "一次最多检测 10 个网址。");
});

test("URL 展示隐藏查询参数和 fragment", function () {
  assert.equal(
    HttpCheck.toSafeUrl(
      "https://example.com/private-path?token=secret&email=a%40b.com#account"
    ),
    "https://example.com/private-path?[查询参数已隐藏]"
  );
  assert.equal(
    HttpCheck.toSafeUrl("https://example.com/path#secret"),
    "https://example.com/path"
  );
  assert.equal(HttpCheck.toSafeUrl("not a url"), "无效 URL");
  assert.equal(HttpCheck.toSafeUrl("ftp://example.com/file"), "不支持的 URL");
});

test("URL 校验只接受 HTTP 和 HTTPS", function () {
  assert.equal(HttpCheck.validateUrl("https://example.com").valid, true);
  assert.equal(HttpCheck.validateUrl("http://example.com").valid, true);

  for (const input of [
    "ftp://example.com/file",
    "file:///tmp/test",
    "data:text/plain,hello",
    "javascript:alert(1)",
    "/relative-path",
    "example.com",
    "",
  ]) {
    assert.equal(HttpCheck.validateUrl(input).valid, false, input);
  }
});

test("拒绝包含用户名或密码的 URL", function () {
  assert.equal(
    HttpCheck.validateUrl("https://user:pass@example.com/").valid,
    false
  );
  assert.equal(
    HttpCheck.validateUrl("https://user@example.com/").valid,
    false
  );
});

test("HEAD 200 被标记为可读取成功响应", async function () {
  const session = HttpCheck.createCheckSession({
    fetchImpl: async function () {
      return corsResponse({ status: 200 });
    },
  });
  const results = await session.checkUrls(["https://example.com"]);
  const result = results[0];

  assert.equal(result.requestMethod, "HEAD");
  assert.equal(result.fallbackUsed, false);
  assert.equal(result.fetchResolved, true);
  assert.equal(result.responseReadable, true);
  assert.equal(result.httpSuccess, true);
  assert.equal(result.httpStatus, 200);
  assert.equal(result.category, "success");
  assert.equal(result.bodyValidated, false);
  assert.equal(result.scope, "response-headers-only");
  assert.equal(result.timedOut, false);
});

test("HEAD 404 和 503 保留 HTTP 错误状态", async function () {
  for (const status of [404, 503]) {
    const session = HttpCheck.createCheckSession({
      fetchImpl: async function () {
        return corsResponse({ status });
      },
    });
    const results = await session.checkUrls(["https://example.com"]);

    assert.equal(results[0].category, "http-error");
    assert.equal(results[0].httpStatus, status);
    assert.equal(results[0].httpSuccess, false);
  }
});

test("HEAD 405 降级 GET 并取消正文", async function () {
  let getBodyCanceled = 0;
  const methods = [];
  const session = HttpCheck.createCheckSession({
    fetchImpl: async function (url, options) {
      methods.push(options.method);

      if (options.method === "HEAD") {
        return corsResponse({ status: 405 });
      }

      return corsResponse({
        status: 200,
        body: {
          cancel: async function () {
            getBodyCanceled += 1;
          },
        },
      });
    },
  });
  const results = await session.checkUrls(["https://example.com"]);

  assert.deepEqual(methods, ["HEAD", "GET"]);
  assert.equal(results[0].requestMethod, "GET");
  assert.equal(results[0].fallbackUsed, true);
  assert.equal(results[0].category, "success");
  assert.equal(getBodyCanceled, 1);
});

test("HEAD 501 降级 GET", async function () {
  const methods = [];
  const session = HttpCheck.createCheckSession({
    fetchImpl: async function (url, options) {
      methods.push(options.method);
      return corsResponse({ status: options.method === "HEAD" ? 501 : 204 });
    },
  });
  const results = await session.checkUrls(["https://example.com"]);

  assert.deepEqual(methods, ["HEAD", "GET"]);
  assert.equal(results[0].requestMethod, "GET");
  assert.equal(results[0].httpStatus, 204);
  assert.equal(results[0].category, "success");
});

test("HEAD 403 不降级 GET", async function () {
  const methods = [];
  const session = HttpCheck.createCheckSession({
    fetchImpl: async function (url, options) {
      methods.push(options.method);
      return corsResponse({ status: 403 });
    },
  });
  const results = await session.checkUrls(["https://example.com"]);

  assert.deepEqual(methods, ["HEAD"]);
  assert.equal(results[0].category, "http-error");
  assert.equal(results[0].httpStatus, 403);
});

test("HEAD 的 TypeError 不盲目重复 GET", async function () {
  let calls = 0;
  const session = HttpCheck.createCheckSession({
    fetchImpl: async function () {
      calls += 1;
      throw new TypeError("Failed to fetch");
    },
  });
  const results = await session.checkUrls(["https://example.com"]);

  assert.equal(calls, 1);
  assert.equal(results[0].category, "browser-network-error");
  assert.equal(results[0].fetchResolved, false);
  assert.equal(results[0].responseReadable, false);
  assert.equal(results[0].errorDetail.includes("CORS"), false);
  assert.equal(results[0].errorDetail.includes("TCP"), true);
  assert.equal(results[0].errorDetail.includes("无法进一步判断"), true);
});

test("请求配置不允许 no-cors", async function () {
  let requestOptions;
  const session = HttpCheck.createCheckSession({
    fetchImpl: async function (url, options) {
      requestOptions = options;
      return corsResponse();
    },
  });

  await session.checkUrls(["https://example.com"]);

  assert.equal(requestOptions.method, "HEAD");
  assert.equal(requestOptions.mode, "cors");
  assert.equal(requestOptions.redirect, "follow");
  assert.equal(requestOptions.credentials, "omit");
  assert.equal(requestOptions.cache, "no-store");
  assert.equal(requestOptions.referrerPolicy, "no-referrer");
  assert.equal(requestOptions.headers, undefined);
});

test("Fetch 调用保持正确的全局上下文", async function () {
  let receivedContext = null;
  const session = HttpCheck.createCheckSession({
    fetchImpl: function () {
      receivedContext = this;
      return Promise.resolve(corsResponse());
    },
  });

  await session.checkUrls(["https://example.com"]);

  assert.equal(receivedContext, globalThis);
});

test("应用 timedOut 标记产生超时结果", async function () {
  const session = HttpCheck.createCheckSession({
    timeoutMs: 10,
    fetchImpl: function (url, options) {
      return new Promise(function (resolve, reject) {
        options.signal.addEventListener("abort", function () {
          const error = new Error("Aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    },
  });
  const results = await session.checkUrls(["https://example.com"]);

  assert.equal(results[0].category, "timeout");
  assert.equal(results[0].timedOut, true);
  assert.equal(results[0].requestMethod, "HEAD");
});

test("HEAD 和 GET 使用同一 signal 和 12 秒总预算", async function () {
  const signals = [];
  const startedAt = Date.now();
  const session = HttpCheck.createCheckSession({
    timeoutMs: 30,
    fetchImpl: function (url, options) {
      signals.push(options.signal);

      if (options.method === "HEAD") {
        return Promise.resolve(corsResponse({ status: 405 }));
      }

      return new Promise(function (resolve, reject) {
        options.signal.addEventListener("abort", function () {
          const error = new Error("Aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    },
  });
  const results = await session.checkUrls(["https://example.com"]);

  assert.equal(signals.length, 2);
  assert.equal(signals[0], signals[1]);
  assert.equal(results[0].requestMethod, "GET");
  assert.equal(results[0].fallbackUsed, true);
  assert.equal(results[0].category, "timeout");
  assert.equal(results[0].timedOut, true);
  assert.equal(Date.now() - startedAt < 250, true);
});

test("HEAD 超时后不执行 GET", async function () {
  const methods = [];
  const session = HttpCheck.createCheckSession({
    timeoutMs: 10,
    fetchImpl: function (url, options) {
      methods.push(options.method);
      return new Promise(function (resolve, reject) {
        options.signal.addEventListener("abort", function () {
          const error = new Error("Aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    },
  });
  const results = await session.checkUrls(["https://example.com"]);

  assert.deepEqual(methods, ["HEAD"]);
  assert.equal(results[0].fallbackUsed, false);
  assert.equal(results[0].category, "timeout");
});

test("普通 AbortError 且未超时时不被误判为 timeout", async function () {
  const session = HttpCheck.createCheckSession({
    fetchImpl: async function () {
      const error = new Error("Aborted elsewhere");
      error.name = "AbortError";
      throw error;
    },
  });
  const results = await session.checkUrls(["https://example.com"]);

  assert.equal(results[0].category, "aborted");
  assert.equal(results[0].timedOut, false);
});

test("新一轮检测取消旧一轮并标记为 aborted", async function () {
  let notifyStarted;
  const requestStarted = new Promise(function (resolve) {
    notifyStarted = resolve;
  });
  const oldSession = HttpCheck.startCheckSession({
    timeoutMs: 1000,
    fetchImpl: function (url, options) {
      notifyStarted();
      return new Promise(function (resolve, reject) {
        options.signal.addEventListener("abort", function () {
          const error = new Error("Aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    },
  });
  const oldRun = oldSession.checkUrls(["https://example.com/old"]);

  await requestStarted;
  const newSession = HttpCheck.startCheckSession({
    fetchImpl: async function () {
      return corsResponse();
    },
  });
  const oldResults = await oldRun;

  assert.equal(oldResults[0].category, "aborted");
  assert.equal(oldResults[0].timedOut, false);
  newSession.cancel();
});

test("opaque 响应不能算成功", async function () {
  const session = HttpCheck.createCheckSession({
    fetchImpl: async function () {
      return corsResponse({
        type: "opaque",
        status: 0,
        url: "",
      });
    },
  });
  const results = await session.checkUrls(["https://example.com"]);
  const result = results[0];

  assert.equal(result.fetchResolved, true);
  assert.equal(result.responseReadable, false);
  assert.equal(result.httpStatus, null);
  assert.equal(result.category, "opaque-response");
  assert.equal(result.httpSuccess, false);
});

test("重定向结果保留最终 URL 和标志", async function () {
  const session = HttpCheck.createCheckSession({
    fetchImpl: async function () {
      return corsResponse({
        status: 200,
        redirected: true,
        url: "https://example.com/final?token=secret#fragment",
      });
    },
  });
  const results = await session.checkUrls(["https://example.com/start"]);

  assert.equal(results[0].redirected, true);
  assert.equal(
    results[0].finalUrl,
    "https://example.com/final?[查询参数已隐藏]"
  );
});

test("最终 URL 不可读取时使用 null", async function () {
  const session = HttpCheck.createCheckSession({
    fetchImpl: async function () {
      return corsResponse({ url: "" });
    },
  });
  const results = await session.checkUrls(["https://example.com"]);

  assert.equal(results[0].finalUrl, null);
});

test("无效 URL 保留原顺序并生成结果", async function () {
  let fetchCalls = 0;
  const session = HttpCheck.createCheckSession({
    fetchImpl: async function () {
      fetchCalls += 1;
      return corsResponse();
    },
  });
  const results = await session.checkUrls([
    "not-a-url",
    "https://example.com/valid",
    "ftp://example.com/file",
  ]);

  assert.equal(results.length, 3);
  assert.equal(results[0].category, "invalid-url");
  assert.equal(results[1].category, "success");
  assert.equal(results[2].category, "invalid-url");
  assert.equal(fetchCalls, 1);
});

test("并发数不超过 2 且结果保持输入顺序", async function () {
  let activeRequests = 0;
  let maxActiveRequests = 0;
  const session = HttpCheck.createCheckSession({
    timeoutMs: 500,
    concurrency: 2,
    fetchImpl: function (url) {
      activeRequests += 1;
      maxActiveRequests = Math.max(maxActiveRequests, activeRequests);
      const index = Number(new URL(url).pathname.slice(1));
      const delay = (4 - index) * 5;

      return new Promise(function (resolve) {
        setTimeout(function () {
          activeRequests -= 1;
          resolve(
            corsResponse({
              status: 200,
              url: url,
            })
          );
        }, delay);
      });
    },
  });
  const results = await session.checkUrls([
    "https://example.com/0",
    "https://example.com/1",
    "https://example.com/2",
    "https://example.com/3",
  ]);

  assert.equal(maxActiveRequests, 2);
  assert.deepEqual(
    results.map(function (result) {
      return result.safeUrl;
    }),
    [
      "https://example.com/0",
      "https://example.com/1",
      "https://example.com/2",
      "https://example.com/3",
    ]
  );
});

test("单个 URL 失败不会中断其他任务", async function () {
  const session = HttpCheck.createCheckSession({
    fetchImpl: async function (url) {
      if (url.includes("network-error")) {
        throw new TypeError("Failed to fetch");
      }

      if (url.includes("server-error")) {
        return corsResponse({ status: 503 });
      }

      return corsResponse({ status: 200 });
    },
  });
  const results = await session.checkUrls([
    "https://example.com/network-error",
    "https://example.com/server-error",
    "https://example.com/ok",
  ]);

  assert.deepEqual(
    results.map(function (result) {
      return result.category;
    }),
    ["browser-network-error", "http-error", "success"]
  );
});

test("URL 隐私信息不进入 LocalStorage、Console、错误或报告", async function () {
  const storageCalls = [];
  const consoleCalls = [];
  const originalLocalStorage = Object.getOwnPropertyDescriptor(
    globalThis,
    "localStorage"
  );
  const originalConsole = {
    log: console.log,
    warn: console.warn,
    error: console.error,
  };

  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      setItem: function () {
        storageCalls.push("setItem");
      },
    },
  });
  console.log = function () {
    consoleCalls.push("log");
  };
  console.warn = function () {
    consoleCalls.push("warn");
  };
  console.error = function () {
    consoleCalls.push("error");
  };

  try {
    const session = HttpCheck.createCheckSession({
      fetchImpl: async function () {
        throw new TypeError("Failed to fetch");
      },
    });
    const results = await session.checkUrls([
      "https://example.com/private-path?token=secret&email=user%40example.com#account",
    ]);
    const report = HttpCheck.buildHttpCheckCopyText(results);

    assert.equal(storageCalls.length, 0);
    assert.equal(consoleCalls.length, 0);
    assert.equal(JSON.stringify(results).includes("secret"), false);
    assert.equal(JSON.stringify(results).includes("user%40example.com"), false);
    assert.equal(report.includes("secret"), false);
    assert.equal(report.includes("user%40example.com"), false);
    assert.equal(
      results[0].safeUrl,
      "https://example.com/private-path?[查询参数已隐藏]"
    );
  } finally {
    console.log = originalConsole.log;
    console.warn = originalConsole.warn;
    console.error = originalConsole.error;

    if (originalLocalStorage) {
      Object.defineProperty(globalThis, "localStorage", originalLocalStorage);
    } else {
      delete globalThis.localStorage;
    }
  }
});

test("复制报告包含 HEAD 限制、方法、状态和脱敏 URL", async function () {
  const session = HttpCheck.createCheckSession({
    fetchImpl: async function () {
      return corsResponse({
        status: 200,
        redirected: true,
        url: "https://example.com/final?token=secret",
      });
    },
  });
  const results = await session.checkUrls([
    "https://example.com/start?token=secret",
  ]);
  const text = HttpCheck.buildHttpCheckCopyText(results);

  assert.equal(text.includes("HEAD 成功只表示获得 HTTP 响应头"), true);
  assert.equal(text.includes("查询参数和 fragment 已隐藏"), true);
  assert.equal(text.includes("请求方法：HEAD"), true);
  assert.equal(text.includes("HTTP 状态：200"), true);
  assert.equal(text.includes("发生重定向：是"), true);
  assert.equal(text.includes("secret"), false);
  assert.equal(text.includes("?[查询参数已隐藏]"), true);
});

test("诊断标签覆盖全部结果类别", function () {
  for (const category of Object.keys(HttpCheck.CATEGORY_LABELS)) {
    assert.equal(HttpCheck.getResultLabel(category).length > 0, true);
  }
});
