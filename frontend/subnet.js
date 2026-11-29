// IPv4 子网计算核心。浏览器中挂到 window.SubnetCalculator，Node 测试中导出模块。
(function (globalScope) {
  const IPV4_MAX = 0xffffffffn;

  // 严格解析点分十进制 IPv4，并转换为 BigInt。
  function parseIPv4Address(address) {
    const octets = address.split(".");

    if (octets.length !== 4) {
      return null;
    }

    let value = 0n;

    for (const octet of octets) {
      // 拒绝空值、前导零和超过三个数字的分段。
      if (!/^(0|[1-9]\d{0,2})$/.test(octet)) {
        return null;
      }

      const number = Number(octet);

      if (number < 0 || number > 255) {
        return null;
      }

      value = (value << 8n) + BigInt(number);
    }

    return value;
  }

  // 只接受 0 到 32 的整数字符串，不接受小数或前导零。
  function parseCidrPrefix(prefixText) {
    if (!/^(0|[1-9]\d?)$/.test(prefixText)) {
      return null;
    }

    const prefix = Number(prefixText);
    return prefix >= 0 && prefix <= 32 ? prefix : null;
  }

  // BigInt 转回点分十进制字符串。
  function formatIPv4Address(value) {
    return [24n, 16n, 8n, 0n]
      .map(function (shift) {
        return String((value >> shift) & 255n);
      })
      .join(".");
  }

  function formatAddressCount(value) {
    return value.toLocaleString("en-US");
  }

  // 使用 BigInt 完成 32 位无符号运算，返回页面需要展示的全部字段。
  function calculateSubnet(addressValue, prefix) {
    if (
      typeof addressValue !== "bigint" ||
      addressValue < 0n ||
      addressValue > IPV4_MAX ||
      !Number.isInteger(prefix) ||
      prefix < 0 ||
      prefix > 32
    ) {
      throw new RangeError("IPv4 地址或 CIDR 前缀无效");
    }

    const hostBits = 32 - prefix;
    const totalAddresses = 1n << BigInt(hostBits);
    const wildcardNumber = totalAddresses - 1n;
    const subnetMaskNumber = IPV4_MAX ^ wildcardNumber;
    const networkNumber = addressValue & subnetMaskNumber;
    const broadcastNumber = networkNumber | wildcardNumber;

    // /31 的两个地址都可用；/32 只有单个地址。其他前缀排除网络和广播地址。
    const usableAddresses =
      prefix === 31 || prefix === 32 ? totalAddresses : totalAddresses - 2n;
    const firstUsableNumber = prefix <= 30 ? networkNumber + 1n : networkNumber;
    const lastUsableNumber =
      prefix <= 30 ? broadcastNumber - 1n : broadcastNumber;

    return {
      ip: formatIPv4Address(addressValue),
      prefix: "/" + prefix,
      mask: formatIPv4Address(subnetMaskNumber),
      wildcard: formatIPv4Address(wildcardNumber),
      network: formatIPv4Address(networkNumber),
      broadcast: formatIPv4Address(broadcastNumber),
      total: formatAddressCount(totalAddresses),
      usable: formatAddressCount(usableAddresses),
      first: formatIPv4Address(firstUsableNumber),
      last: formatIPv4Address(lastUsableNumber),
    };
  }

  const SubnetCalculator = {
    parseIPv4Address,
    parseCidrPrefix,
    calculateSubnet,
  };

  globalScope.SubnetCalculator = SubnetCalculator;

  // Node 内置测试可以通过 require 使用同一份计算代码。
  if (typeof module !== "undefined" && module.exports) {
    module.exports = SubnetCalculator;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
