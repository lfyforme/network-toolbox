const test = require("node:test");
const assert = require("node:assert/strict");

const {
  DNS_PROVIDERS,
  normalizeAnswer,
  summarizeConsistency,
  queryAllProviders,
  buildComparisonCopyText,
} = require("../docs/dns-compare.js");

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

function createWireResponse(options) {
  const settings = options || {};
  const rcode = settings.rcode === undefined ? 0 : settings.rcode;
  const answers = settings.answers || [];
  const header = new Uint8Array(12);
  const view = new DataView(header.buffer);
  view.setUint16(0, 0);
  view.setUint16(
    2,
    0x8180 | rcode | (settings.truncated ? 0x0200 : 0)
  );
  view.setUint16(4, 1);
  view.setUint16(6, answers.length);

  const question = concatBytes([
    new Uint8Array([
      7, 101, 120, 97, 109, 112, 108, 101,
      3, 99, 111, 109, 0,
    ]),
    uint16(settings.queryType || 1),
    uint16(1),
  ]);
  const answerParts = answers.map(function (answer) {
    const rdata = answer.rdata || new Uint8Array();

    return concatBytes([
      new Uint8Array([0xc0, 0x0c]),
      uint16(answer.typeCode || 1),
      uint16(1),
      uint32(300),
      uint16(rdata.length),
      rdata,
    ]);
  });

  return concatBytes([header, question, ...answerParts]);
}

