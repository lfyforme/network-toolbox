const test = require("node:test");
const assert = require("node:assert/strict");

const {
  DIAGNOSTIC_DOMAIN,
  DIAGNOSTIC_RECORD_TYPE,
  runDnsDiagnostics,
  mapOutcomeToDiagnostic,
  classifyDiagnostic,
  getDiagnosticLabel,
  buildDiagnosticsCopyText,
} = require("../docs/dns-diagnostics.js");

function jsonResponse(data, status) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async function () {
      return data;
    },
  };
}

function concatBytes(parts) {
  const length = parts.reduce(function (total, part) {
    return total + part.length;
  }, 0);
  const result = new Uint8Array(length);
  let offset = 0;

  parts.forEach(function (part) {
    result.set(part, offset);
    offset += part.length;
  });

  return result;
}

function uint16(value) {
  return new Uint8Array([(value >> 8) & 0xff, value & 0xff]);
}

function uint32(value) {
  return new Uint8Array([
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ]);
}

function createAWireResponse(options) {
  const settings = options || {};
  const rcode = settings.rcode === undefined ? 0 : settings.rcode;
  const header = new Uint8Array(12);
  const view = new DataView(header.buffer);
  view.setUint16(0, 0);
  view.setUint16(
    2,
    0x8180 | rcode | (settings.truncated ? 0x0200 : 0)
  );
  view.setUint16(4, 1);
  view.setUint16(6, settings.truncated ? 0 : 1);

  const question = concatBytes([
    new Uint8Array([
      7, 101, 120, 97, 109, 112, 108, 101,
      3, 99, 111, 109, 0,
    ]),
    uint16(1),
    uint16(1),
  ]);
  const answer = concatBytes([
    new Uint8Array([0xc0, 0x0c]),
    uint16(1),
    uint16(1),
    uint32(60),
    uint16(4),
    new Uint8Array([203, 0, 113, 10]),
  ]);

  return concatBytes([header, question, answer]);
}

function wireResponse(bytes, status) {
  return {
    ok: status >= 200 && status < 300,
    status,
    arrayBuffer: async function () {
      return bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength
      );
    },
  };
}

function successfulJsonResponse(dnsStatus) {
  return jsonResponse(
    {
      Status: dnsStatus,
      Answer:
        dnsStatus === 0
          ? [
              {
                name: "example.com.",
                type: 1,
                TTL: 60,
                data: "203.0.113.10",
              },
            ]
          : undefined,
    },
    200
  );
}

function createSuccessfulFetch(requests) {
  return async function (url) {
    if (requests) {
      requests.push(url);
    }

    if (url.startsWith("https://dns.quad9.net/dns-query")) {
      return wireResponse(createAWireResponse(), 200);
    }

    return successfulJsonResponse(0);
  };
}

test("三家服务全部诊断成功，并保留 HTTP 状态和时间", async function () {
  const requests = [];
  const results = await runDnsDiagnostics({
    fetchImpl: createSuccessfulFetch(requests),
  });

  assert.equal(results.length, 3);
  assert.equal(
    results.every(function (result) {
      return (
        result.category === "success" &&
        result.requestSuccessful === true &&
        result.requestStatus === "success" &&
        result.httpStatus === 200 &&
        result.dnsStatus === 0 &&
        result.dnsStatusName === "NOERROR" &&
        result.durationMs >= 0 &&
        Number.isNaN(new Date(result.testedAt).getTime()) === false
      );
    }),
    true
  );

  assert.equal(
    requests.every(function (url) {
      return (
        url.includes(DIAGNOSTIC_DOMAIN) ||
        url.startsWith("https://dns.quad9.net/dns-query")
      );
    }),
    true
  );
  assert.equal(DIAGNOSTIC_RECORD_TYPE, "A");
});

test("单家服务超时不影响另外两家", async function () {
  const results = await runDnsDiagnostics({
    timeoutMs: 10,
    fetchImpl: function (url, options) {
      if (url.startsWith("https://dns.google/resolve")) {
        return new Promise(function (resolve, reject) {
          options.signal.addEventListener("abort", function () {
            const error = new Error("Aborted");
            error.name = "AbortError";
            reject(error);
          });
        });
      }

      return createSuccessfulFetch()(url, options);
    },
  });

  assert.equal(results[0].category, "success");
  assert.equal(results[1].category, "timeout");
  assert.equal(results[1].requestSuccessful, false);
  assert.equal(results[1].httpStatus, null);
  assert.equal(results[1].errorDetail.includes("完整 HTTP 响应"), true);
  assert.equal(results[1].errorDetail.includes("TCP"), false);
  assert.equal(results[2].category, "success");
});

