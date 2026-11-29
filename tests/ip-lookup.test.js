const test = require("node:test");
const assert = require("node:assert/strict");

const {
  isValidPublicIp,
  lookupPublicIp,
} = require("../docs/ip-lookup.js");

const endpoints = [
  {
    id: "first",
    name: "第一接口",
    url: "https://example.test/first",
    format: "json",
  },
  {
    id: "second",
    name: "第二接口",
    url: "https://example.test/second",
    format: "text",
  },
  {
    id: "third",
    name: "第三接口",
    url: "https://example.test/third",
    format: "json",
  },
];

function jsonResponse(data, status) {
  return {
    ok: status >= 200 && status < 300,
    status: status,
    json: async function () {
      return data;
    },
  };
}

function textResponse(data, status) {
  return {
    ok: status >= 200 && status < 300,
    status: status,
    text: async function () {
      return data;
    },
  };
}

test("公网 IP 格式验证支持 IPv4 和 IPv6", function () {
  assert.equal(isValidPublicIp("203.0.113.9"), true);
  assert.equal(isValidPublicIp("2001:db8::1"), true);
  assert.equal(isValidPublicIp("256.1.1.1"), false);
  assert.equal(isValidPublicIp("not-an-ip"), false);
  assert.equal(isValidPublicIp(""), false);
});

test("第一个接口成功时立即结束查询", async function () {
  const calls = [];
  const result = await lookupPublicIp({
    endpoints: endpoints,
    fetchImpl: async function (url) {
      calls.push(url);
      return jsonResponse({ ip: "203.0.113.9" }, 200);
    },
  });

  assert.equal(result.publicIp, "203.0.113.9");
  assert.equal(calls.length, 1);
  assert.equal(result.diagnostics[0].success, true);
  assert.equal(result.diagnostics[0].httpStatus, 200);
  assert.equal(Number.isFinite(result.diagnostics[0].durationMs), true);
  assert.equal(Number.isNaN(Date.parse(result.diagnostics[0].startedAt)), false);
  assert.equal(JSON.stringify(result.diagnostics).includes(result.publicIp), false);
});

test("第一接口失败后第二接口成功", async function () {
  const result = await lookupPublicIp({
    endpoints: endpoints,
    fetchImpl: async function (url) {
      if (url.includes("first")) {
        throw new TypeError("Failed to fetch");
      }

      return textResponse("203.0.113.10\n", 200);
    },
  });

  assert.equal(result.publicIp, "203.0.113.10");
  assert.equal(result.diagnostics.length, 2);
  assert.equal(result.diagnostics[0].errorType, "network");
  assert.equal(result.diagnostics[1].success, true);
});

test("前两个接口失败后第三接口成功", async function () {
  const result = await lookupPublicIp({
    endpoints: endpoints,
    fetchImpl: async function (url) {
      if (url.includes("first")) {
        return jsonResponse({}, 503);
      }

      if (url.includes("second")) {
        return textResponse("", 403);
      }

      return jsonResponse({ ip: "2001:db8::10" }, 200);
    },
  });

  assert.equal(result.publicIp, "2001:db8::10");
  assert.equal(result.diagnostics.length, 3);
  assert.equal(result.diagnostics[0].errorType, "http");
  assert.equal(result.diagnostics[0].httpStatus, 503);
  assert.equal(result.diagnostics[1].httpStatus, 403);
  assert.equal(result.diagnostics[2].success, true);
});

test("三个接口全部失败时保留逐接口诊断", async function () {
  const result = await lookupPublicIp({
    endpoints: endpoints,
    fetchImpl: async function (url) {
      if (url.includes("first")) {
        throw new TypeError("Failed to fetch");
      }

      if (url.includes("second")) {
        return textResponse("", 403);
      }

      const response = jsonResponse(null, 200);
      response.json = async function () {
        throw new SyntaxError("Unexpected token");
      };
      return response;
    },
  });

  assert.equal(result.publicIp, "");
  assert.equal(result.diagnostics.length, 3);
  assert.deepEqual(
    result.diagnostics.map(function (item) {
      return item.errorType;
    }),
    ["network", "http", "json"]
  );
});

test("一个接口超时后会继续尝试下一个接口", async function () {
  const result = await lookupPublicIp({
    endpoints: endpoints,
    timeoutMs: 10,
    fetchImpl: function (url, options) {
      if (url.includes("first")) {
        return new Promise(function (resolve, reject) {
          options.signal.addEventListener("abort", function () {
            const error = new Error("Aborted");
            error.name = "AbortError";
            reject(error);
          });
        });
      }

      return Promise.resolve(textResponse("198.51.100.20", 200));
    },
  });

  assert.equal(result.publicIp, "198.51.100.20");
  assert.equal(result.diagnostics[0].errorType, "timeout");
  assert.equal(result.diagnostics[1].success, true);
});

test("空 IP 和无效 IP 会被拒绝并继续尝试", async function () {
  const result = await lookupPublicIp({
    endpoints: endpoints,
    fetchImpl: async function (url) {
      if (url.includes("first")) {
        return jsonResponse({ ip: " " }, 200);
      }

      if (url.includes("second")) {
        return textResponse("999.1.1.1", 200);
      }

      return jsonResponse({ ip: "203.0.113.30" }, 200);
    },
  });

  assert.equal(result.publicIp, "203.0.113.30");
  assert.equal(result.diagnostics[0].errorType, "invalid-ip");
  assert.equal(result.diagnostics[1].errorType, "invalid-ip");
  assert.equal(JSON.stringify(result.diagnostics).includes("999.1.1.1"), false);
});

test("公网 IP 查询成功不依赖地理信息接口", async function () {
  let geoRequestCalled = false;
  const result = await lookupPublicIp({
    endpoints: endpoints,
    fetchImpl: async function (url) {
      if (url.includes("/json/")) {
        geoRequestCalled = true;
        throw new TypeError("地理信息接口失败");
      }

      return jsonResponse({ ip: "203.0.113.40" }, 200);
    },
  });

  assert.equal(result.publicIp, "203.0.113.40");
  assert.equal(geoRequestCalled, false);
});