function createAaaaWireResponse(ipBytes) {
  return createWireResponse({
    queryType: 28,
    answers: [
      {
        typeCode: 28,
        rdata: ipBytes,
      },
    ],
  });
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

function jsonAOutcome(data) {
  return jsonResponse({ Status: 0, Answer: data }, 200);
}

test("三个服务使用正确请求格式并转换为统一结构", async function () {
  const requests = [];
  const outcome = await queryAllProviders({
    domain: "example.com",
    recordType: "AAAA",
    fetchImpl: async function (url, options) {
      requests.push({ url, options });

      if (url.startsWith("https://dns.quad9.net/dns-query")) {
        return wireResponse(
          createAaaaWireResponse(
            new Uint8Array([
              0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 0,
              0, 0, 0, 0, 0, 0, 0, 1,
            ])
          ),
          200
        );
      }

      return jsonAOutcome([
        {
          name: "example.com.",
          type: 28,
          TTL: 300,
          data: "2001:db8::1",
        },
      ]);
    },
  });

  assert.equal(outcome.length, 3);
  assert.deepEqual(
    outcome.map(function (item) {
      return item.providerId;
    }),
    ["cloudflare", "google", "quad9"]
  );
  assert.equal(outcome.every((item) => item.kind === "success"), true);
  assert.equal(
    outcome.every(function (item) {
      return (
        item.durationMs >= 0 &&
        item.httpStatus === 200 &&
        item.dnsStatus === 0 &&
        item.answers.length === 1 &&
        Number.isNaN(new Date(item.testedAt).getTime()) === false &&
        item.error === null
      );
    }),
    true
  );

  const quad9Request = requests.find(function (request) {
    return request.url.startsWith("https://dns.quad9.net/dns-query");
  });
  assert.equal(quad9Request.options.method, "GET");
  assert.equal(quad9Request.options.headers.Accept, "application/dns-message");

  const dnsParameter = new URL(quad9Request.url).searchParams.get("dns");
  const queryBytes = Buffer.from(dnsParameter, "base64url");
  assert.equal(queryBytes.readUInt16BE(0), 0);
  assert.equal(queryBytes.readUInt16BE(queryBytes.length - 4), 28);
});

test("单家失败不影响其他服务", async function () {
  const outcomes = await queryAllProviders({
    domain: "example.com",
    recordType: "A",
    fetchImpl: async function (url) {
      if (url.startsWith("https://dns.google/resolve")) {
        return jsonResponse({}, 503);
      }

      if (url.startsWith("https://dns.quad9.net/dns-query")) {
        throw new TypeError("Failed to fetch");
      }

      return jsonAOutcome([
        {
          name: "example.com.",
          type: 1,
          TTL: 60,
          data: "203.0.113.10",
        },
      ]);
    },
  });

  assert.equal(outcomes[0].kind, "success");
  assert.equal(outcomes[1].kind, "failed");
  assert.equal(outcomes[1].error.type, "http");
  assert.equal(outcomes[1].httpStatus, 503);
  assert.equal(outcomes[2].kind, "failed");
  assert.equal(outcomes[2].error.type, "browser-network-error");
  assert.equal(outcomes[2].httpStatus, null);
  assert.equal(outcomes[2].error.message.includes("CORS"), false);
});

test("Quad9 超时不会阻止其他服务完成", async function () {
  const outcomes = await queryAllProviders({
    domain: "example.com",
    recordType: "A",
    timeoutMs: 10,
    fetchImpl: function (url, options) {
      if (url.startsWith("https://dns.quad9.net/dns-query")) {
        return new Promise(function (resolve, reject) {
          options.signal.addEventListener("abort", function () {
            const error = new Error("Aborted");
            error.name = "AbortError";
            reject(error);
          });
        });
      }

      return Promise.resolve(
        jsonAOutcome([
          {
            name: "example.com.",
            type: 1,
            TTL: 60,
            data: "203.0.113.10",
          },
        ])
      );
    },
  });

  assert.equal(outcomes[0].kind, "success");
  assert.equal(outcomes[1].kind, "success");
  assert.equal(outcomes[2].kind, "failed");
  assert.equal(outcomes[2].error.type, "timeout");
  assert.equal(outcomes[2].httpStatus, null);
});

test("多家失败时仍保留每个服务的结果", async function () {
  const outcomes = await queryAllProviders({
    domain: "example.com",
    recordType: "A",
    fetchImpl: async function (url) {
      if (url.startsWith("https://dns.google/resolve")) {
        return jsonResponse({}, 500);
      }

      throw new TypeError("Failed to fetch");
    },
  });

  assert.equal(outcomes.filter((item) => item.kind === "failed").length, 3);
  assert.equal(summarizeConsistency(outcomes, "A").status, "incomplete");
});

test("JSON 格式错误和 Quad9 二进制错误分别归类", async function () {
  const outcomes = await queryAllProviders({
    domain: "example.com",
    recordType: "A",
    fetchImpl: async function (url) {
      if (url.startsWith("https://cloudflare-dns.com/dns-query")) {
        return {
          ok: true,
          status: 200,
          json: async function () {
            throw new SyntaxError("Unexpected token");
          },
        };
      }

      if (url.startsWith("https://dns.google/resolve")) {
        return jsonAOutcome([
          {
            name: "example.com.",
            type: 1,
            TTL: 60,
            data: "203.0.113.10",
          },
        ]);
      }

      return wireResponse(new Uint8Array([0, 0, 1]), 200);
    },
  });

  assert.equal(outcomes[0].kind, "failed");
  assert.equal(outcomes[0].error.type, "json");
  assert.equal(outcomes[0].httpStatus, 200);
  assert.equal(outcomes[1].kind, "success");
  assert.equal(outcomes[2].kind, "failed");
  assert.equal(outcomes[2].error.type, "binary");
  assert.equal(outcomes[2].httpStatus, 200);
});

test("无记录、不同结果和 TTL 忽略规则正确", function () {
  const emptyOutcome = {
    provider: "Cloudflare",
    kind: "empty",
    durationMs: 10,
    dnsStatus: 0,
    answers: [],
    error: null,
  };
  const secondEmptyOutcome = {
    ...emptyOutcome,
    provider: "Google",
  };
  const thirdEmptyOutcome = {
    ...emptyOutcome,
    provider: "Quad9",
  };
  assert.equal(
    summarizeConsistency(
      [emptyOutcome, secondEmptyOutcome, thirdEmptyOutcome],
      "AAAA"
    ).status,
    "empty"
  );

  const first = {
    provider: "Cloudflare",
    kind: "success",
    durationMs: 10,
    dnsStatus: 0,
    answers: [{ name: "Example.COM.", type: "MX", ttl: 60, data: "10 Mail.Example.COM." }],
    error: null,
  };
  const second = {
    ...first,
    provider: "Google",
    answers: [{ name: "example.com", type: "MX", ttl: 300, data: "10 mail.example.com" }],
  };
  const third = {
    ...first,
    provider: "Quad9",
    answers: [{ name: "example.com", type: "MX", ttl: 30, data: "10 mail.example.com" }],
  };
  assert.equal(summarizeConsistency([first, second, third], "MX").status, "consistent");

  third.answers[0].data = "20 mail.example.com";
  assert.equal(summarizeConsistency([first, second, third], "MX").status, "different");
});

test("IPv4、IPv6、域名末尾点和 TXT 内容规范化正确", function () {
  assert.deepEqual(
    normalizeAnswer(
      { name: "Example.COM.", type: 1, data: "203.0.113.010" },
      "A"
    ),
    { type: "A", name: "example.com", data: "203.0.113.010" }
  );
  assert.deepEqual(
    normalizeAnswer(
      { name: "example.com", type: 28, data: "2001:0DB8:0:0::1" },
      "AAAA"
    ),
    { type: "AAAA", name: "example.com", data: "2001:db8::1" }
  );
  assert.deepEqual(
    normalizeAnswer(
      { name: "example.com.", type: 5, data: "Edge.Example.COM." },
      "CNAME"
    ),
    { type: "CNAME", name: "example.com", data: "edge.example.com" }
  );
  assert.equal(
    normalizeAnswer(
      { name: "example.com.", type: 16, data: '"AbC" "Def"' },
      "TXT"
    ).data,
    "AbCDef"
  );
  assert.equal(
    normalizeAnswer(
      { name: "example.com.", type: 15, data: "0 ." },
      "MX"
    ).data,
    "0 ."
  );
});

test("IPv6 等价写法归一化，非法输入不会误判为合法地址", function () {
  const canonical = normalizeAnswer(
    { name: "example.com", type: 28, data: "2001:db8::1" },
    "AAAA"
  ).data;

  for (const address of [
    "2001:0DB8:0:0::1",
    "2001:0db8:0000:0000:0000:0000:0000:0001",
  ]) {
    assert.equal(
      normalizeAnswer(
        { name: "example.com", type: 28, data: address },
        "AAAA"
      ).data,
      canonical
    );
  }

  assert.equal(
    normalizeAnswer(
      { name: "example.com", type: 28, data: "::ffff:192.0.2.128" },
      "AAAA"
    ).data,
    normalizeAnswer(
      { name: "example.com", type: 28, data: "::ffff:c000:0280" },
      "AAAA"
    ).data
  );

  assert.notEqual(
    normalizeAnswer(
      { name: "example.com", type: 28, data: "2001:db8::1::" },
      "AAAA"
    ).data,
    canonical
  );
});

test("TC=1 的 JSON 和 Wire 响应都标记为截断", async function () {
  const outcomes = await queryAllProviders({
    domain: "example.com",
    recordType: "A",
    fetchImpl: async function (url) {
      if (url.startsWith("https://dns.quad9.net/dns-query")) {
        return wireResponse(
          createWireResponse({
            rcode: 3,
            truncated: true,
            answers: [
              {
                typeCode: 1,
                rdata: new Uint8Array([203, 0, 113, 10]),
              },
            ],
          }),
          200
        );
      }

      return jsonResponse(
        {
          Status: 2,
          TC: true,
          Answer: [
            {
              name: "example.com.",
              type: 1,
              TTL: 60,
              data: "203.0.113.10",
            },
          ],
        },
        200
      );
    },
  });

  assert.equal(outcomes.every((item) => item.kind === "truncated"), true);
  assert.equal(outcomes.every((item) => item.truncated === true), true);
  assert.equal(outcomes.every((item) => item.answers.length === 0), true);
  assert.deepEqual(
    outcomes.map((item) => item.dnsStatus),
    [2, 2, 3]
  );
  assert.equal(
    outcomes.every(function (item) {
      return item.error.type === "truncated";
    }),
    true
  );
  assert.equal(summarizeConsistency(outcomes, "A").status, "incomplete");
});

test("DNS RCODE 与 HTTP 状态分离，失败答案不会被当成空记录", async function () {
  const statusMessages = {
    0: "DNS 查询成功（NOERROR）",
    1: "DNS 请求格式错误（FORMERR）",
    2: "DNS 服务处理失败（SERVFAIL）",
    3: "域名不存在（NXDOMAIN）",
    4: "DNS 服务不支持该查询（NOTIMP）",
    5: "DNS 服务拒绝查询（REFUSED）",
  };

  for (const dnsStatus of Object.keys(statusMessages).map(Number)) {
    const outcomes = await queryAllProviders({
      domain: "example.com",
      recordType: "A",
      fetchImpl: async function (url) {
        const answer = {
          name: "example.com.",
          type: 1,
          TTL: 60,
          data: "203.0.113.10",
        };

        if (url.startsWith("https://dns.quad9.net/dns-query")) {
          return wireResponse(
            createWireResponse({
              rcode: dnsStatus,
              answers: [
                {
                  typeCode: 1,
                  rdata: new Uint8Array([203, 0, 113, 10]),
                },
              ],
            }),
            200
          );
        }

        return jsonResponse(
          {
            Status: dnsStatus,
            Answer: [answer],
          },
          200
        );
      },
    });

    assert.equal(
      outcomes.every(function (item) {
        return item.dnsStatus === dnsStatus;
      }),
      true
    );

    if (dnsStatus === 0) {
      assert.equal(outcomes.every((item) => item.kind === "success"), true);
      continue;
    }

    if (dnsStatus === 3) {
      assert.equal(outcomes.every((item) => item.kind === "empty"), true);
      assert.equal(outcomes.every((item) => item.answers.length === 0), true);
      continue;
    }

    assert.equal(outcomes.every((item) => item.kind === "failed"), true);
    assert.equal(outcomes.every((item) => item.answers.length === 0), true);
    assert.equal(summarizeConsistency(outcomes, "A").status, "incomplete");
    assert.equal(
      outcomes.every(function (item) {
        return (
          item.error.type === "dns-status" &&
          item.error.message.includes(statusMessages[dnsStatus]) &&
          !item.error.message.includes("网络连接失败")
        );
      }),
      true
    );
  }
});

test("复制文本包含三个服务、记录和一致性结论", function () {
  const outcomes = [
    {
      provider: "Cloudflare",
      providerId: "cloudflare",
      kind: "success",
      durationMs: 25,
      dnsStatus: 0,
      answers: [
        { name: "example.com", type: "A", ttl: 60, data: "203.0.113.10" },
      ],
      error: null,
    },
    {
      provider: "Google",
      providerId: "google",
      kind: "success",
      durationMs: 35,
      dnsStatus: 0,
      answers: [
        { name: "example.com", type: "A", ttl: 60, data: "203.0.113.10" },
      ],
      error: null,
    },
    {
      provider: "Quad9",
      providerId: "quad9",
      kind: "failed",
      durationMs: 12000,
      dnsStatus: null,
      answers: [],
      error: { type: "timeout", message: "请求超时（12000 ms）" },
    },
  ];
  const text = buildComparisonCopyText(
    "example.com",
    "A",
    outcomes,
    summarizeConsistency(outcomes, "A")
  );

  for (const provider of DNS_PROVIDERS) {
    assert.equal(text.includes(provider.name), true);
  }
  assert.equal(text.includes("203.0.113.10"), true);
  assert.equal(text.includes("无法完整比较"), true);
});