test("TypeError 被标记为浏览器网络错误且不声称是 CORS", async function () {
  const results = await runDnsDiagnostics({
    fetchImpl: function (url, options) {
      if (url.startsWith("https://dns.google/resolve")) {
        throw new TypeError("Failed to fetch");
      }

      return createSuccessfulFetch()(url, options);
    },
  });

  assert.equal(results[1].category, "browser-network-error");
  assert.equal(results[1].requestSuccessful, false);
  assert.equal(results[1].httpStatus, null);
  assert.equal(results[1].errorDetail.includes("CORS"), false);
  assert.equal(results[1].errorDetail.includes("TCP"), false);
  assert.equal(results[1].errorDetail.includes("无法进一步判断"), true);
});

test("HTTP 503 被保留为 HTTP 错误", async function () {
  const results = await runDnsDiagnostics({
    fetchImpl: function (url, options) {
      if (url.startsWith("https://dns.google/resolve")) {
        return jsonResponse({}, 503);
      }

      return createSuccessfulFetch()(url, options);
    },
  });

  assert.equal(results[1].category, "http-error");
  assert.equal(results[1].requestSuccessful, false);
  assert.equal(results[1].httpStatus, 503);
  assert.equal(results[1].dnsStatus, null);
});

test("HTTP 200 + SERVFAIL 保留 HTTP 成功并标记 DNS 错误", async function () {
  const results = await runDnsDiagnostics({
    fetchImpl: async function (url) {
      if (url.startsWith("https://dns.quad9.net/dns-query")) {
        return wireResponse(createAWireResponse({ rcode: 2 }), 200);
      }

      return successfulJsonResponse(2);
    },
  });

  assert.equal(
    results.every(function (result) {
      return (
        result.category === "dns-error" &&
        result.requestSuccessful === true &&
        result.httpStatus === 200 &&
        result.dnsStatus === 2 &&
        result.dnsStatusName === "SERVFAIL"
      );
    }),
    true
  );
});

test("HTTP 200 + NOERROR 被标记为成功", async function () {
  const results = await runDnsDiagnostics({
    fetchImpl: createSuccessfulFetch(),
  });

  assert.equal(results.every((result) => result.category === "success"), true);
  assert.equal(results.every((result) => result.dnsStatus === 0), true);
});

test("HTTP 200 + NXDOMAIN 保留服务已响应事实", async function () {
  const results = await runDnsDiagnostics({
    fetchImpl: async function (url) {
      if (url.startsWith("https://dns.quad9.net/dns-query")) {
        return wireResponse(createAWireResponse({ rcode: 3 }), 200);
      }

      return successfulJsonResponse(3);
    },
  });

  assert.equal(
    results.every(function (result) {
      return (
        result.category === "dns-error" &&
        result.requestSuccessful === true &&
        result.httpStatus === 200 &&
        result.dnsStatus === 3 &&
        result.dnsStatusName === "NXDOMAIN"
      );
    }),
    true
  );
});

test("HTTP 200 + 无效 JSON 被标记为解析错误", async function () {
  const results = await runDnsDiagnostics({
    fetchImpl: function (url, options) {
      if (url.startsWith("https://cloudflare-dns.com/dns-query")) {
        return {
          ok: true,
          status: 200,
          json: async function () {
            throw new SyntaxError("Unexpected token");
          },
        };
      }

      return createSuccessfulFetch()(url, options);
    },
  });

  assert.equal(results[0].category, "parse-error");
  assert.equal(results[0].requestSuccessful, true);
  assert.equal(results[0].httpStatus, 200);
  assert.equal(results[0].dnsStatus, null);
});

test("HTTP 200 + 无效 Wire Format 被标记为解析错误", async function () {
  const results = await runDnsDiagnostics({
    fetchImpl: function (url, options) {
      if (url.startsWith("https://dns.quad9.net/dns-query")) {
        return wireResponse(new Uint8Array([0, 0, 1]), 200);
      }

      return createSuccessfulFetch()(url, options);
    },
  });

  assert.equal(results[2].category, "parse-error");
  assert.equal(results[2].requestSuccessful, true);
  assert.equal(results[2].httpStatus, 200);
  assert.equal(results[2].dnsStatus, null);
});

