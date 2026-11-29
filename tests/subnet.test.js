const test = require("node:test");
const assert = require("node:assert/strict");

const {
  parseIPv4Address,
  parseCidrPrefix,
  calculateSubnet,
} = require("../frontend/subnet.js");

test("解析合法 IPv4 地址", function () {
  assert.equal(parseIPv4Address("0.0.0.0"), 0n);
  assert.equal(parseIPv4Address("255.255.255.255"), 0xffffffffn);
  assert.equal(parseIPv4Address("192.168.1.100"), 0xc0a80164n);
});

test("拒绝格式错误的 IPv4 地址", function () {
  const invalidAddresses = [
    "",
    "192.168.1",
    "192.168.1.1.1",
    "256.1.1.1",
    "1.1.1.-1",
    "01.1.1.1",
    "1.1.1.a",
  ];

  for (const address of invalidAddresses) {
    assert.equal(parseIPv4Address(address), null, address);
  }
});

test("CIDR 前缀只接受 0 到 32 的整数", function () {
  for (let prefix = 0; prefix <= 32; prefix++) {
    assert.equal(parseCidrPrefix(String(prefix)), prefix);
  }

  for (const prefix of ["", "-1", "33", "01", "1.5", "abc"]) {
    assert.equal(parseCidrPrefix(prefix), null, prefix);
  }
});

test("计算函数拒绝无效的数值范围", function () {
  assert.throws(() => calculateSubnet(-1n, 24), RangeError);
  assert.throws(() => calculateSubnet(0x100000000n, 24), RangeError);
  assert.throws(() => calculateSubnet(0n, -1), RangeError);
  assert.throws(() => calculateSubnet(0n, 33), RangeError);
});

test("边界和常用 CIDR 计算结果正确", function () {
  const cases = [
    {
      input: "0.0.0.0/0",
      expected: {
        ip: "0.0.0.0",
        prefix: "/0",
        mask: "0.0.0.0",
        wildcard: "255.255.255.255",
        network: "0.0.0.0",
        broadcast: "255.255.255.255",
        total: "4,294,967,296",
        usable: "4,294,967,294",
        first: "0.0.0.1",
        last: "255.255.255.254",
      },
    },
    {
      input: "192.168.1.100/1",
      expected: {
        ip: "192.168.1.100",
        prefix: "/1",
        mask: "128.0.0.0",
        wildcard: "127.255.255.255",
        network: "128.0.0.0",
        broadcast: "255.255.255.255",
        total: "2,147,483,648",
        usable: "2,147,483,646",
        first: "128.0.0.1",
        last: "255.255.255.254",
      },
    },
    {
      input: "10.0.0.1/8",
      expected: {
        ip: "10.0.0.1",
        prefix: "/8",
        mask: "255.0.0.0",
        wildcard: "0.255.255.255",
        network: "10.0.0.0",
        broadcast: "10.255.255.255",
        total: "16,777,216",
        usable: "16,777,214",
        first: "10.0.0.1",
        last: "10.255.255.254",
      },
    },
    {
      input: "172.16.5.20/16",
      expected: {
        ip: "172.16.5.20",
        prefix: "/16",
        mask: "255.255.0.0",
        wildcard: "0.0.255.255",
        network: "172.16.0.0",
        broadcast: "172.16.255.255",
        total: "65,536",
        usable: "65,534",
        first: "172.16.0.1",
        last: "172.16.255.254",
      },
    },
    {
      input: "192.168.1.100/24",
      expected: {
        ip: "192.168.1.100",
        prefix: "/24",
        mask: "255.255.255.0",
        wildcard: "0.0.0.255",
        network: "192.168.1.0",
        broadcast: "192.168.1.255",
        total: "256",
        usable: "254",
        first: "192.168.1.1",
        last: "192.168.1.254",
      },
    },
    {
      input: "192.168.1.1/31",
      expected: {
        ip: "192.168.1.1",
        prefix: "/31",
        mask: "255.255.255.254",
        wildcard: "0.0.0.1",
        network: "192.168.1.0",
        broadcast: "192.168.1.1",
        total: "2",
        usable: "2",
        first: "192.168.1.0",
        last: "192.168.1.1",
      },
    },
    {
      input: "192.168.1.1/32",
      expected: {
        ip: "192.168.1.1",
        prefix: "/32",
        mask: "255.255.255.255",
        wildcard: "0.0.0.0",
        network: "192.168.1.1",
        broadcast: "192.168.1.1",
        total: "1",
        usable: "1",
        first: "192.168.1.1",
        last: "192.168.1.1",
      },
    },
  ];

  for (const testCase of cases) {
    const [addressText, prefixText] = testCase.input.split("/");
    const addressValue = parseIPv4Address(addressText);
    const prefix = parseCidrPrefix(prefixText);
    const result = calculateSubnet(addressValue, prefix);

    for (const [field, expected] of Object.entries(testCase.expected)) {
      assert.equal(result[field], expected, testCase.input + " " + field);
    }
  }
});

test("支持全部 CIDR 前缀且不产生 32 位溢出", function () {
  const addressValue = parseIPv4Address("192.168.1.1");

  for (let prefix = 0; prefix <= 32; prefix++) {
    const result = calculateSubnet(addressValue, prefix);
    const total = 2n ** BigInt(32 - prefix);
    const expectedUsable = prefix >= 31 ? total : total - 2n;

    assert.equal(result.prefix, "/" + prefix);
    assert.equal(result.total, total.toLocaleString("en-US"));
    assert.equal(result.usable, expectedUsable.toLocaleString("en-US"));
  }
});
