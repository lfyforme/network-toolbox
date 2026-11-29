const test = require("node:test");
const assert = require("node:assert/strict");

const {
  TYPE_CODES,
  buildDnsQuery,
  bytesToBase64Url,
  buildDohGetUrl,
  parseDnsResponse,
} = require("../docs/dns-wire.js");

function encodeName(name) {
  const encodedLabels = name
    .replace(/\.$/, "")
    .split(".")
    .map(function (label) {
      return new TextEncoder().encode(label);
    });
  const length =
    1 +
    encodedLabels.reduce(function (total, label) {
      return total + 1 + label.length;
    }, 0);
  const result = new Uint8Array(length);
  let offset = 0;

  encodedLabels.forEach(function (label) {
    result[offset] = label.length;
    offset += 1;
    result.set(label, offset);
    offset += label.length;
  });

  return result;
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

function createResponse(options) {
  const settings = options || {};
  const id = settings.id === undefined ? 0 : settings.id;
  const rcode = settings.rcode === undefined ? 0 : settings.rcode;
  const qname = encodeName(settings.domain || "example.com");
  const question = concatBytes([
    qname,
    uint16(settings.queryType || 1),
    uint16(1),
  ]);
  const answerParts = [];

  for (const answer of settings.answers || []) {
    const owner =
      answer.pointer === false
        ? encodeName(answer.name || "example.com")
        : new Uint8Array([0xc0, 0x0c]);
    const rdata = answer.rdata || new Uint8Array();
    answerParts.push(
      concatBytes([
        owner,
        uint16(answer.typeCode || 1),
        uint16(1),
        uint32(answer.ttl === undefined ? 300 : answer.ttl),
        uint16(answer.declaredLength || rdata.length),
        rdata,
      ])
    );
  }

  const header = new Uint8Array(12);
  const view = new DataView(header.buffer);
  view.setUint16(0, id);
  view.setUint16(
    2,
    0x8180 | rcode | (settings.truncated ? 0x0200 : 0)
  );
  view.setUint16(4, 1);
  view.setUint16(6, (settings.answers || []).length);

  return concatBytes([header, question, ...answerParts]);
}

test("查询报文使用 ID 0 和正确的 QNAME", function () {
  const message = buildDnsQuery("example.com", "A");
  const view = new DataView(message.buffer);

  assert.equal(view.getUint16(0), 0);
  assert.equal(view.getUint16(2), 0x0100);
  assert.equal(view.getUint16(4), 1);
  assert.deepEqual(
    Array.from(message.slice(12, 25)),
    [7, 101, 120, 97, 109, 112, 108, 101, 3, 99, 111, 109, 0]
  );
  assert.equal(view.getUint16(25), TYPE_CODES.A);
  assert.equal(view.getUint16(27), 1);
});

test("六种记录类型编码正确", function () {
  const expected = {
    A: 1,
    AAAA: 28,
    CNAME: 5,
    MX: 15,
    TXT: 16,
    NS: 2,
  };

  for (const [type, code] of Object.entries(expected)) {
    const message = buildDnsQuery("example.com", type);
    const view = new DataView(message.buffer);
    const typeOffset = message.length - 4;
    assert.equal(view.getUint16(typeOffset), code, type);
  }
});

test("GET URL 使用无填充 Base64URL dns 参数", function () {
  const message = buildDnsQuery("example.com", "A");
  const url = new URL(buildDohGetUrl("https://dns.quad9.net/dns-query", message));
  const dnsParameter = url.searchParams.get("dns");

  assert.equal(url.pathname, "/dns-query");
  assert.equal(dnsParameter, bytesToBase64Url(message));
  assert.equal(/[+/=]/.test(dnsParameter), false);
});

test("解析 A 和 AAAA 响应", function () {
  const aResponse = createResponse({
    answers: [
      {
        typeCode: 1,
        rdata: new Uint8Array([203, 0, 113, 10]),
      },
    ],
  });
  const aaaaResponse = createResponse({
    answers: [
      {
        typeCode: 28,
        rdata: new Uint8Array([
          0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 0,
          0, 0, 0, 0, 0, 0, 0, 1,
        ]),
      },
    ],
  });

  assert.equal(parseDnsResponse(aResponse).answers[0].data, "203.0.113.10");
  assert.equal(parseDnsResponse(aaaaResponse).answers[0].data, "2001:db8::1");
});

test("解析 MX 和 TXT 响应", function () {
  const mxHost = encodeName("mail.example.com");
  const mxResponse = createResponse({
    answers: [
      {
        typeCode: 15,
        rdata: concatBytes([uint16(10), mxHost]),
      },
    ],
  });
  const txtContent = new TextEncoder().encode("v=spf1 include:example.com");
  const txtResponse = createResponse({
    answers: [
      {
        typeCode: 16,
        rdata: concatBytes([
          new Uint8Array([txtContent.length]),
          txtContent,
        ]),
      },
    ],
  });

  assert.equal(parseDnsResponse(mxResponse).answers[0].data, "10 mail.example.com");
  assert.equal(
    parseDnsResponse(txtResponse).answers[0].data,
    "v=spf1 include:example.com"
  );

  const nullMxResponse = createResponse({
    answers: [
      {
        typeCode: 15,
        rdata: concatBytes([uint16(0), new Uint8Array([0])]),
      },
    ],
  });
  assert.equal(parseDnsResponse(nullMxResponse).answers[0].data, "0 .");
});

test("解析 CNAME 和 NS 的域名及压缩指针", function () {
  for (const typeCode of [2, 5]) {
    const response = createResponse({
      answers: [
        {
          typeCode: typeCode,
          rdata: new Uint8Array([0xc0, 0x0c]),
        },
      ],
    });
    const answer = parseDnsResponse(response).answers[0];

    assert.equal(answer.name, "example.com");
    assert.equal(answer.data, "example.com");
    assert.equal(answer.type, typeCode === 2 ? "NS" : "CNAME");
  }
});

test("响应 ID 和 RCODE 校验正确", function () {
  assert.equal(parseDnsResponse(createResponse(), 0).dnsStatus, 0);
  assert.equal(
    parseDnsResponse(createResponse({ rcode: 3 }), 0).dnsStatus,
    3
  );
  assert.throws(
    function () {
      parseDnsResponse(createResponse({ id: 1 }), 0);
    },
    /响应 ID 不匹配/
  );
});

test("TC 位被识别，截断响应不返回不完整答案", function () {
  const response = createResponse({
    rcode: 2,
    truncated: true,
    answers: [
      {
        typeCode: 1,
        rdata: new Uint8Array([203, 0, 113, 10]),
      },
    ],
  });
  const parsed = parseDnsResponse(response, 0);

  assert.equal(parsed.truncated, true);
  assert.equal(parsed.dnsStatus, 2);
  assert.deepEqual(parsed.answers, []);
});

test("TXT 非 UTF-8 字节使用宽松解码且不会抛出异常", function () {
  const response = createResponse({
    answers: [
      {
        typeCode: 16,
        rdata: new Uint8Array([3, 0xff, 0xfe, 0x41]),
      },
    ],
  });
  const parsed = parseDnsResponse(response, 0);

  assert.equal(parsed.answers[0].type, "TXT");
  assert.equal(typeof parsed.answers[0].data, "string");
  assert.equal(parsed.answers[0].data.includes("A"), true);
});

test("拒绝格式错误、越界和异常名称的二进制响应", function () {
  assert.throws(function () {
    parseDnsResponse(new Uint8Array([0, 0, 0x81]));
  }, /响应头不完整/);

  const badLength = createResponse({
    answers: [
      {
        typeCode: 1,
        rdata: new Uint8Array([203, 0, 113, 10]),
        declaredLength: 8,
      },
    ],
  });
  assert.throws(function () {
    parseDnsResponse(badLength);
  }, /RDATA 越过响应边界/);

  const invalidPointer = new Uint8Array(18);
  const view = new DataView(invalidPointer.buffer);
  view.setUint16(2, 0x8180);
  view.setUint16(4, 1);
  invalidPointer[12] = 0xc0;
  invalidPointer[13] = 0xff;
  assert.throws(function () {
    parseDnsResponse(invalidPointer);
  }, /压缩指针偏移无效/);

  const selfPointer = new Uint8Array(18);
  const selfPointerView = new DataView(selfPointer.buffer);
  selfPointerView.setUint16(2, 0x8180);
  selfPointerView.setUint16(4, 1);
  selfPointer[12] = 0xc0;
  selfPointer[13] = 0x0c;
  assert.throws(function () {
    parseDnsResponse(selfPointer);
  }, /压缩指针偏移无效/);

  const invalidLabel = new Uint8Array(16);
  const labelView = new DataView(invalidLabel.buffer);
  labelView.setUint16(2, 0x8180);
  labelView.setUint16(4, 1);
  invalidLabel[12] = 64;
  assert.throws(function () {
    parseDnsResponse(invalidLabel);
  }, /标签长度标志无效/);
});