test("TC=1 被标记为 DNS 截断而不是网络错误", async function () {
  const results = await runDnsDiagnostics({
    fetchImpl: function (url, options) {
      if (url.startsWith("https://dns.quad9.net/dns-query")) {
        return wireResponse(
          createAWireResponse({ truncated: true, rcode: 2 }),
          200
        );
      }

      return jsonResponse(
        {
          Status: 2,
          TC: true,
        },
        200
      );
    },
  });

  assert.equal(
    results.every(function (result) {
      return (
        result.category === "dns-truncated" &&
        result.requestSuccessful === true &&
        result.httpStatus === 200 &&
        result.dnsStatus === 2
      );
    }),
    true
  );
});

test("三家服务分别超时、网络错误和 HTTP 错误时仍全部返回", async function () {
  const results = await runDnsDiagnostics({
    timeoutMs: 10,
    fetchImpl: function (url, options) {
      if (url.startsWith("https://cloudflare-dns.com/dns-query")) {
        return new Promise(function (resolve, reject) {
          options.signal.addEventListener("abort", function () {
            const error = new Error("Aborted");
            error.name = "AbortError";
            reject(error);
          });
        });
      }

      if (url.startsWith("https://dns.google/resolve")) {
        throw new TypeError("Failed to fetch");
      }

      return jsonResponse({}, 503);
    },
  });

  assert.deepEqual(
    results.map((result) => result.category),
    ["timeout", "browser-network-error", "http-error"]
  );
});

test("诊断分类和中文标签覆盖全部规定状态", function () {
  const cases = {
    success: "success",
    timeout: "timeout",
    "browser-network-error": "browser-network-error",
    "http-error": "http-error",
    "dns-error": "dns-error",
    "dns-truncated": "dns-truncated",
    "parse-error": "parse-error",
  };

  Object.keys(cases).forEach(function (category) {
    assert.equal(getDiagnosticLabel(category).length > 0, true);
  });

  assert.equal(
    classifyDiagnostic({
      kind: "failed",
      dnsStatus: 3,
      error: { type: "dns-status" },
    }),
    "dns-error"
  );
  assert.equal(
    classifyDiagnostic({
      kind: "failed",
      dnsStatus: null,
      error: { type: "timeout" },
    }),
    "timeout"
  );
});

test("连接诊断可复用指定域名和记录类型", async function () {
  const requests = [];
  const results = await runDnsDiagnostics({
    domain: "target.example",
    recordType: "AAAA",
    fetchImpl: async function (url, options) {
      requests.push({ url, options });

      if (url.startsWith("https://dns.quad9.net/dns-query")) {
        return wireResponse(createAWireResponse(), 200);
      }

      return successfulJsonResponse(0);
    },
  });

  assert.equal(results.length, 3);
  assert.equal(
    requests
      .filter(function (request) {
        return request.url.startsWith("https://cloudflare-dns.com");
      })
      .every(function (request) {
        const url = new URL(request.url);
        return url.searchParams.get("name") === "target.example" &&
          url.searchParams.get("type") === "AAAA";
      }),
    true
  );
});

test("查询结果可以映射为完整诊断数据", function () {
  const result = mapOutcomeToDiagnostic({
    provider: "Cloudflare",
    providerId: "cloudflare",
    kind: "failed",
    durationMs: 12.7,
    httpStatus: 200,
    dnsStatus: 2,
    testedAt: "2026-11-30T00:00:00.000Z",
    error: { type: "dns-status", message: "SERVFAIL" },
  });

  assert.deepEqual(result, {
    provider: "Cloudflare",
    providerId: "cloudflare",
    requestSuccessful: true,
    requestStatus: "success",
    durationMs: 13,
    httpStatus: 200,
    dnsStatus: 2,
    dnsStatusName: "SERVFAIL",
    category: "dns-error",
    errorDetail: "SERVFAIL",
    testedAt: "2026-11-30T00:00:00.000Z",
  });
});

test("复制报告包含测试条件、三家服务和分层状态", async function () {
  const results = await runDnsDiagnostics({
    fetchImpl: function (url, options) {
      if (url.startsWith("https://dns.google/resolve")) {
        throw new TypeError("Failed to fetch");
      }

      return createSuccessfulFetch()(url, options);
    },
  });
  const text = buildDiagnosticsCopyText(results);

  assert.equal(text.includes("DNS 服务连接诊断"), true);
  assert.equal(text.includes("example.com · A"), true);
  assert.equal(text.includes("Cloudflare"), true);
  assert.equal(text.includes("Google"), true);
  assert.equal(text.includes("Quad9"), true);
  assert.equal(text.includes("HTTP 请求成功：是"), true);
  assert.equal(text.includes("DNS RCODE：0 (NOERROR)"), true);
  assert.equal(text.includes("浏览器网络错误"), true);
  assert.equal(text.includes("测试时间："), true);
});
