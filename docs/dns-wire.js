// DNS Wire Format 编解码。浏览器中挂到 window.DnsWire，Node 测试中导出模块。
(function (globalScope) {
  const QUERY_ID = 0;
  const TYPE_CODES = {
    A: 1,
    NS: 2,
    CNAME: 5,
    MX: 15,
    TXT: 16,
    AAAA: 28,
  };
  const TYPE_NAMES = {
    1: "A",
    2: "NS",
    5: "CNAME",
    15: "MX",
    16: "TXT",
    28: "AAAA",
  };
  const MAX_LABEL_LENGTH = 63;
  const MAX_NAME_LENGTH = 255;
  const MAX_POINTER_JUMPS = 32;
  const MAX_ANSWERS = 256;

  function createBinaryError(message) {
    const error = new Error(message);
    error.code = "DNS_BINARY_ERROR";
    return error;
  }

  // 将域名转换为 DNS Wire Format 的 QNAME。
  function encodeDomainName(domain) {
    const normalized = String(domain || "").trim().replace(/\.$/, "");
    const labels = normalized.split(".");
    let totalLength = 1;

    if (!normalized || labels.length === 0) {
      throw new RangeError("域名不能为空");
    }

    const encodedLabels = labels.map(function (label) {
      if (
        label.length === 0 ||
        label.length > MAX_LABEL_LENGTH ||
        !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label)
      ) {
        throw new RangeError("域名标签格式无效或过长");
      }

      const bytes = new TextEncoder().encode(label);

      if (bytes.length > MAX_LABEL_LENGTH) {
        throw new RangeError("域名标签超过 63 字节");
      }

      totalLength += 1 + bytes.length;
      return bytes;
    });

    if (totalLength > MAX_NAME_LENGTH) {
      throw new RangeError("域名总长度超过 DNS 限制");
    }

    const result = new Uint8Array(totalLength);
    let offset = 0;

    encodedLabels.forEach(function (labelBytes) {
      result[offset] = labelBytes.length;
      offset += 1;
      result.set(labelBytes, offset);
      offset += labelBytes.length;
    });

    result[offset] = 0;
    return result;
  }

  // 构建标准递归 DNS 查询报文，按审查要求固定使用 ID 0。
  function buildDnsQuery(domain, recordType) {
    const type = String(recordType || "").toUpperCase();
    const typeCode = TYPE_CODES[type];

    if (!typeCode) {
      throw new RangeError("不支持的 DNS 记录类型");
    }

    const qname = encodeDomainName(domain);
    const message = new Uint8Array(12 + qname.length + 4);
    const view = new DataView(message.buffer);

    view.setUint16(0, QUERY_ID);
    view.setUint16(2, 0x0100); // 标准查询并请求递归解析。
    view.setUint16(4, 1); // QDCOUNT
    view.setUint16(6, 0); // ANCOUNT
    view.setUint16(8, 0); // NSCOUNT
    view.setUint16(10, 0); // ARCOUNT

    message.set(qname, 12);
    const typeOffset = 12 + qname.length;
    view.setUint16(typeOffset, typeCode);
    view.setUint16(typeOffset + 2, 1); // IN（Internet）类型

    return message;
  }

  function bytesToBase64Url(bytes) {
    let binary = "";

    for (let index = 0; index < bytes.length; index += 0x8000) {
      binary += String.fromCharCode.apply(
        null,
        bytes.subarray(index, index + 0x8000)
      );
    }

    const base64 =
      typeof globalScope.btoa === "function"
        ? globalScope.btoa(binary)
        : Buffer.from(bytes).toString("base64");

    return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  // RFC 8484 允许将 DNS Wire Format 无填充 Base64URL 编码后放入 dns 参数。
  function buildDohGetUrl(baseUrl, wireMessage) {
    const url = new URL(baseUrl);
    url.searchParams.set("dns", bytesToBase64Url(wireMessage));
    return url.toString();
  }

  // 安全读取 DNS 名称，并限制字段边界、跳转次数、循环和名称总长度。
  function readDnsName(bytes, startOffset, fieldEnd) {
    let cursor = startOffset;
    let nextOffset = startOffset;
    let jumped = false;
    let jumpCount = 0;
    let wireLength = 0;
    const labels = [];
    const visitedOffsets = new Set();

    while (true) {
      const activeEnd = jumped ? bytes.length : fieldEnd;

      if (cursor < 0 || cursor >= activeEnd) {
        throw createBinaryError("DNS 名称偏移越界");
      }

      if (visitedOffsets.has(cursor)) {
        throw createBinaryError("DNS 压缩指针存在循环");
      }
      visitedOffsets.add(cursor);

      const length = bytes[cursor];

      if (length === 0) {
        if (!jumped) {
          nextOffset = cursor + 1;
        }
        break;
      }

      if ((length & 0xc0) === 0xc0) {
        if (cursor + 1 >= activeEnd) {
          throw createBinaryError("DNS 压缩指针不完整");
        }

        const pointer = ((length & 0x3f) << 8) | bytes[cursor + 1];

        if (pointer >= cursor || pointer >= bytes.length) {
          throw createBinaryError("DNS 压缩指针偏移无效");
        }

        jumpCount += 1;

        if (jumpCount > MAX_POINTER_JUMPS) {
          throw createBinaryError("DNS 压缩指针跳转次数过多");
        }

        if (!jumped) {
          nextOffset = cursor + 2;
        }

        cursor = pointer;
        jumped = true;
        continue;
      }

      if ((length & 0xc0) !== 0) {
        throw createBinaryError("DNS 标签长度标志无效");
      }

      if (length > MAX_LABEL_LENGTH) {
        throw createBinaryError("DNS 标签超过 63 字节");
      }

      const labelEnd = cursor + 1 + length;

      if (labelEnd > activeEnd) {
        throw createBinaryError("DNS 标签越过字段边界");
      }

      wireLength += 1 + length;

      if (wireLength + 1 > MAX_NAME_LENGTH) {
        throw createBinaryError("DNS 名称总长度超过 255 字节");
      }

      let label = "";

      for (let index = cursor + 1; index < labelEnd; index++) {
        if (bytes[index] > 0x7f) {
          throw createBinaryError("DNS 名称包含非 ASCII 字节");
        }
        label += String.fromCharCode(bytes[index]);
      }

      labels.push(label);

      if (labels.join(".").length > 253) {
        throw createBinaryError("DNS 文本名称超过 253 字节");
      }

      if (!jumped) {
        nextOffset = labelEnd;
      }
      cursor = labelEnd;
    }

    return {
      name: labels.join("."),
      nextOffset,
    };
  }

  function formatIPv4(bytes, offset) {
    return Array.from(bytes.slice(offset, offset + 4)).join(".");
  }

  function formatIPv6(bytes, offset) {
    const groups = [];

    for (let index = 0; index < 16; index += 2) {
      groups.push(((bytes[offset + index] << 8) | bytes[offset + index + 1]).toString(16));
    }

    let bestStart = -1;
    let bestLength = 1;
    let currentStart = -1;
    let currentLength = 0;

    groups.forEach(function (group, index) {
      if (group === "0") {
        if (currentStart === -1) {
          currentStart = index;
        }
        currentLength += 1;
      } else {
        if (currentLength > bestLength) {
          bestStart = currentStart;
          bestLength = currentLength;
        }
        currentStart = -1;
        currentLength = 0;
      }
    });

    if (currentLength > bestLength) {
      bestStart = currentStart;
      bestLength = currentLength;
    }

    if (bestStart === -1) {
      return groups.join(":");
    }

    const before = groups.slice(0, bestStart).join(":");
    const after = groups.slice(bestStart + bestLength).join(":");

    if (!before && !after) {
      return "::";
    }

    return before + "::" + after;
  }

  function readTxtData(bytes, startOffset, endOffset) {
    const chunks = [];
    let offset = startOffset;

    while (offset < endOffset) {
      const length = bytes[offset];
      offset += 1;

      if (offset + length > endOffset) {
        throw createBinaryError("TXT 字符片段越过 RDATA 边界");
      }

      chunks.push(bytes.slice(offset, offset + length));
      offset += length;
    }

    const merged = new Uint8Array(
      chunks.reduce(function (total, chunk) {
        return total + chunk.length;
      }, 0)
    );
    let outputOffset = 0;

    chunks.forEach(function (chunk) {
      merged.set(chunk, outputOffset);
      outputOffset += chunk.length;
    });

    return new TextDecoder("utf-8", { fatal: false }).decode(merged);
  }

  // 解析完整 DNS 响应，并验证 ID、响应标志和每个 RDATA 边界。
  function parseDnsResponse(input, expectedId) {
    const bytes =
      input instanceof Uint8Array ? input : new Uint8Array(input || []);
    const expected = expectedId === undefined ? QUERY_ID : expectedId;

    if (bytes.length < 12) {
      throw createBinaryError("DNS 响应头不完整");
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const responseId = view.getUint16(0);
    const flags = view.getUint16(2);
    const questionCount = view.getUint16(4);
    const answerCount = view.getUint16(6);
    const dnsStatus = flags & 0x000f;

    if (responseId !== expected) {
      throw createBinaryError("DNS 响应 ID 不匹配");
    }

    if ((flags & 0x8000) === 0) {
      throw createBinaryError("DNS 响应缺少 QR 标志");
    }

    if ((flags & 0x0200) !== 0) {
      return {
        id: responseId,
        dnsStatus,
        flags,
        truncated: true,
        answers: [],
      };
    }

    if (answerCount > MAX_ANSWERS) {
      throw createBinaryError("DNS 答案数量超过安全限制");
    }

    if (questionCount !== 1) {
      throw createBinaryError("DNS 响应 Question 数量异常");
    }

    let offset = 12;

    for (let index = 0; index < questionCount; index++) {
      const question = readDnsName(bytes, offset, bytes.length);
      offset = question.nextOffset;

      if (offset + 4 > bytes.length) {
        throw createBinaryError("DNS Question 字段不完整");
      }
      offset += 4;
    }

    const answers = [];

    for (let index = 0; index < answerCount; index++) {
      const owner = readDnsName(bytes, offset, bytes.length);
      offset = owner.nextOffset;

      if (offset + 10 > bytes.length) {
        throw createBinaryError("DNS Answer 字段不完整");
      }

      const typeCode = view.getUint16(offset);
      const ttl = view.getUint32(offset + 4);
      const dataLength = view.getUint16(offset + 8);
      const dataStart = offset + 10;
      const dataEnd = dataStart + dataLength;

      if (dataEnd > bytes.length) {
        throw createBinaryError("DNS RDATA 越过响应边界");
      }

      let data = "";

      if (typeCode === 1) {
        if (dataLength !== 4) {
          throw createBinaryError("A 记录长度必须为 4 字节");
        }
        data = formatIPv4(bytes, dataStart);
      } else if (typeCode === 28) {
        if (dataLength !== 16) {
          throw createBinaryError("AAAA 记录长度必须为 16 字节");
        }
        data = formatIPv6(bytes, dataStart);
      } else if (typeCode === 2 || typeCode === 5) {
        const target = readDnsName(bytes, dataStart, dataEnd);

        if (target.nextOffset !== dataEnd) {
          throw createBinaryError("DNS 域名 RDATA 长度不匹配");
        }
        data = target.name;
      } else if (typeCode === 15) {
        if (dataLength < 3) {
          throw createBinaryError("MX 记录长度不足");
        }

        const preference = view.getUint16(dataStart);
        const exchange = readDnsName(bytes, dataStart + 2, dataEnd);

        if (exchange.nextOffset !== dataEnd) {
          throw createBinaryError("MX 记录 RDATA 长度不匹配");
        }
        data = preference + " " + (exchange.name || ".");
      } else if (typeCode === 16) {
        data = readTxtData(bytes, dataStart, dataEnd);
      } else {
        data = Array.from(bytes.slice(dataStart, dataEnd))
          .map(function (value) {
            return value.toString(16).padStart(2, "0");
          })
          .join("");
      }

      answers.push({
        name: owner.name,
        type: TYPE_NAMES[typeCode] || "TYPE" + typeCode,
        typeCode,
        ttl,
        data,
      });
      offset = dataEnd;
    }

    return {
      id: responseId,
      dnsStatus,
      flags,
      truncated: false,
      answers,
    };
  }

  const DnsWire = {
    QUERY_ID,
    TYPE_CODES,
    buildDnsQuery,
    bytesToBase64Url,
    buildDohGetUrl,
    parseDnsResponse,
  };

  globalScope.DnsWire = DnsWire;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = DnsWire;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
