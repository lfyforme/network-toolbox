// 保存主题名称的键。使用固定名称，刷新页面后才能恢复上次选择。
const THEME_STORAGE_KEY = "network-toolbox-theme";

const themeToggle = document.querySelector("#theme-toggle");
const tabButtons = Array.from(document.querySelectorAll('[role="tab"]'));
const toolPanels = Array.from(document.querySelectorAll('[role="tabpanel"]'));

const ipQueryButton = document.querySelector("#ip-query-button");
const ipQueryButtonLabel = document.querySelector("#ip-query-button-label");
const ipLoadingState = document.querySelector("#ip-loading-state");
const ipErrorState = document.querySelector("#ip-error-state");
const ipErrorMessage = document.querySelector("#ip-error-message");
const ipDiagnosticActions = document.querySelector("#ip-diagnostic-actions");
const showIpDiagnosticsButton = document.querySelector(
  "#show-ip-diagnostics-button"
);
const ipDiagnostics = document.querySelector("#ip-diagnostics");
const ipDiagnosticList = document.querySelector("#ip-diagnostic-list");
const copyIpDiagnosticsButton = document.querySelector(
  "#copy-ip-diagnostics-button"
);
const ipDiagnosticsCopyStatus = document.querySelector(
  "#ip-diagnostics-copy-status"
);
const ipResults = document.querySelector("#ip-results");
const copyIpButton = document.querySelector("#copy-ip-button");
const refreshIpButton = document.querySelector("#refresh-ip-button");
const ipCopyStatus = document.querySelector("#ip-copy-status");

const ipResultValue = document.querySelector("#ip-result-value");
const ipVersionBadge = document.querySelector("#ip-version-badge");
const ipGeoStatus = document.querySelector("#ip-geo-status");
const ipGeoStatusText = document.querySelector("#ip-geo-status-text");
const ipResultCountry = document.querySelector("#ip-result-country");
const ipResultRegion = document.querySelector("#ip-result-region");
const ipResultCity = document.querySelector("#ip-result-city");
const ipResultTimezone = document.querySelector("#ip-result-timezone");
const ipResultNetwork = document.querySelector("#ip-result-network");

const dnsQueryForm = document.querySelector("#dns-query-form");
const dnsDomainInput = document.querySelector("#domain-name");
const dnsRecordType = document.querySelector("#dns-record-type");
const dnsQueryButton = document.querySelector("#dns-query-button");
const dnsQueryButtonLabel = document.querySelector("#dns-query-button-label");
const dnsInputError = document.querySelector("#dns-input-error");
const dnsLoadingState = document.querySelector("#dns-loading-state");
const dnsErrorState = document.querySelector("#dns-error-state");
const dnsErrorMessage = document.querySelector("#dns-error-message");
const dnsResults = document.querySelector("#dns-results");
const dnsResultDomain = document.querySelector("#dns-result-domain");
const dnsResultType = document.querySelector("#dns-result-type");
const dnsResultStatus = document.querySelector("#dns-result-status");
const dnsAnswerCount = document.querySelector("#dns-answer-count");
const dnsAnswerList = document.querySelector("#dns-answer-list");
const dnsEmptyState = document.querySelector("#dns-empty-state");
const dnsEmptyMessage = document.querySelector("#dns-empty-message");
const copyDnsButton = document.querySelector("#copy-dns-button");
const dnsCopyStatus = document.querySelector("#dns-copy-status");
const dnsCompareButton = document.querySelector("#dns-compare-button");
const dnsCompareButtonLabel = document.querySelector(
  "#dns-compare-button-label"
);
const dnsComparisonLoading = document.querySelector("#dns-comparison-loading");
const dnsComparisonResults = document.querySelector("#dns-comparison-results");
const dnsComparisonQuery = document.querySelector("#dns-comparison-query");
const dnsConsistency = document.querySelector("#dns-consistency");
const dnsConsistencyTitle = document.querySelector("#dns-consistency-title");
const dnsConsistencyMessage = document.querySelector(
  "#dns-consistency-message"
);
const dnsProviderGrid = document.querySelector("#dns-provider-grid");
const copyDnsComparisonButton = document.querySelector(
  "#copy-dns-comparison-button"
);
const dnsComparisonCopyStatus = document.querySelector(
  "#dns-comparison-copy-status"
);
const dnsDiagnosticsButton = document.querySelector(
  "#dns-diagnostics-button"
);
const dnsDiagnosticsButtonLabel = document.querySelector(
  "#dns-diagnostics-button-label"
);
const dnsDiagnosticsLoading = document.querySelector(
  "#dns-diagnostics-loading"
);
const dnsDiagnosticsError = document.querySelector(
  "#dns-diagnostics-error"
);
const dnsDiagnosticsErrorMessage = document.querySelector(
  "#dns-diagnostics-error-message"
);
const dnsDiagnosticsResults = document.querySelector(
  "#dns-diagnostics-results"
);
const dnsDiagnosticsQuery = document.querySelector("#dns-diagnostics-query");
const dnsDiagnosticsGrid = document.querySelector("#dns-diagnostics-grid");
const copyDnsDiagnosticsButton = document.querySelector(
  "#copy-dns-diagnostics-button"
);
const dnsDiagnosticsCopyStatus = document.querySelector(
  "#dns-diagnostics-copy-status"
);

const subnetForm = document.querySelector("#subnet-form");
const subnetModeInputs = Array.from(
  document.querySelectorAll('input[name="subnet-input-mode"]')
);
const subnetCombinedFields = document.querySelector("#subnet-combined-fields");
const subnetSeparateFields = document.querySelector("#subnet-separate-fields");
const subnetCidrInput = document.querySelector("#subnet-cidr-input");
const subnetIpInput = document.querySelector("#subnet-ip-input");
const subnetPrefixInput = document.querySelector("#subnet-prefix-input");
const subnetError = document.querySelector("#subnet-error");
const subnetExampleButtons = Array.from(
  document.querySelectorAll("[data-cidr]")
);
const subnetClearButton = document.querySelector("#subnet-clear-button");
const subnetResults = document.querySelector("#subnet-results");
const copySubnetButton = document.querySelector("#copy-subnet-button");
const subnetCopyStatus = document.querySelector("#subnet-copy-status");

const subnetResultIp = document.querySelector("#subnet-result-ip");
const subnetResultPrefix = document.querySelector("#subnet-result-prefix");
const subnetResultMask = document.querySelector("#subnet-result-mask");
const subnetResultWildcard = document.querySelector("#subnet-result-wildcard");
const subnetResultNetwork = document.querySelector("#subnet-result-network");
const subnetResultBroadcast = document.querySelector("#subnet-result-broadcast");
const subnetResultTotal = document.querySelector("#subnet-result-total");
const subnetResultUsable = document.querySelector("#subnet-result-usable");
const subnetResultFirst = document.querySelector("#subnet-result-first");
const subnetResultLast = document.querySelector("#subnet-result-last");

const httpCheckForm = document.querySelector("#http-check-form");
const httpCheckUrls = document.querySelector("#http-check-urls");
const httpCheckInputError = document.querySelector("#http-check-input-error");
const httpCheckButton = document.querySelector("#http-check-button");
const httpCheckButtonLabel = document.querySelector("#http-check-button-label");
const httpCheckLoading = document.querySelector("#http-check-loading");
const httpCheckProgress = document.querySelector("#http-check-progress");
const httpCheckResults = document.querySelector("#http-check-results");
const httpCheckResultCount = document.querySelector("#http-check-result-count");
const httpCheckResultList = document.querySelector("#http-check-result-list");
const copyHttpCheckButton = document.querySelector("#copy-http-check-button");
const httpCheckCopyStatus = document.querySelector("#http-check-copy-status");

const networkDiagnosisForm = document.querySelector("#network-diagnosis-form");
const networkDiagnosisDomain = document.querySelector(
  "#network-diagnosis-domain"
);
const networkDiagnosisError = document.querySelector(
  "#network-diagnosis-error"
);
const networkDiagnosisStartButton = document.querySelector(
  "#network-diagnosis-start-button"
);
const networkDiagnosisStartLabel = document.querySelector(
  "#network-diagnosis-start-label"
);
const networkDiagnosisCancelButton = document.querySelector(
  "#network-diagnosis-cancel-button"
);
const networkDiagnosisLoading = document.querySelector(
  "#network-diagnosis-loading"
);
const networkDiagnosisProgressTitle = document.querySelector(
  "#network-diagnosis-progress-title"
);
const networkDiagnosisProgress = document.querySelector(
  "#network-diagnosis-progress"
);
const networkDiagnosisResults = document.querySelector(
  "#network-diagnosis-results"
);
const networkDiagnosisTarget = document.querySelector(
  "#network-diagnosis-target"
);
const networkDiagnosisSummary = document.querySelector(
  "#network-diagnosis-summary"
);
const networkDiagnosisSummaryTitle = document.querySelector(
  "#network-diagnosis-summary-title"
);
const networkDiagnosisSummaryMessage = document.querySelector(
  "#network-diagnosis-summary-message"
);
const networkDiagnosisRecommendations = document.querySelector(
  "#network-diagnosis-recommendations"
);
const networkDiagnosisStageGrid = document.querySelector(
  "#network-diagnosis-stage-grid"
);
const networkDiagnosisDnsResults = document.querySelector(
  "#network-diagnosis-dns-results"
);
const networkDiagnosisComparisonResults = document.querySelector(
  "#network-diagnosis-comparison-results"
);
const networkDiagnosisServiceResults = document.querySelector(
  "#network-diagnosis-service-results"
);
const networkDiagnosisHttpResults = document.querySelector(
  "#network-diagnosis-http-results"
);
const copyNetworkDiagnosisButton = document.querySelector(
  "#copy-network-diagnosis-button"
);
const exportNetworkDiagnosisButton = document.querySelector(
  "#export-network-diagnosis-button"
);
const networkDiagnosisCopyStatus = document.querySelector(
  "#network-diagnosis-copy-status"
);

const monitorTargetForm = document.querySelector("#monitor-target-form");
const monitorTargetName = document.querySelector("#monitor-target-name");
const monitorTargetUrl = document.querySelector("#monitor-target-url");
const monitorTargetError = document.querySelector("#monitor-target-error");
const monitorTargetLimit = document.querySelector("#monitor-target-limit");
const monitorTargetList = document.querySelector("#monitor-target-list");
const monitorSaveTargetButton = document.querySelector(
  "#monitor-save-target-button"
);
const monitorSaveTargetLabel = document.querySelector(
  "#monitor-save-target-label"
);
const monitorCancelEditButton = document.querySelector(
  "#monitor-cancel-edit-button"
);
const monitorInterval = document.querySelector("#monitor-interval");
const monitorRunState = document.querySelector("#monitor-run-state");
const monitorRunStateText = document.querySelector("#monitor-run-state-text");
const monitorSaveState = document.querySelector("#monitor-save-state");
const monitorSaveStateText = document.querySelector("#monitor-save-state-text");
const monitorStartButton = document.querySelector("#monitor-start-button");
const monitorPauseButton = document.querySelector("#monitor-pause-button");
const monitorResumeButton = document.querySelector("#monitor-resume-button");
const monitorStopButton = document.querySelector("#monitor-stop-button");
const monitorStorageMessage = document.querySelector(
  "#monitor-storage-message"
);
const monitorClearHistoryButton = document.querySelector(
  "#monitor-clear-history-button"
);
const monitorStatCount = document.querySelector("#monitor-stat-count");
const monitorStatAverage = document.querySelector("#monitor-stat-average");
const monitorStatMin = document.querySelector("#monitor-stat-min");
const monitorStatMax = document.querySelector("#monitor-stat-max");
const monitorStatMedian = document.querySelector("#monitor-stat-median");
const monitorStatP95 = document.querySelector("#monitor-stat-p95");
const monitorStatSuccess = document.querySelector("#monitor-stat-success");
const monitorStatFailure = document.querySelector("#monitor-stat-failure");
const monitorStatTimeout = document.querySelector("#monitor-stat-timeout");
const monitorStatStreak = document.querySelector("#monitor-stat-streak");
const monitorTargetResults = document.querySelector("#monitor-target-results");
const monitorViewButtons = Array.from(
  document.querySelectorAll("[data-monitor-view-button]")
);
const monitorViewPanels = Array.from(
  document.querySelectorAll("[data-monitor-view]")
);
const monitorHistoryFilters = document.querySelector("#monitor-history-filters");
const monitorHistoryQueryButton = document.querySelector(
  "#monitor-history-query-button"
);
const monitorHistoryTarget = document.querySelector("#monitor-history-target");
const monitorHistoryPreset = document.querySelector("#monitor-history-preset");
const monitorHistoryStart = document.querySelector("#monitor-history-start");
const monitorHistoryEnd = document.querySelector("#monitor-history-end");
const monitorCustomTimeFields = Array.from(
  document.querySelectorAll(".monitor-custom-time")
);
const monitorHistorySummary = document.querySelector("#monitor-history-summary");
const monitorDeleteTargetHistoryButton = document.querySelector(
  "#monitor-delete-target-history-button"
);
const monitorExportFilteredButton = document.querySelector(
  "#monitor-export-filtered-button"
);
const monitorExportAllButton = document.querySelector(
  "#monitor-export-all-button"
);
const monitorChartTargetList = document.querySelector(
  "#monitor-chart-target-list"
);
const monitorDurationChart = document.querySelector("#monitor-duration-chart");
const monitorDurationChartSummary = document.querySelector(
  "#monitor-duration-chart-summary"
);
const monitorDurationChartNote = document.querySelector(
  "#monitor-duration-chart-note"
);
const monitorSuccessChart = document.querySelector("#monitor-success-chart");
const monitorSuccessChartSummary = document.querySelector(
  "#monitor-success-chart-summary"
);
const monitorSuccessChartNote = document.querySelector(
  "#monitor-success-chart-note"
);
const monitorHistoryList = document.querySelector("#monitor-history-list");
const monitorHistoryLoadMore = document.querySelector(
  "#monitor-history-load-more"
);
const monitorCompareForm = document.querySelector("#monitor-compare-form");
const monitorCompareTarget = document.querySelector("#monitor-compare-target");
const monitorBaselineStart = document.querySelector("#monitor-baseline-start");
const monitorBaselineEnd = document.querySelector("#monitor-baseline-end");
const monitorCurrentStart = document.querySelector("#monitor-current-start");
const monitorCurrentEnd = document.querySelector("#monitor-current-end");
const monitorCompareStatus = document.querySelector("#monitor-compare-status");
const monitorCompareResults = document.querySelector("#monitor-compare-results");

// 只保存在当前页面内存中，不写入 LocalStorage，也不发送给本站服务器。
let currentPublicIp = "";
let currentDnsResultText = "";
let currentDnsComparisonText = "";
let currentDnsDiagnosticsText = "";
let currentSubnetResultText = "";
let currentHttpCheckText = "";
let currentIpDiagnostics = [];
let currentIpLookupId = 0;
let isDnsQueryRunning = false;
let isDnsComparisonRunning = false;
let isDnsDiagnosticsRunning = false;
let dnsDiagnosticsRequestId = 0;
let httpCheckRequestId = 0;
let currentHttpCheckSession = null;
let networkDiagnosisRunId = 0;
let currentNetworkDiagnosisSession = null;
let currentNetworkDiagnosisReport = null;
let monitorStorage = null;
let monitorStorageReady = false;
let monitorTargets = [];
let monitorRecentSamples = [];
let monitorSettings = null;
let monitorEditingTargetId = null;
let currentMonitorSession = null;
let monitorPersistenceQueue = Promise.resolve();
let monitorUiGeneration = 0;
let monitorActionPending = false;
let monitorCurrentView = "live";
let monitorHistorySamples = [];
let monitorHistoryVisibleCount = 0;
let monitorHistoryQueryId = 0;
let monitorCompareQueryId = 0;
let monitorHistoryHasQueried = false;
let monitorHistoryFilterDirty = true;
let monitorAppliedHistoryFilter = null;
let monitorPendingWrites = 0;
let monitorWriteFailed = false;
let monitorSessionWriteFailed = false;
let monitorSessionClaimed = false;
let monitorChartTargetIds = [];

const monitorTabId =
  window.crypto && typeof window.crypto.randomUUID === "function"
    ? window.crypto.randomUUID()
    : "monitor-tab-" + Date.now() + "-" + Math.random().toString(16).slice(2);
const monitorTabChannel =
  typeof window.BroadcastChannel === "function"
    ? new window.BroadcastChannel("network-toolbox-monitor-tabs")
    : null;

if (monitorTabChannel) {
  monitorTabChannel.addEventListener("message", function (event) {
    const message = event.data || {};
    if (
      message.type === "monitor-tab-probe" &&
      message.senderId !== monitorTabId &&
      monitorSessionClaimed
    ) {
      monitorTabChannel.postMessage({
        type: "monitor-tab-alive",
        requestId: message.requestId,
        senderId: monitorTabId,
      });
    }
  });
}

const DNS_STATUS_NAMES = {
  0: "NOERROR",
  1: "FORMERR",
  2: "SERVFAIL",
  3: "NXDOMAIN",
  4: "NOTIMP",
  5: "REFUSED",
};

const DNS_STATUS_DESCRIPTIONS = {
  0: "查询成功",
  1: "请求格式错误",
  2: "DNS 服务处理失败",
  3: "域名不存在",
  4: "DNS 服务不支持该查询",
  5: "DNS 服务拒绝查询",
};

const DNS_TYPE_NAMES = {
  1: "A",
  2: "NS",
  5: "CNAME",
  6: "SOA",
  15: "MX",
  16: "TXT",
  28: "AAAA",
};

// 在同一个超时范围内完成请求和正文读取，避免响应正文卡住加载状态。
async function fetchJsonWithTimeout(url, options) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(function () {
    controller.abort();
  }, 12000);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    const data = response.ok ? await response.json() : null;

    return { response, data };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

// 统一处理三种结果的复制、按钮反馈和失败提示。
async function copyTextToClipboard(options) {
  if (!options.text) {
    return;
  }

  try {
    if (!navigator.clipboard) {
      throw new Error("CLIPBOARD_UNAVAILABLE");
    }

    await navigator.clipboard.writeText(options.text);
    options.statusElement.textContent = options.successMessage;
    options.button.textContent = "已复制";
  } catch (error) {
    console.error(options.failureLog + "：", error);
    options.statusElement.textContent = options.failureMessage;
    options.button.textContent = "复制失败";
  }

  window.setTimeout(function () {
    options.button.textContent = options.defaultLabel;
  }, 1600);
}

// 调用可测试的 IP 查询模块，并保存本次接口诊断。
async function fetchPublicIp() {
  const result = await IpLookup.lookupPublicIp();
  currentIpDiagnostics = result.diagnostics;

  if (result.publicIp) {
    return result.publicIp;
  }

  const error = new Error("IP_ENDPOINTS_FAILED");
  error.diagnostics = result.diagnostics;
  throw error;
}

// 根据当前主题更新按钮图标、提示文字和辅助技术可读取的标签。
function updateThemeToggle(theme) {
  const isDark = theme === "dark";

  themeToggle.setAttribute("aria-pressed", String(isDark));
  themeToggle.setAttribute(
    "aria-label",
    isDark ? "切换为浅色主题" : "切换为深色主题"
  );
  themeToggle.title = isDark ? "切换为浅色主题" : "切换为深色主题";

  // 同步浏览器地址栏或状态栏的主题色。
  const themeColor = document.querySelector('meta[name="theme-color"]');
  themeColor.setAttribute("content", isDark ? "#09101d" : "#f4f7fb");
}

// 应用主题，并尽量保存用户的选择。保存失败时主题仍会在当前页面生效。
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  updateThemeToggle(theme);

  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (error) {
    // 某些浏览器会禁止 LocalStorage，此时忽略保存错误即可。
  }
}

themeToggle.addEventListener("click", function () {
  const currentTheme = document.documentElement.dataset.theme;
  setTheme(currentTheme === "dark" ? "light" : "dark");
});

// 把接口返回的空值统一显示为中文占位文字。
function formatIpField(value) {
  if (value === null || value === undefined) {
    return "暂未提供";
  }

  const text = String(value).trim();
  return text || "暂未提供";
}

// 优先使用接口返回的版本，没有时再根据 IP 中的冒号判断。
function getIpVersion(publicIp, apiVersion) {
  if (apiVersion === "IPv4" || apiVersion === "IPv6") {
    return apiVersion;
  }

  return publicIp.includes(":") ? "IPv6" : "IPv4";
}

// 合并运营商和 ASN；如果两者都不存在，就显示统一的空值提示。
function formatNetworkInfo(ipDetails) {
  const organization = formatIpField(ipDetails.org);
  const asn = formatIpField(ipDetails.asn);
  const hasOrganization = organization !== "暂未提供";
  const hasAsn = asn !== "暂未提供";

  if (hasOrganization && hasAsn && !organization.includes(asn)) {
    return organization + " · " + asn;
  }

  if (hasOrganization) {
    return organization;
  }

  return hasAsn ? asn : "暂未提供";
}

// 更新按钮的加载样式，避免用户在请求过程中重复点击。
function setIpLoading(isLoading) {
  ipQueryButton.disabled = isLoading;
  ipQueryButton.classList.toggle("is-loading", isLoading);
  ipQueryButton.setAttribute("aria-busy", String(isLoading));
  ipQueryButtonLabel.textContent = isLoading
    ? "正在查询..."
    : "查询我的公网 IP";
}

// 单独显示公网 IP，不等待地理信息接口。
function renderPublicIp(publicIp) {
  currentPublicIp = publicIp;
  ipResultValue.textContent = publicIp;
  ipVersionBadge.textContent = getIpVersion(publicIp);
  ipLoadingState.hidden = true;
  ipErrorState.hidden = true;
  ipResults.hidden = false;
}

// 清空上一次查询的地理信息，避免新旧结果混在一起。
function resetIpDetails() {
  ipResultCountry.textContent = "暂未提供";
  ipResultRegion.textContent = "暂未提供";
  ipResultCity.textContent = "暂未提供";
  ipResultTimezone.textContent = "暂未提供";
  ipResultNetwork.textContent = "暂未提供";
}

// 更新地理信息区域的状态文字；成功时隐藏整条状态。
function setIpGeoStatus(state, message) {
  ipGeoStatus.hidden = state === "idle";
  ipGeoStatus.classList.toggle("is-loading", state === "loading");
  ipGeoStatus.classList.toggle("is-error", state === "error");
  ipGeoStatusText.textContent = message || "";
}

// 地理信息接口成功后，仅更新地理信息字段。
function renderIpDetails(ipDetails) {
  ipResultCountry.textContent = formatIpField(
    ipDetails.country_name || ipDetails.country
  );
  ipResultRegion.textContent = formatIpField(ipDetails.region);
  ipResultCity.textContent = formatIpField(ipDetails.city);
  ipResultTimezone.textContent = formatIpField(ipDetails.timezone);
  ipResultNetwork.textContent = formatNetworkInfo(ipDetails);
  setIpGeoStatus("idle", "");
}

// 根据错误类型显示中文提示，具体技术错误只输出到浏览器控制台。
function getIpErrorMessage(error) {
  if (error.name === "AbortError") {
    return "公网 IP 查询超时，请检查网络后重试。";
  }

  if (error.message === "IP_ENDPOINTS_FAILED") {
    return "所有公网 IP 接口均不可用，请查看诊断详情或稍后重试。";
  }

  if (error.message === "IPIFY_REQUEST_FAILED") {
    return "获取公网 IP 失败，请检查网络连接后重试。";
  }

  if (error instanceof TypeError) {
    return "无法连接公网 IP 服务，请检查网络或代理设置后重试。";
  }

  return "查询失败，请稍后重试。";
}

function resetIpDiagnostics() {
  currentIpDiagnostics = [];
  ipDiagnosticList.replaceChildren();
  ipDiagnosticActions.hidden = true;
  ipDiagnostics.hidden = true;
  showIpDiagnosticsButton.textContent = "查看诊断详情";
  showIpDiagnosticsButton.setAttribute("aria-expanded", "false");
  ipDiagnosticsCopyStatus.textContent = "";
  copyIpDiagnosticsButton.textContent = "复制诊断信息";
}

function getIpDiagnosticErrorLabel(errorType) {
  const labels = {
    network: "网络连接失败 / CORS 或浏览器拦截",
    timeout: "请求超时",
    http: "HTTP 错误",
    json: "JSON 格式错误",
    "invalid-ip": "返回 IP 地址无效",
    unknown: "其他错误",
  };

  return labels[errorType] || "其他错误";
}

function formatIpDiagnosticTime(startedAt) {
  const date = new Date(startedAt);

  if (Number.isNaN(date.getTime())) {
    return "未知";
  }

  return date.toLocaleString("zh-CN", {
    hour12: false,
  });
}

function appendIpDiagnosticRow(details, label, value) {
  const term = document.createElement("dt");
  term.textContent = label;

  const description = document.createElement("dd");
  description.textContent = value;

  details.append(term, description);
}

// 诊断只展示本次三个接口的请求结果，不包含公网 IP。
function renderIpDiagnostics(diagnostics) {
  currentIpDiagnostics = diagnostics;
  ipDiagnosticList.replaceChildren();

  diagnostics.forEach(function (diagnostic) {
    const item = document.createElement("li");
    item.className = "ip-diagnostic-item";

    const header = document.createElement("div");
    header.className = "ip-diagnostic-item-header";

    const name = document.createElement("strong");
    name.textContent = diagnostic.endpointName;

    const result = document.createElement("span");
    result.className =
      "ip-diagnostic-result" + (diagnostic.success ? " is-success" : "");
    result.textContent = diagnostic.success ? "成功" : "失败";

    header.append(name, result);

    const details = document.createElement("dl");
    details.className = "ip-diagnostic-details";
    appendIpDiagnosticRow(details, "请求地址", diagnostic.endpointUrl);
    appendIpDiagnosticRow(
      details,
      "开始时间",
      formatIpDiagnosticTime(diagnostic.startedAt)
    );
    appendIpDiagnosticRow(details, "请求耗时", diagnostic.durationMs + " ms");
    appendIpDiagnosticRow(
      details,
      "HTTP 状态",
      diagnostic.httpStatus === null
        ? "未取得"
        : String(diagnostic.httpStatus)
    );

    if (!diagnostic.success) {
      appendIpDiagnosticRow(
        details,
        "失败类型",
        getIpDiagnosticErrorLabel(diagnostic.errorType)
      );
      appendIpDiagnosticRow(
        details,
        "错误信息",
        diagnostic.errorMessage || "未知错误"
      );
    }

    item.append(header, details);
    ipDiagnosticList.append(item);
  });

  ipDiagnosticActions.hidden = diagnostics.length === 0;
  ipDiagnostics.hidden = true;
  showIpDiagnosticsButton.textContent = "查看诊断详情";
  showIpDiagnosticsButton.setAttribute("aria-expanded", "false");
  ipDiagnosticsCopyStatus.textContent = "";
}

function getIpDiagnosticsText() {
  const lines = ["Network Toolbox - 公网 IP 接口诊断"];

  currentIpDiagnostics.forEach(function (diagnostic) {
    lines.push("");
    lines.push("接口：" + diagnostic.endpointName);
    lines.push("地址：" + diagnostic.endpointUrl);
    lines.push("开始时间：" + formatIpDiagnosticTime(diagnostic.startedAt));
    lines.push("请求耗时：" + diagnostic.durationMs + " ms");
    lines.push(
      "HTTP 状态：" +
        (diagnostic.httpStatus === null
          ? "未取得"
          : diagnostic.httpStatus)
    );
    lines.push("结果：" + (diagnostic.success ? "成功" : "失败"));

    if (!diagnostic.success) {
      lines.push(
        "失败类型：" + getIpDiagnosticErrorLabel(diagnostic.errorType)
      );
      lines.push("错误信息：" + (diagnostic.errorMessage || "未知错误"));
    }
  });

  return lines.join("\n");
}

function toggleIpDiagnostics() {
  const willOpen = ipDiagnostics.hidden;
  ipDiagnostics.hidden = !willOpen;
  showIpDiagnosticsButton.textContent = willOpen
    ? "收起诊断详情"
    : "查看诊断详情";
  showIpDiagnosticsButton.setAttribute("aria-expanded", String(willOpen));
}

function copyIpDiagnostics() {
  return copyTextToClipboard({
    text: getIpDiagnosticsText(),
    button: copyIpDiagnosticsButton,
    statusElement: ipDiagnosticsCopyStatus,
    successMessage: "公网 IP 接口诊断已复制到剪贴板。",
    failureMessage: "复制失败，请手动选择诊断信息。",
    failureLog: "复制公网 IP 接口诊断失败",
    defaultLabel: "复制诊断信息",
  });
}

function getIpGeoErrorMessage(error) {
  if (error.name === "AbortError") {
    return "公网 IP 已获取，但地理位置查询超时，请稍后重试。";
  }

  if (
    error.message === "IPAPI_REQUEST_FAILED" ||
    error.message === "IPAPI_RESPONSE_ERROR"
  ) {
    return "公网 IP 已获取，但地理位置信息暂时不可用。";
  }

  if (error instanceof TypeError) {
    return "网络连接异常，公网 IP 已保留，地理信息暂时不可用。";
  }

  return "公网 IP 已获取，但地理信息查询失败。";
}

// 独立请求 IP 地理信息，失败时只更新地理信息状态，不影响公网 IP。
async function queryIpDetails(publicIp, lookupId) {
  setIpGeoStatus("loading", "公网 IP 已获取，正在查询地理信息...");

  try {
    // IPv6 地址中的冒号需要编码，才能安全地放进请求路径。
    const detailsUrl =
      "https://ipapi.co/" + encodeURIComponent(publicIp) + "/json/";
    const { response, data: ipDetails } = await fetchJsonWithTimeout(
      detailsUrl,
      {
        cache: "no-store",
      }
    );

    if (!response.ok) {
      throw new Error("IPAPI_REQUEST_FAILED");
    }

    if (!ipDetails || typeof ipDetails !== "object" || ipDetails.error) {
      throw new Error("IPAPI_RESPONSE_ERROR");
    }

    if (lookupId !== currentIpLookupId) {
      return;
    }

    renderIpDetails(ipDetails);
  } catch (error) {
    if (lookupId !== currentIpLookupId) {
      return;
    }

    console.warn("IP 地理信息查询失败：", error);
    setIpGeoStatus("error", getIpGeoErrorMessage(error));
  }
}

// 查询公网 IP；成功后立即显示结果，并在后台独立查询地理信息。
async function queryPublicIp() {
  const lookupId = ++currentIpLookupId;
  ipQueryButton.disabled = true;
  setIpLoading(true);
  currentPublicIp = "";
  resetIpDiagnostics();
  resetIpDetails();
  setIpGeoStatus("idle", "");
  ipCopyStatus.textContent = "";
  copyIpButton.textContent = "复制 IP";
  ipErrorState.hidden = true;
  ipResults.hidden = true;
  ipLoadingState.hidden = false;

  try {
    const publicIp = await fetchPublicIp();

    if (lookupId !== currentIpLookupId) {
      return;
    }

    renderPublicIp(publicIp);
    void queryIpDetails(publicIp, lookupId);
  } catch (error) {
    if (lookupId !== currentIpLookupId) {
      return;
    }

    console.error("公网 IP 查询失败：", error);
    ipLoadingState.hidden = true;
    ipResults.hidden = true;
    ipErrorMessage.textContent = getIpErrorMessage(error);
    ipErrorState.hidden = false;

    if (error.diagnostics && error.diagnostics.length > 0) {
      renderIpDiagnostics(error.diagnostics);
    }
  } finally {
    if (lookupId === currentIpLookupId) {
      setIpLoading(false);
    }
  }
}

// 只复制当前结果中的 IP，不读取或保存其他用户信息。
function copyPublicIp() {
  return copyTextToClipboard({
    text: currentPublicIp,
    button: copyIpButton,
    statusElement: ipCopyStatus,
    successMessage: "公网 IP 已复制到剪贴板。",
    failureMessage: "复制失败，请手动选择公网 IP 地址。",
    failureLog: "复制公网 IP 失败",
    defaultLabel: "复制 IP",
  });
}

ipQueryButton.addEventListener("click", queryPublicIp);
refreshIpButton.addEventListener("click", queryPublicIp);
copyIpButton.addEventListener("click", copyPublicIp);
showIpDiagnosticsButton.addEventListener("click", toggleIpDiagnostics);
copyIpDiagnosticsButton.addEventListener("click", copyIpDiagnostics);

// 去掉首尾空白和可选的末尾句点，并统一转换为小写。
function normalizeDnsDomain(value) {
  return value.trim().toLowerCase().replace(/\.$/, "");
}

// 校验常见公网域名格式，阻止网址、路径和明显无效的标签。
function isValidDnsDomain(domain) {
  if (domain.length === 0 || domain.length > 253) {
    return false;
  }

  if (!domain.includes(".")) {
    return false;
  }

  const labels = domain.split(".");
  return labels.every(function (label) {
    return (
      label.length > 0 &&
      label.length <= 63 &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
    );
  });
}

function showDnsInputError(message) {
  dnsInputError.textContent = message;
  dnsInputError.hidden = false;
  dnsDomainInput.setAttribute("aria-invalid", "true");
  dnsDomainInput.focus();
}

function clearDnsInputError() {
  dnsInputError.hidden = true;
  dnsInputError.textContent = "";
  dnsDomainInput.removeAttribute("aria-invalid");
}

// 根据输入内容和当前请求状态，统一更新两个查询按钮。
function updateDnsActionButtons() {
  const hasDomain = dnsDomainInput.value.trim().length > 0;
  const isBusy =
    isDnsQueryRunning ||
    isDnsComparisonRunning ||
    isDnsDiagnosticsRunning;

  dnsQueryButton.disabled = !hasDomain || isBusy;
  dnsCompareButton.disabled = !hasDomain || isBusy;
  dnsDiagnosticsButton.disabled = isBusy;
}

function setDnsLoading(isLoading) {
  dnsQueryButton.classList.toggle("is-loading", isLoading);
  dnsQueryButton.setAttribute("aria-busy", String(isLoading));
  dnsQueryButtonLabel.textContent = isLoading ? "正在查询..." : "查询 DNS";
  updateDnsActionButtons();
}

function setDnsComparisonLoading(isLoading) {
  dnsCompareButton.classList.toggle("is-loading", isLoading);
  dnsCompareButton.setAttribute("aria-busy", String(isLoading));
  dnsCompareButtonLabel.textContent = isLoading
    ? "正在对比..."
    : "对比三个 DNS 服务";
  updateDnsActionButtons();
}

function setDnsDiagnosticsLoading(isLoading) {
  dnsDiagnosticsButton.classList.toggle("is-loading", isLoading);
  dnsDiagnosticsButton.setAttribute("aria-busy", String(isLoading));
  dnsDiagnosticsButtonLabel.textContent = isLoading
    ? "正在诊断..."
    : "诊断服务连接";
  updateDnsActionButtons();
}

// 输入或记录类型变化后，旧结果不再对应当前条件，因此立即隐藏旧结果。
function clearDnsResultState() {
  currentDnsResultText = "";
  currentDnsComparisonText = "";
  dnsCopyStatus.textContent = "";
  dnsComparisonCopyStatus.textContent = "";
  dnsErrorState.hidden = true;
  dnsResults.hidden = true;
  dnsComparisonLoading.hidden = true;
  dnsComparisonResults.hidden = true;
  dnsProviderGrid.replaceChildren();
  copyDnsButton.textContent = "复制结果";
  copyDnsComparisonButton.textContent = "复制全部结果";
}

// 诊断结果使用独立状态，避免与普通查询和三家对比互相覆盖。
function clearDnsDiagnosticsState() {
  currentDnsDiagnosticsText = "";
  dnsDiagnosticsCopyStatus.textContent = "";
  dnsDiagnosticsError.hidden = true;
  dnsDiagnosticsLoading.hidden = true;
  dnsDiagnosticsResults.hidden = true;
  dnsDiagnosticsGrid.replaceChildren();
  copyDnsDiagnosticsButton.textContent = "复制诊断报告";
}

function formatDnsStatus(status) {
  const statusName = DNS_STATUS_NAMES[status] || "未知状态";
  const description = DNS_STATUS_DESCRIPTIONS[status];
  return (
    status +
    " (" +
    statusName +
    (description ? "，" + description : "") +
    ")"
  );
}

function getDnsEmptyMessage(status, recordType) {
  if (status === 3) {
    return "域名不存在（NXDOMAIN），没有找到 " + recordType + " 记录。";
  }

  if (status !== 0) {
    return "DNS 服务返回了 " + formatDnsStatus(status) + "，没有可用记录。";
  }

  return "没有找到 " + recordType + " 记录，这是正常的 DNS 查询结果。";
}

// 每条 DNS 记录都通过创建元素和 textContent 展示，不执行接口内容。
function renderDnsResults(domain, recordType, status, answers) {
  dnsResultDomain.textContent = domain;
  dnsResultType.textContent = recordType;
  dnsResultStatus.textContent = formatDnsStatus(status);
  dnsAnswerList.replaceChildren();

  const copyLines = [
    "Network Toolbox - DNS 查询结果",
    "查询域名：" + domain,
    "记录类型：" + recordType,
    "状态码：" + formatDnsStatus(status),
    "解析结果：",
  ];

  if (answers.length === 0) {
    const emptyMessage = getDnsEmptyMessage(status, recordType);
    dnsEmptyMessage.textContent = emptyMessage;
    dnsEmptyState.hidden = false;
    dnsAnswerCount.textContent = "0 条记录";
    copyLines.push(emptyMessage);
  } else {
    dnsEmptyState.hidden = true;
    dnsAnswerCount.textContent = answers.length + " 条记录";

    answers.forEach(function (answer, index) {
      const answerItem = createDnsAnswerItem(answer, recordType, domain);
      const type = answerItem.type;
      const name = answerItem.name;
      const data = answerItem.data;
      const ttl = answerItem.ttl;

      dnsAnswerList.append(answerItem.element);

      copyLines.push(
        index +
          1 +
          ". " +
          type +
          " | " +
          name +
          (ttl !== "" ? " | TTL " + ttl + " 秒" : "") +
          " | " +
          data
      );
    });
  }

  currentDnsResultText = copyLines.join("\n");
  dnsCopyStatus.textContent = "";
  copyDnsButton.textContent = "复制结果";
  dnsLoadingState.hidden = true;
  dnsErrorState.hidden = true;
  dnsResults.hidden = false;
}

function formatDnsField(value, fallback) {
  if (value === null || value === undefined) {
    return fallback;
  }

  const text = String(value).trim();
  return text || fallback;
}

// 创建单条 DNS 记录元素，单服务器和多服务器结果共用。
function createDnsAnswerItem(recordValue, fallbackType, fallbackName) {
  const record =
    recordValue && typeof recordValue === "object" ? recordValue : {};
  const type = formatDnsRecordType(record.type, fallbackType);
  const name = formatDnsField(record.name, fallbackName);
  const data = formatDnsField(record.data, "暂未提供记录内容");
  const ttlValue =
    record.ttl === undefined || record.ttl === null
      ? record.TTL
      : record.ttl;
  const ttl = formatDnsField(ttlValue, "");

  const item = document.createElement("li");
  item.className = "dns-answer-item";

  const meta = document.createElement("div");
  meta.className = "dns-answer-meta";

  const typeBadge = document.createElement("span");
  typeBadge.className = "dns-record-type";
  typeBadge.textContent = type;

  const nameText = document.createElement("span");
  nameText.className = "dns-record-name";
  nameText.textContent = name;

  meta.append(typeBadge, nameText);

  if (ttl) {
    const ttlBadge = document.createElement("span");
    ttlBadge.className = "dns-record-ttl";
    ttlBadge.textContent = "TTL " + ttl + " 秒";
    meta.append(ttlBadge);
  }

  const dataText = document.createElement("p");
  dataText.className = "dns-answer-data";
  dataText.textContent = data;

  item.append(meta, dataText);

  return { element: item, type, name, data, ttl };
}

// Cloudflare 的 Answer.type 可能是数字，这里转换成常见的可读记录类型。
function formatDnsRecordType(value, fallback) {
  const rawType = formatDnsField(value, "").toUpperCase();

  if (DNS_TYPE_NAMES[rawType]) {
    return DNS_TYPE_NAMES[rawType];
  }

  return rawType || fallback;
}

function getDnsErrorMessage(error) {
  if (error.name === "AbortError") {
    return "DNS 查询超时，请检查网络后重试。";
  }

  if (error.message === "DNS_HTTP_ERROR") {
    return "DNS 服务返回了错误状态，请稍后重试。";
  }

  if (error.message === "DNS_RESPONSE_ERROR") {
    return "DNS 服务返回了无法识别的数据，请稍后重试。";
  }

  if (error.message === "DNS_TRUNCATED_ERROR") {
    return "DNS 响应被截断，未将不完整答案作为成功结果，请稍后重试。";
  }

  if (error instanceof TypeError) {
    return "浏览器未能完成请求；可能是网络连接、代理或浏览器策略问题。";
  }

  return "DNS 查询失败，请稍后重试。";
}

// 使用 Cloudflare DoH JSON 接口查询指定域名的记录类型。
async function queryDns(event) {
  event.preventDefault();

  if (
    isDnsQueryRunning ||
    isDnsComparisonRunning ||
    isDnsDiagnosticsRunning
  ) {
    return;
  }

  const domain = normalizeDnsDomain(dnsDomainInput.value);
  const recordType = dnsRecordType.value;

  if (!isValidDnsDomain(domain)) {
    showDnsInputError(
      "请输入有效域名，例如 example.com，不要包含协议或路径。"
    );
    return;
  }

  dnsDomainInput.value = domain;
  clearDnsInputError();
  clearDnsResultState();
  dnsErrorState.hidden = true;
  dnsLoadingState.hidden = false;
  isDnsQueryRunning = true;
  dnsDomainInput.disabled = true;
  dnsRecordType.disabled = true;
  setDnsLoading(true);

  try {
    const requestUrl = new URL(DnsCompare.DNS_PROVIDERS[0].endpoint);
    requestUrl.searchParams.set("name", domain);
    requestUrl.searchParams.set("type", recordType);

    const { response, data: dnsData } = await fetchJsonWithTimeout(requestUrl, {
      headers: {
        Accept: "application/dns-json",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error("DNS_HTTP_ERROR");
    }

    if (!dnsData || typeof dnsData !== "object") {
      throw new Error("DNS_RESPONSE_ERROR");
    }

    const status = Number(dnsData.Status);

    if (
      dnsData.Status === null ||
      dnsData.Status === undefined ||
      dnsData.Status === "" ||
      !Number.isInteger(status) ||
      status < 0
    ) {
      throw new Error("DNS_RESPONSE_ERROR");
    }

    // TC 为 true 时响应中可能只有部分答案，不能直接展示为完整结果。
    if (dnsData.TC === true) {
      throw new Error("DNS_TRUNCATED_ERROR");
    }

    const answers = Array.isArray(dnsData.Answer) ? dnsData.Answer : [];
    renderDnsResults(domain, recordType, status, answers);
  } catch (error) {
    console.error("DNS 查询失败：", error);
    dnsLoadingState.hidden = true;
    dnsResults.hidden = true;
    dnsErrorMessage.textContent = getDnsErrorMessage(error);
    dnsErrorState.hidden = false;
  } finally {
    isDnsQueryRunning = false;
    dnsDomainInput.disabled = false;
    dnsRecordType.disabled = false;
    setDnsLoading(false);
  }
}

function getDnsOutcomeLabel(kind) {
  if (kind === "success") {
    return "成功";
  }

  if (kind === "empty") {
    return "无记录";
  }

  if (kind === "truncated") {
    return "截断";
  }

  return "失败";
}

function formatDnsDuration(elapsedMs) {
  return Math.max(0, Math.round(elapsedMs)) + " ms";
}

function renderDnsConsistency(summary) {
  dnsConsistency.classList.remove("is-match", "is-diff", "is-warning");
  const classByStatus = {
    consistent: "is-match",
    empty: "is-match",
    different: "is-diff",
    incomplete: "is-warning",
  };
  dnsConsistency.classList.add(classByStatus[summary.status] || "is-warning");
  dnsConsistencyTitle.textContent = summary.title;
  dnsConsistencyMessage.textContent = summary.message;
}

function createDnsProviderCard(outcome, recordType, domain) {
  const kind = outcome.kind;
  const card = document.createElement("article");
  card.className =
    "dns-provider-card" +
    (kind === "failed"
      ? " is-failed"
      : kind === "truncated"
        ? " is-truncated"
        : "");

  const header = document.createElement("header");
  header.className = "dns-provider-header";

  const providerName = document.createElement("h4");
  providerName.textContent = outcome.provider;

  const statusBadge = document.createElement("span");
  statusBadge.className =
    "dns-provider-status dns-provider-status--" + kind;
  statusBadge.textContent = getDnsOutcomeLabel(kind);

  header.append(providerName, statusBadge);

  const meta = document.createElement("p");
  meta.className = "dns-provider-meta";

  const duration = document.createElement("span");
  duration.textContent = "耗时 " + formatDnsDuration(outcome.durationMs);

  const status = document.createElement("span");
  status.textContent =
    typeof outcome.dnsStatus === "number"
      ? "状态 " + formatDnsStatus(outcome.dnsStatus)
      : "未取得 DNS 状态";

  meta.append(duration, status);
  card.append(header, meta);

  if (kind === "failed" || kind === "truncated") {
    const errorMessage = document.createElement("p");
    errorMessage.className =
      "dns-provider-error" +
      (kind === "truncated" ? " is-truncated" : "");
    errorMessage.textContent =
      outcome.error && outcome.error.message
        ? outcome.error.message
        : "请求失败";
    card.append(errorMessage);
    return card;
  }

  if (kind === "empty") {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "dns-provider-empty";
    emptyMessage.textContent =
      outcome.dnsStatus === 3
        ? "域名不存在（NXDOMAIN），没有找到 " + recordType + " 记录。"
        : "没有找到 " + recordType + " 记录。";
    card.append(emptyMessage);
    return card;
  }

  const answerList = document.createElement("ul");
  answerList.className = "dns-answer-list";

  outcome.answers.forEach(function (answerValue) {
    const answer = createDnsAnswerItem(answerValue, recordType, domain);
    answerList.append(answer.element);
  });

  card.append(answerList);
  return card;
}

function renderDnsComparison(domain, recordType, outcomes) {
  dnsProviderGrid.replaceChildren();
  dnsComparisonQuery.textContent = domain + " · " + recordType;
  const summary = DnsCompare.summarizeConsistency(outcomes, recordType);

  outcomes.forEach(function (outcome) {
    dnsProviderGrid.append(
      createDnsProviderCard(outcome, recordType, domain)
    );
  });

  renderDnsConsistency(summary);
  currentDnsComparisonText = DnsCompare.buildComparisonCopyText(
    domain,
    recordType,
    outcomes,
    summary
  );
  dnsComparisonCopyStatus.textContent = "";
  copyDnsComparisonButton.textContent = "复制全部结果";
  dnsComparisonLoading.hidden = true;
  dnsResults.hidden = true;
  dnsComparisonResults.hidden = false;
}

async function compareDnsProviders() {
  if (
    isDnsQueryRunning ||
    isDnsComparisonRunning ||
    isDnsDiagnosticsRunning
  ) {
    return;
  }

  const domain = normalizeDnsDomain(dnsDomainInput.value);
  const recordType = dnsRecordType.value;

  if (!isValidDnsDomain(domain)) {
    showDnsInputError(
      "请输入有效域名，例如 example.com，不要包含协议或路径。"
    );
    return;
  }

  dnsDomainInput.value = domain;
  clearDnsInputError();
  clearDnsResultState();
  dnsLoadingState.hidden = true;
  dnsErrorState.hidden = true;
  dnsComparisonLoading.hidden = false;
  isDnsComparisonRunning = true;
  dnsDomainInput.disabled = true;
  dnsRecordType.disabled = true;
  setDnsComparisonLoading(true);

  try {
    const outcomes = await DnsCompare.queryAllProviders({
      domain: domain,
      recordType: recordType,
    });
    renderDnsComparison(domain, recordType, outcomes);
  } catch (error) {
    console.error("DNS 多服务器对比失败：", error);
    dnsComparisonLoading.hidden = true;
    dnsErrorMessage.textContent = "DNS 多服务器对比失败，请稍后重试。";
    dnsErrorState.hidden = false;
  } finally {
    isDnsComparisonRunning = false;
    dnsDomainInput.disabled = false;
    dnsRecordType.disabled = false;
    setDnsComparisonLoading(false);
  }
}

function getDnsDiagnosticTone(category) {
  if (category === "success") {
    return "success";
  }

  if (
    category === "timeout" ||
    category === "browser-network-error" ||
    category === "http-error"
  ) {
    return "error";
  }

  return "warning";
}

function formatDnsDiagnosticTime(testedAt) {
  const date = new Date(testedAt);

  if (Number.isNaN(date.getTime())) {
    return "未知";
  }

  return date.toLocaleString("zh-CN", {
    hour12: false,
  });
}

function appendDnsDiagnosticRow(details, label, value) {
  const term = document.createElement("dt");
  term.textContent = label;

  const description = document.createElement("dd");
  description.textContent = value;

  details.append(term, description);
}

// 所有诊断字段都通过 textContent 写入，不执行第三方响应内容。
function createDnsDiagnosticCard(diagnostic) {
  const tone = getDnsDiagnosticTone(diagnostic.category);
  const card = document.createElement("article");
  card.className = "dns-diagnostic-card is-" + tone;

  const header = document.createElement("header");
  header.className = "dns-diagnostic-header";

  const providerName = document.createElement("h4");
  providerName.textContent = diagnostic.provider;

  const statusBadge = document.createElement("span");
  statusBadge.className = "dns-diagnostic-status is-" + tone;
  statusBadge.textContent = DnsDiagnostics.getDiagnosticLabel(
    diagnostic.category
  );
  header.append(providerName, statusBadge);

  const details = document.createElement("dl");
  details.className = "dns-diagnostic-details";
  appendDnsDiagnosticRow(
    details,
    "HTTP 请求成功",
    diagnostic.requestSuccessful ? "是" : "否"
  );
  appendDnsDiagnosticRow(
    details,
    "请求耗时",
    formatDnsDuration(diagnostic.durationMs)
  );
  appendDnsDiagnosticRow(
    details,
    "HTTP 状态",
    diagnostic.httpStatus === null ? "未取得" : String(diagnostic.httpStatus)
  );
  appendDnsDiagnosticRow(
    details,
    "DNS RCODE",
    diagnostic.dnsStatus === null
      ? "未取得"
      : diagnostic.dnsStatus + " (" + diagnostic.dnsStatusName + ")"
  );
  appendDnsDiagnosticRow(
    details,
    "测试时间",
    formatDnsDiagnosticTime(diagnostic.testedAt)
  );

  const detail = document.createElement("p");
  detail.className = "dns-diagnostic-detail";
  detail.textContent =
    diagnostic.errorDetail ||
    "浏览器收到 HTTP 响应，DNS 服务返回成功状态。";

  card.append(header, details, detail);
  return card;
}

function renderDnsDiagnostics(results) {
  dnsDiagnosticsGrid.replaceChildren();
  dnsDiagnosticsQuery.textContent =
    "测试查询：" +
    DnsDiagnostics.DIAGNOSTIC_DOMAIN +
    " · " +
    DnsDiagnostics.DIAGNOSTIC_RECORD_TYPE;

  results.forEach(function (result) {
    dnsDiagnosticsGrid.append(createDnsDiagnosticCard(result));
  });

  currentDnsDiagnosticsText =
    DnsDiagnostics.buildDiagnosticsCopyText(results);
  dnsDiagnosticsCopyStatus.textContent = "";
  copyDnsDiagnosticsButton.textContent = "复制诊断报告";
  dnsDiagnosticsLoading.hidden = true;
  dnsDiagnosticsError.hidden = true;
  dnsDiagnosticsResults.hidden = false;
}

// 诊断使用固定测试域名，不依赖当前域名输入或普通查询结果。
async function runDnsDiagnostics() {
  if (
    isDnsQueryRunning ||
    isDnsComparisonRunning ||
    isDnsDiagnosticsRunning
  ) {
    return;
  }

  const requestId = ++dnsDiagnosticsRequestId;
  clearDnsDiagnosticsState();
  dnsDiagnosticsLoading.hidden = false;
  isDnsDiagnosticsRunning = true;
  dnsDomainInput.disabled = true;
  dnsRecordType.disabled = true;
  setDnsDiagnosticsLoading(true);

  try {
    const results = await DnsDiagnostics.runDnsDiagnostics();

    if (requestId !== dnsDiagnosticsRequestId) {
      return;
    }

    renderDnsDiagnostics(results);
  } catch (error) {
    if (requestId !== dnsDiagnosticsRequestId) {
      return;
    }

    console.error("DNS 服务连接诊断失败：", error);
    dnsDiagnosticsLoading.hidden = true;
    dnsDiagnosticsResults.hidden = true;
    dnsDiagnosticsErrorMessage.textContent =
      "DNS 服务连接诊断失败，请稍后重试。";
    dnsDiagnosticsError.hidden = false;
  } finally {
    if (requestId === dnsDiagnosticsRequestId) {
      isDnsDiagnosticsRunning = false;
      dnsDomainInput.disabled = false;
      dnsRecordType.disabled = false;
      setDnsDiagnosticsLoading(false);
    }
  }
}

// 复制当前 DNS 查询摘要和全部解析记录。
function copyDnsResults() {
  return copyTextToClipboard({
    text: currentDnsResultText,
    button: copyDnsButton,
    statusElement: dnsCopyStatus,
    successMessage: "DNS 查询结果已复制到剪贴板。",
    failureMessage: "复制失败，请手动选择查询结果。",
    failureLog: "复制 DNS 查询结果失败",
    defaultLabel: "复制结果",
  });
}

function copyDnsComparisonResults() {
  return copyTextToClipboard({
    text: currentDnsComparisonText,
    button: copyDnsComparisonButton,
    statusElement: dnsComparisonCopyStatus,
    successMessage: "DNS 多服务器结果已复制到剪贴板。",
    failureMessage: "复制失败，请手动选择对比结果。",
    failureLog: "复制 DNS 多服务器对比结果失败",
    defaultLabel: "复制全部结果",
  });
}

function copyDnsDiagnosticsResults() {
  return copyTextToClipboard({
    text: currentDnsDiagnosticsText,
    button: copyDnsDiagnosticsButton,
    statusElement: dnsDiagnosticsCopyStatus,
    successMessage: "DNS 服务连接诊断报告已复制到剪贴板。",
    failureMessage: "复制失败，请手动选择诊断报告。",
    failureLog: "复制 DNS 服务连接诊断报告失败",
    defaultLabel: "复制诊断报告",
  });
}

dnsQueryForm.addEventListener("submit", queryDns);
dnsDomainInput.addEventListener("input", function () {
  if (
    isDnsQueryRunning ||
    isDnsComparisonRunning ||
    isDnsDiagnosticsRunning
  ) {
    return;
  }

  clearDnsInputError();
  clearDnsResultState();
  setDnsLoading(false);
});
dnsRecordType.addEventListener("change", clearDnsResultState);
copyDnsButton.addEventListener("click", copyDnsResults);
dnsCompareButton.addEventListener("click", compareDnsProviders);
copyDnsComparisonButton.addEventListener("click", copyDnsComparisonResults);
dnsDiagnosticsButton.addEventListener("click", runDnsDiagnostics);
copyDnsDiagnosticsButton.addEventListener(
  "click",
  copyDnsDiagnosticsResults
);

// 返回当前选择的 IPv4 输入方式。
function getSubnetInputMode() {
  const selectedMode = subnetModeInputs.find(function (input) {
    return input.checked;
  });

  return selectedMode ? selectedMode.value : "combined";
}

function getSubnetInputElements() {
  return getSubnetInputMode() === "combined"
    ? [subnetCidrInput]
    : [subnetIpInput, subnetPrefixInput];
}

function clearSubnetError() {
  subnetError.hidden = true;
  subnetError.textContent = "";
  [subnetCidrInput, subnetIpInput, subnetPrefixInput].forEach(function (input) {
    input.removeAttribute("aria-invalid");
  });
}

function showSubnetError(message, invalidInputs) {
  subnetError.textContent = message;
  subnetError.hidden = false;
  const inputs = invalidInputs || getSubnetInputElements();

  inputs.forEach(function (input) {
    input.setAttribute("aria-invalid", "true");
  });

  inputs[0].focus();
}

// 输入方式切换后，隐藏旧结果，避免用户误读过期的计算数据。
function setSubnetMode(mode) {
  subnetModeInputs.forEach(function (input) {
    input.checked = input.value === mode;
  });

  subnetCombinedFields.hidden = mode !== "combined";
  subnetSeparateFields.hidden = mode !== "separate";
  clearSubnetError();
  subnetResults.hidden = true;
  currentSubnetResultText = "";
}

// 读取当前输入方式并完成全部 IPv4 子网计算。
function calculateSubnet(event) {
  if (event) {
    event.preventDefault();
  }

  clearSubnetError();
  const mode = getSubnetInputMode();
  let addressText = "";
  let prefixText = "";

  if (mode === "combined") {
    const combined = subnetCidrInput.value.trim();

    if (!combined) {
      showSubnetError("请输入 IP 地址和 CIDR 前缀，例如 192.168.1.100/24。");
      return;
    }

    const parts = combined.split("/");

    if (parts.length !== 2) {
      showSubnetError("请输入“IP地址/前缀长度”格式，例如 192.168.1.100/24。");
      return;
    }

    addressText = parts[0].trim();
    prefixText = parts[1].trim();
  } else {
    addressText = subnetIpInput.value.trim();
    prefixText = subnetPrefixInput.value.trim();

    if (!addressText || !prefixText) {
      showSubnetError("请同时填写 IPv4 地址和 CIDR 前缀长度。", [
        subnetIpInput,
        subnetPrefixInput,
      ]);
      return;
    }
  }

  const addressValue = SubnetCalculator.parseIPv4Address(addressText);

  if (addressValue === null) {
    showSubnetError(
      "IPv4 地址无效，请使用四个 0 到 255 的十进制数字，例如 192.168.1.10。",
      [mode === "combined" ? subnetCidrInput : subnetIpInput]
    );
    return;
  }

  const prefix = SubnetCalculator.parseCidrPrefix(prefixText);

  if (prefix === null) {
    showSubnetError("CIDR 前缀必须是 0 到 32 之间的整数。", [
      mode === "combined" ? subnetCidrInput : subnetPrefixInput,
    ]);
    return;
  }

  const result = SubnetCalculator.calculateSubnet(addressValue, prefix);

  subnetResultIp.textContent = result.ip;
  subnetResultPrefix.textContent = result.prefix;
  subnetResultMask.textContent = result.mask;
  subnetResultWildcard.textContent = result.wildcard;
  subnetResultNetwork.textContent = result.network;
  subnetResultBroadcast.textContent = result.broadcast;
  subnetResultTotal.textContent = result.total;
  subnetResultUsable.textContent = result.usable;
  subnetResultFirst.textContent = result.first;
  subnetResultLast.textContent = result.last;

  currentSubnetResultText = [
    "Network Toolbox - IPv4 子网计算结果",
    "输入 IP 地址：" + result.ip,
    "CIDR 前缀：" + result.prefix,
    "子网掩码：" + result.mask,
    "通配符掩码：" + result.wildcard,
    "网络地址：" + result.network,
    "广播地址：" + result.broadcast,
    "总地址数量：" + result.total,
    "可用主机数量：" + result.usable,
    "第一个可用地址：" + result.first,
    "最后一个可用地址：" + result.last,
  ].join("\n");

  subnetCopyStatus.textContent = "";
  copySubnetButton.textContent = "复制结果";
  subnetResults.hidden = false;
}

function resetSubnet() {
  subnetForm.reset();
  setSubnetMode("combined");
  subnetResults.hidden = true;
  currentSubnetResultText = "";
  subnetCidrInput.focus();
}

// 复制当前计算结果，不会发送或保存任何输入。
function copySubnetResults() {
  return copyTextToClipboard({
    text: currentSubnetResultText,
    button: copySubnetButton,
    statusElement: subnetCopyStatus,
    successMessage: "IPv4 子网计算结果已复制到剪贴板。",
    failureMessage: "复制失败，请手动选择计算结果。",
    failureLog: "复制 IPv4 子网计算结果失败",
    defaultLabel: "复制结果",
  });
}

subnetForm.addEventListener("submit", calculateSubnet);
subnetModeInputs.forEach(function (input) {
  input.addEventListener("change", function () {
    setSubnetMode(input.value);
  });
});
[subnetCidrInput, subnetIpInput, subnetPrefixInput].forEach(function (input) {
  input.addEventListener("input", function () {
    clearSubnetError();
    subnetResults.hidden = true;
    currentSubnetResultText = "";
  });
});
subnetExampleButtons.forEach(function (button) {
  button.addEventListener("click", function () {
    setSubnetMode("combined");
    subnetCidrInput.value = button.dataset.cidr;
    calculateSubnet();
  });
});
subnetClearButton.addEventListener("click", resetSubnet);
copySubnetButton.addEventListener("click", copySubnetResults);

function showHttpCheckInputError(message) {
  httpCheckInputError.textContent = message;
  httpCheckInputError.hidden = false;
  httpCheckUrls.setAttribute("aria-invalid", "true");
  httpCheckUrls.focus();
}

function clearHttpCheckInputError() {
  httpCheckInputError.hidden = true;
  httpCheckInputError.textContent = "";
  httpCheckUrls.removeAttribute("aria-invalid");
}

function setHttpCheckLoading(isLoading, completed, total) {
  httpCheckButton.setAttribute("aria-busy", String(isLoading));
  httpCheckButton.classList.toggle("is-loading", isLoading);
  httpCheckButtonLabel.textContent = isLoading
    ? "重新检测（取消当前）"
    : "开始检测";

  if (isLoading) {
    httpCheckProgress.textContent =
      "已完成 " + completed + "/" + total + "，最多同时检测两个网址。";
  }
}

function clearHttpCheckResults() {
  currentHttpCheckText = "";
  httpCheckResultList.replaceChildren();
  httpCheckResultCount.textContent = "";
  httpCheckCopyStatus.textContent = "";
  copyHttpCheckButton.textContent = "复制检测报告";
  httpCheckResults.hidden = true;
}

function getHttpCheckTone(category) {
  if (category === "success") {
    return "success";
  }

  if (category === "aborted" || category === "unknown-error") {
    return "warning";
  }

  return "error";
}

function formatHttpCheckTime(testedAt) {
  const date = new Date(testedAt);

  if (Number.isNaN(date.getTime())) {
    return "未知";
  }

  return date.toLocaleString("zh-CN", {
    hour12: false,
  });
}

function appendHttpCheckRow(details, label, value) {
  const term = document.createElement("dt");
  term.textContent = label;

  const description = document.createElement("dd");
  description.textContent = value;

  details.append(term, description);
}

// 结果中的所有 URL 和错误内容都通过 textContent 展示。
function createHttpCheckResultCard(result) {
  const tone = getHttpCheckTone(result.category);
  const card = document.createElement("article");
  card.className = "http-check-result-card is-" + tone;

  const header = document.createElement("header");
  header.className = "http-check-result-header";

  const url = document.createElement("p");
  url.className = "http-check-result-url";
  url.textContent = result.safeUrl;

  const status = document.createElement("span");
  status.className = "http-check-status is-" + tone;
  status.textContent = HttpCheck.getResultLabel(result.category);
  header.append(url, status);

  const details = document.createElement("dl");
  details.className = "http-check-details";
  appendHttpCheckRow(
    details,
    "请求方法",
    (result.requestMethod || "未发出") +
      (result.fallbackUsed ? "（HEAD 已降级）" : "")
  );
  appendHttpCheckRow(
    details,
    "请求耗时",
    Math.max(0, Math.round(result.durationMs)) + " ms"
  );
  appendHttpCheckRow(
    details,
    "Fetch 已返回",
    result.fetchResolved ? "是" : "否"
  );
  appendHttpCheckRow(
    details,
    "响应可读取",
    result.responseReadable ? "是" : "否"
  );
  appendHttpCheckRow(
    details,
    "HTTP 状态",
    result.httpStatus === null ? "未取得" : String(result.httpStatus)
  );
  appendHttpCheckRow(
    details,
    "发生重定向",
    result.redirected ? "是" : "否"
  );
  appendHttpCheckRow(
    details,
    "最终网址",
    result.finalUrl || "未取得"
  );
  appendHttpCheckRow(
    details,
    "测试时间",
    formatHttpCheckTime(result.testedAt)
  );

  const detail = document.createElement("p");
  detail.className = "http-check-result-detail";
  detail.textContent =
    result.errorDetail ||
    "浏览器获得了可读取的 HTTP 2xx 响应头；未验证网页正文。";

  card.append(header, details, detail);
  return card;
}

function renderHttpCheckResults(results) {
  httpCheckResultList.replaceChildren();

  results.forEach(function (result) {
    httpCheckResultList.append(createHttpCheckResultCard(result));
  });

  currentHttpCheckText = HttpCheck.buildHttpCheckCopyText(results);
  httpCheckResultCount.textContent =
    "共 " + results.length + " 个结果，按输入顺序显示。";
  httpCheckCopyStatus.textContent = "";
  copyHttpCheckButton.textContent = "复制检测报告";
  httpCheckLoading.hidden = true;
  httpCheckResults.hidden = false;
}

function copyHttpCheckReport() {
  return copyTextToClipboard({
    text: currentHttpCheckText,
    button: copyHttpCheckButton,
    statusElement: httpCheckCopyStatus,
    successMessage: "HTTP 检测报告已复制到剪贴板。",
    failureMessage: "复制失败，请手动选择检测结果。",
    failureLog: "复制 HTTP 检测报告失败",
    defaultLabel: "复制检测报告",
  });
}

// 每次提交建立新一轮；模块会主动取消上一轮尚未完成的请求。
async function runHttpCheck(event) {
  event.preventDefault();

  const parsed = HttpCheck.parseInputUrls(httpCheckUrls.value);

  if (parsed.error) {
    showHttpCheckInputError(parsed.error);
    return;
  }

  clearHttpCheckInputError();
  clearHttpCheckResults();
  const requestId = ++httpCheckRequestId;
  let session;

  try {
    session = HttpCheck.startCheckSession();
    currentHttpCheckSession = session;
    httpCheckLoading.hidden = false;
    setHttpCheckLoading(true, 0, parsed.urls.length);

    const results = await session.checkUrls(parsed.urls, {
      onProgress: function (completed, total) {
        if (requestId === httpCheckRequestId) {
          setHttpCheckLoading(true, completed, total);
        }
      },
    });

    if (requestId !== httpCheckRequestId) {
      return;
    }

    renderHttpCheckResults(results);
  } catch (error) {
    if (requestId !== httpCheckRequestId) {
      return;
    }

    httpCheckLoading.hidden = true;
    showHttpCheckInputError("HTTP 检测暂时无法执行，请稍后重试。");
  } finally {
    if (requestId === httpCheckRequestId) {
      currentHttpCheckSession = null;
      httpCheckLoading.hidden = true;
      setHttpCheckLoading(false, parsed.urls.length, parsed.urls.length);
    }
  }
}

httpCheckForm.addEventListener("submit", runHttpCheck);
httpCheckUrls.addEventListener("input", clearHttpCheckInputError);
copyHttpCheckButton.addEventListener("click", copyHttpCheckReport);
window.addEventListener("pagehide", function () {
  HttpCheck.cancelActiveCheckSession();
});

const NETWORK_DIAGNOSIS_STAGE_LABELS = {
  dnsResults: "DNS 基础解析",
  dnsComparison: "DNS 多服务器对比",
  dnsDiagnostics: "DNS 服务连接诊断",
  httpResults: "HTTP / HTTPS 检测",
};

function showNetworkDiagnosisError(message) {
  networkDiagnosisError.textContent = message;
  networkDiagnosisError.hidden = false;
  networkDiagnosisDomain.setAttribute("aria-invalid", "true");
  networkDiagnosisDomain.focus();
}

function clearNetworkDiagnosisError() {
  networkDiagnosisError.hidden = true;
  networkDiagnosisError.textContent = "";
  networkDiagnosisDomain.removeAttribute("aria-invalid");
}

function setNetworkDiagnosisRunning(isRunning) {
  networkDiagnosisStartButton.setAttribute("aria-busy", String(isRunning));
  networkDiagnosisStartLabel.textContent = isRunning
    ? "重新诊断"
    : "开始综合诊断";
  networkDiagnosisCancelButton.disabled = !isRunning;
  copyNetworkDiagnosisButton.disabled = isRunning;
  exportNetworkDiagnosisButton.disabled = isRunning;
}

function clearNetworkDiagnosisResults() {
  currentNetworkDiagnosisReport = null;
  networkDiagnosisResults.hidden = true;
  networkDiagnosisTarget.textContent = "";
  networkDiagnosisSummaryTitle.textContent = "等待诊断";
  networkDiagnosisSummaryMessage.textContent = "";
  networkDiagnosisRecommendations.replaceChildren();
  networkDiagnosisStageGrid.replaceChildren();
  networkDiagnosisDnsResults.replaceChildren();
  networkDiagnosisComparisonResults.replaceChildren();
  networkDiagnosisServiceResults.replaceChildren();
  networkDiagnosisHttpResults.replaceChildren();
  networkDiagnosisCopyStatus.textContent = "";
}

function getNetworkDiagnosisTone(status) {
  if (status === "success") {
    return "success";
  }

  if (
    status === "failed" ||
    status === "timeout"
  ) {
    return "error";
  }

  return "warning";
}

function createNetworkDiagnosisResultCard(values) {
  const tone = getNetworkDiagnosisTone(values.status);
  const card = document.createElement("article");
  card.className = "network-diagnosis-result-card is-" + tone;

  const head = document.createElement("header");
  head.className = "network-diagnosis-result-head";

  const title = document.createElement("strong");
  title.textContent = values.title;

  const badge = document.createElement("span");
  badge.className = "network-diagnosis-result-badge";
  badge.textContent = values.badge;
  head.append(title, badge);

  const meta = document.createElement("div");
  meta.className = "network-diagnosis-result-meta";
  values.meta.forEach(function (line) {
    const text = document.createElement("span");
    text.textContent = line;
    meta.append(text);
  });

  card.append(head, meta);
  return card;
}

function appendNetworkDiagnosisEmpty(container, message) {
  const empty = document.createElement("p");
  empty.className = "network-diagnosis-empty";
  empty.textContent = message;
  container.append(empty);
}

function renderNetworkDiagnosisStageCards(report) {
  networkDiagnosisStageGrid.replaceChildren();

  Object.keys(NETWORK_DIAGNOSIS_STAGE_LABELS).forEach(function (stage) {
    const timing = report.stageTimings[stage] || {
      status: "running",
      durationMs: 0,
    };
    const card = document.createElement("article");
    card.className = "network-diagnosis-stage";

    const title = document.createElement("strong");
    title.textContent = NETWORK_DIAGNOSIS_STAGE_LABELS[stage];

    const status = document.createElement("span");
    status.textContent =
      NetworkDiagnosis.formatStageStatus(timing.status) +
      " · " +
      Math.max(0, Math.round(timing.durationMs || 0)) +
      " ms";

    card.append(title, status);
    networkDiagnosisStageGrid.append(card);
  });
}

function renderNetworkDiagnosisDns(items) {
  networkDiagnosisDnsResults.replaceChildren();

  if (items.length === 0) {
    appendNetworkDiagnosisEmpty(
      networkDiagnosisDnsResults,
      "尚未取得 DNS 基础解析结果。"
    );
    return;
  }

  items.forEach(function (item) {
    const meta = [
      "服务：" + item.provider,
      "耗时：" + formatDnsDuration(item.durationMs),
    ];

    if (typeof item.dnsStatus === "number") {
      meta.push("RCODE：" + formatDnsStatus(item.dnsStatus));
    }

    if (item.error && item.error.message) {
      meta.push("说明：" + item.error.message);
    }

    item.answers.forEach(function (answer) {
      meta.push(
        answer.type + " · " + answer.data + " · TTL " + answer.ttl
      );
    });

    networkDiagnosisDnsResults.append(
      createNetworkDiagnosisResultCard({
        title: item.recordType,
        badge: getDnsOutcomeLabel(item.kind),
        status: item.kind,
        meta,
      })
    );
  });
}

function renderNetworkDiagnosisComparison(items) {
  networkDiagnosisComparisonResults.replaceChildren();

  if (items.length === 0) {
    appendNetworkDiagnosisEmpty(
      networkDiagnosisComparisonResults,
      "尚未取得多服务器对比结果。"
    );
    return;
  }

  items.forEach(function (item) {
    const meta = [
      "耗时：" + formatDnsDuration(item.durationMs),
      typeof item.dnsStatus === "number"
        ? "RCODE：" + formatDnsStatus(item.dnsStatus)
        : "RCODE：未取得",
    ];

    if (item.error && item.error.message) {
      meta.push("说明：" + item.error.message);
    }

    (item.answers || []).forEach(function (answer) {
      meta.push(answer.type + " · " + answer.data);
    });

    networkDiagnosisComparisonResults.append(
      createNetworkDiagnosisResultCard({
        title: item.provider,
        badge: getDnsOutcomeLabel(item.kind),
        status: item.kind,
        meta,
      })
    );
  });
}

function renderNetworkDiagnosisServices(items) {
  networkDiagnosisServiceResults.replaceChildren();

  if (items.length === 0) {
    appendNetworkDiagnosisEmpty(
      networkDiagnosisServiceResults,
      "尚未取得 DNS 服务连接诊断结果。"
    );
    return;
  }

  items.forEach(function (item) {
    const meta = [
      "耗时：" + formatDnsDuration(item.durationMs),
      "HTTP：" + (item.httpStatus === null ? "未取得" : item.httpStatus),
      "DNS：" +
        (item.dnsStatus === null
          ? "未取得"
          : item.dnsStatus + " (" + item.dnsStatusName + ")"),
    ];

    if (item.errorDetail) {
      meta.push("说明：" + item.errorDetail);
    }

    networkDiagnosisServiceResults.append(
      createNetworkDiagnosisResultCard({
        title: item.provider,
        badge: DnsDiagnostics.getDiagnosticLabel(item.category),
        status: item.category,
        meta,
      })
    );
  });
}

function renderNetworkDiagnosisHttp(items) {
  networkDiagnosisHttpResults.replaceChildren();

  if (items.length === 0) {
    appendNetworkDiagnosisEmpty(
      networkDiagnosisHttpResults,
      "尚未取得 HTTP / HTTPS 检测结果。"
    );
    return;
  }

  items.forEach(function (item) {
    const meta = [
      "耗时：" + formatDnsDuration(item.durationMs),
      "HTTP：" + (item.httpStatus === null ? "未取得" : item.httpStatus),
      "方法：" +
        (item.requestMethod || "未发出") +
        (item.fallbackUsed ? "（HEAD 已降级）" : ""),
      "重定向：" + (item.redirected ? "是" : "否"),
      "最终网址：" + (item.finalUrl || "未取得"),
    ];

    if (item.errorDetail) {
      meta.push("说明：" + item.errorDetail);
    }

    networkDiagnosisHttpResults.append(
      createNetworkDiagnosisResultCard({
        title: item.safeUrl,
        badge: HttpCheck.getResultLabel(item.category),
        status: item.category,
        meta,
      })
    );
  });
}

function renderNetworkDiagnosis(report) {
  currentNetworkDiagnosisReport = report;
  const summaryStatus = report.summary.status;
  const tone = getNetworkDiagnosisTone(summaryStatus);

  networkDiagnosisResults.hidden = false;
  networkDiagnosisTarget.textContent =
    "诊断目标：" +
    report.target +
    " · 编号 " +
    report.diagnosisId +
    " · 总耗时 " +
    Math.max(0, Math.round(report.totalDurationMs || 0)) +
    " ms";
  networkDiagnosisSummary.classList.remove(
    "is-success",
    "is-warning",
    "is-partial-success",
    "is-error",
    "is-failed",
    "is-timeout"
  );
  networkDiagnosisSummary.classList.add(
    summaryStatus === "partial-success"
      ? "is-partial-success"
      : "is-" + tone
  );
  networkDiagnosisSummaryTitle.textContent = report.summary.title;
  networkDiagnosisSummaryMessage.textContent = report.summary.message;
  networkDiagnosisRecommendations.replaceChildren();
  report.summary.recommendations.forEach(function (recommendation) {
    const item = document.createElement("li");
    item.textContent = recommendation;
    networkDiagnosisRecommendations.append(item);
  });

  renderNetworkDiagnosisStageCards(report);
  renderNetworkDiagnosisDns(report.dnsResults);
  renderNetworkDiagnosisComparison(report.dnsComparison);
  renderNetworkDiagnosisServices(report.dnsDiagnostics);
  renderNetworkDiagnosisHttp(report.httpResults);
}

function updateNetworkDiagnosisProgress(report) {
  const stages = Object.keys(NETWORK_DIAGNOSIS_STAGE_LABELS);
  const completed = stages.filter(function (stage) {
    const timing = report.stageTimings[stage];
    return timing && timing.status !== "running";
  });
  const running = stages.find(function (stage) {
    const timing = report.stageTimings[stage];
    return !timing || timing.status === "running";
  });

  networkDiagnosisProgressTitle.textContent =
    report.status === "running"
      ? "正在执行综合诊断"
      : report.summary.title;
  networkDiagnosisProgress.textContent =
    completed.length +
    "/4 阶段完成" +
    (running ? "，当前：" + NETWORK_DIAGNOSIS_STAGE_LABELS[running] : "。");
}

function copyNetworkDiagnosisReport() {
  const text = currentNetworkDiagnosisReport
    ? NetworkDiagnosis.buildCopyText(currentNetworkDiagnosisReport)
    : "";

  return copyTextToClipboard({
    text,
    button: copyNetworkDiagnosisButton,
    statusElement: networkDiagnosisCopyStatus,
    successMessage: "综合诊断报告已复制到剪贴板。",
    failureMessage: "复制失败，请稍后重试。",
    failureLog: "复制综合诊断报告失败",
    defaultLabel: "复制诊断报告",
  });
}

function exportNetworkDiagnosisJson() {
  if (!currentNetworkDiagnosisReport) {
    return;
  }

  const report = NetworkDiagnosis.buildJsonReport(
    currentNetworkDiagnosisReport
  );
  const blob = new Blob([JSON.stringify(report, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = NetworkDiagnosis.buildExportFileName(report);
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(function () {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
}

async function startNetworkDiagnosis(event) {
  event.preventDefault();
  const normalized = NetworkDiagnosis.normalizeTarget(
    networkDiagnosisDomain.value
  );

  if (!normalized.valid) {
    showNetworkDiagnosisError(normalized.error);
    return;
  }

  clearNetworkDiagnosisError();
  networkDiagnosisDomain.value = normalized.target;
  clearNetworkDiagnosisResults();
  networkDiagnosisLoading.hidden = false;
  networkDiagnosisProgressTitle.textContent = "正在执行综合诊断";
  networkDiagnosisProgress.textContent = "正在启动各检查阶段。";
  setNetworkDiagnosisRunning(true);
  const runId = ++networkDiagnosisRunId;

  try {
    const session = NetworkDiagnosis.startDiagnosis({
      target: normalized.target,
      onUpdate: function (update) {
        if (runId !== networkDiagnosisRunId) {
          return;
        }
        updateNetworkDiagnosisProgress(update.diagnosis);
        renderNetworkDiagnosis(update.diagnosis);
      },
    });
    currentNetworkDiagnosisSession = session;
    const report = await session.promise;

    if (runId !== networkDiagnosisRunId) {
      return;
    }

    renderNetworkDiagnosis(report);
    if (report.status === "canceled") {
      networkDiagnosisProgressTitle.textContent = "综合诊断已取消";
      networkDiagnosisProgress.textContent =
        "已保留取消前取得的部分结果。";
    } else {
      networkDiagnosisLoading.hidden = true;
    }
  } catch (error) {
    if (runId === networkDiagnosisRunId) {
      networkDiagnosisLoading.hidden = true;
      showNetworkDiagnosisError("综合诊断暂时无法执行，请稍后重试。");
    }
  } finally {
    if (runId === networkDiagnosisRunId) {
      currentNetworkDiagnosisSession = null;
      setNetworkDiagnosisRunning(false);
    }
  }
}

function cancelNetworkDiagnosis() {
  if (currentNetworkDiagnosisSession) {
    networkDiagnosisProgressTitle.textContent = "正在取消综合诊断";
    networkDiagnosisProgress.textContent = "正在停止尚未完成的请求。";
    networkDiagnosisCancelButton.disabled = true;
    currentNetworkDiagnosisSession.cancel();
  }
}

networkDiagnosisForm.addEventListener("submit", startNetworkDiagnosis);
networkDiagnosisDomain.addEventListener("input", clearNetworkDiagnosisError);
networkDiagnosisCancelButton.addEventListener("click", cancelNetworkDiagnosis);
copyNetworkDiagnosisButton.addEventListener(
  "click",
  copyNetworkDiagnosisReport
);
exportNetworkDiagnosisButton.addEventListener(
  "click",
  exportNetworkDiagnosisJson
);
window.addEventListener("pagehide", function () {
  if (currentNetworkDiagnosisSession) {
    currentNetworkDiagnosisSession.cancel();
  }
});

function setMonitorStorageMessage(message, tone) {
  monitorStorageMessage.textContent = message;
  monitorStorageMessage.classList.remove("is-error", "is-warning");
  if (tone === "error") {
    monitorStorageMessage.classList.add("is-error");
  } else if (tone === "warning") {
    monitorStorageMessage.classList.add("is-warning");
  }
}

function showMonitorTargetError(message) {
  monitorTargetError.textContent = message;
  monitorTargetError.hidden = false;
  monitorTargetName.setAttribute("aria-invalid", "true");
  monitorTargetUrl.setAttribute("aria-invalid", "true");
}

function clearMonitorTargetError() {
  monitorTargetError.hidden = true;
  monitorTargetError.textContent = "";
  monitorTargetName.removeAttribute("aria-invalid");
  monitorTargetUrl.removeAttribute("aria-invalid");
}

function getCurrentMonitorState() {
  return currentMonitorSession
    ? currentMonitorSession.getState()
    : {
        status: "idle",
        pauseReason: null,
        intervalMs: Number(monitorInterval.value),
        sampleCount: 0,
      };
}

function formatMonitorTime(value) {
  if (!value) {
    return "尚未采样";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "时间未知";
  }

  return date.toLocaleString("zh-CN", { hour12: false });
}

function formatMonitorMetric(value, suffix) {
  if (value === null || value === undefined) {
    return "--";
  }
  return String(value) + (suffix || "");
}

function getLatestMonitorSample(samples) {
  let latest = null;

  samples.forEach(function (sample) {
    const time = Date.parse(sample.sampledAt || sample.completedAt || "");
    const latestTime = latest
      ? Date.parse(latest.sampledAt || latest.completedAt || "")
      : -Infinity;
    if (!latest || (!Number.isNaN(time) && time >= latestTime)) {
      latest = sample;
    }
  });

  return latest;
}

function getDisplayedMonitorSamples() {
  return currentMonitorSession
    ? currentMonitorSession.getSamples()
    : monitorRecentSamples.slice();
}

function setMonitorSaveState(state, text) {
  monitorSaveState.classList.remove(
    "is-saving",
    "is-saved",
    "is-failed",
    "is-pending"
  );
  if (state) {
    monitorSaveState.classList.add("is-" + state);
  }
  monitorSaveStateText.textContent = text;
}

function hasMonitorWriteFailure() {
  return monitorWriteFailed || monitorSessionWriteFailed;
}

function setMonitorSavedState(text) {
  if (hasMonitorWriteFailure()) {
    setMonitorSaveState("failed", "仍有写入失败 · " + text);
  } else {
    setMonitorSaveState("saved", text);
  }
}

function formatDateTimeInput(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function getMonitorHistoryRange(preset) {
  const end = Date.now();

  if (preset === "all") {
    return { startTime: null, endTime: null };
  }
  if (preset === "custom") {
    const startDate = new Date(monitorHistoryStart.value);
    const endDate = new Date(monitorHistoryEnd.value);
    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      startDate.getTime() > endDate.getTime()
    ) {
      throw new RangeError("自定义历史时间范围无效。");
    }
    return {
      startTime: startDate.toISOString(),
      endTime: endDate.toISOString(),
    };
  }

  const duration =
    preset === "1h"
      ? 60 * 60 * 1000
      : preset === "7d"
        ? 7 * 24 * 60 * 60 * 1000
        : 24 * 60 * 60 * 1000;
  return {
    startTime: new Date(end - duration).toISOString(),
    endTime: new Date(end).toISOString(),
  };
}

function getMonitorHistoryFilter() {
  const range = getMonitorHistoryRange(monitorHistoryPreset.value);
  return {
    targetId: monitorHistoryTarget.value || null,
    startTime: range.startTime,
    endTime: range.endTime,
    preset: monitorHistoryPreset.value,
  };
}

function isMonitorHistoryFilterCurrent() {
  if (
    monitorHistoryFilterDirty ||
    !monitorAppliedHistoryFilter ||
    !monitorHistoryHasQueried
  ) {
    return false;
  }

  try {
    const current = getMonitorHistoryFilter();
    if (
      current.targetId !== monitorAppliedHistoryFilter.targetId ||
      current.preset !== monitorAppliedHistoryFilter.preset
    ) {
      return false;
    }
    if (current.preset === "custom") {
      return (
        current.startTime === monitorAppliedHistoryFilter.startTime &&
        current.endTime === monitorAppliedHistoryFilter.endTime
      );
    }
    return true;
  } catch (error) {
    return false;
  }
}

function invalidateMonitorHistoryActions() {
  monitorHistoryFilterDirty = true;
  monitorHistoryQueryId += 1;
  monitorDeleteTargetHistoryButton.disabled = true;
  monitorExportFilteredButton.disabled = true;
  if (monitorHistoryHasQueried) {
    monitorHistorySummary.textContent =
      "筛选条件已更改，请重新查询后再删除或导出当前结果。";
  }
}

async function loadAllMonitorSamples(filter, maxRecords) {
  const samples = [];
  const skipped = [];
  let offset = 0;
  let afterCursor = null;
  let hasMore = true;
  const limit = 1000;
  const maximum = maxRecords || 50000;

  while (hasMore && samples.length < maximum) {
    const page = await monitorStorage.getSamplesPage({
      targetId: filter.targetId,
      startTime: filter.startTime,
      endTime: filter.endTime,
      limit: Math.min(limit, maximum - samples.length),
      afterCursor: afterCursor,
      offset: offset,
      descending: true,
    });
    samples.push(...page.items);
    skipped.push(...page.skipped);
    hasMore = page.nextCursor !== null;
    afterCursor = page.nextCursor;
    offset = page.nextOffset === null ? samples.length : page.nextOffset;
  }

  return {
    samples,
    skipped,
    truncated: hasMore || samples.length >= maximum,
  };
}

function getMonitorKnownTargets() {
  const map = new Map();
  monitorTargets.forEach(function (target) {
    map.set(target.id, target);
  });
  monitorHistorySamples.forEach(function (sample) {
    if (!map.has(sample.targetId)) {
      map.set(sample.targetId, {
        id: sample.targetId,
        name: sample.targetName,
        safeUrl: sample.safeUrl,
      });
    }
  });
  return Array.from(map.values());
}

function fillMonitorTargetSelect(select, includeAll) {
  const previous = select.value;
  select.replaceChildren();

  if (includeAll) {
    const all = document.createElement("option");
    all.value = "";
    all.textContent = "全部目标";
    select.append(all);
  }

  getMonitorKnownTargets().forEach(function (target) {
    const option = document.createElement("option");
    option.value = target.id;
    option.textContent = target.name;
    select.append(option);
  });

  if (
    previous &&
    Array.from(select.options).some(function (option) {
      return option.value === previous;
    })
  ) {
    select.value = previous;
  } else if (!includeAll && select.options.length > 0) {
    select.value = select.options[0].value;
  }
}

function renderMonitorChartTargetChoices() {
  const available = getMonitorKnownTargets().slice(0, 10);
  const validIds = new Set(
    available.map(function (target) {
      return target.id;
    })
  );
  monitorChartTargetIds = monitorChartTargetIds.filter(function (id) {
    return validIds.has(id);
  });

  if (monitorChartTargetIds.length === 0) {
    monitorChartTargetIds = available.slice(0, 5).map(function (target) {
      return target.id;
    });
  }

  monitorChartTargetList.replaceChildren();
  if (available.length === 0) {
    const empty = document.createElement("span");
    empty.textContent = "暂无可用于图表的目标。";
    monitorChartTargetList.append(empty);
    return;
  }

  available.forEach(function (target) {
    const label = document.createElement("label");
    label.className = "monitor-chart-target-option";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = target.id;
    checkbox.checked = monitorChartTargetIds.indexOf(target.id) >= 0;
    const text = document.createElement("span");
    text.textContent = target.name;
    label.append(checkbox, text);
    monitorChartTargetList.append(label);
  });
}

function syncMonitorSelectors() {
  fillMonitorTargetSelect(monitorHistoryTarget, true);
  fillMonitorTargetSelect(monitorCompareTarget, false);
  renderMonitorChartTargetChoices();
}

function formatMonitorCategory(category) {
  if (category === "idle") {
    return "等待采样";
  }
  return HttpCheck.getResultLabel(category);
}

function createMonitorHistoryItem(sampleValue) {
  const item = document.createElement("article");
  item.className = "monitor-history-item";

  const target = document.createElement("strong");
  target.textContent = sampleValue.targetName;

  const time = document.createElement("span");
  time.textContent = "采样：" + formatMonitorTime(sampleValue.sampledAt);

  const result = document.createElement("span");
  result.textContent =
    "耗时：" +
    Math.max(0, Math.round(sampleValue.durationMs)) +
    " ms · HTTP：" +
    (typeof sampleValue.httpStatus === "number"
      ? sampleValue.httpStatus
      : "未取得") +
    " · " +
    formatMonitorCategory(sampleValue.category);

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "secondary-button monitor-target-danger";
  deleteButton.dataset.deleteMonitorSample = sampleValue.id;
  deleteButton.textContent = "删除";
  deleteButton.disabled = monitorActionPending;

  item.append(target, time, result, deleteButton);
  return item;
}

function renderMonitorHistoryList() {
  monitorHistoryList.replaceChildren();
  const visible = monitorHistorySamples.slice(0, monitorHistoryVisibleCount);

  if (visible.length === 0) {
    const empty = document.createElement("p");
    empty.className = "monitor-empty";
    empty.textContent = "当前筛选条件下没有历史记录。";
    monitorHistoryList.append(empty);
  } else {
    visible.forEach(function (sampleValue) {
      monitorHistoryList.append(createMonitorHistoryItem(sampleValue));
    });
  }

  monitorHistoryLoadMore.hidden =
    monitorHistoryVisibleCount >= monitorHistorySamples.length;
}

function getSelectedMonitorChartTargets() {
  return getMonitorKnownTargets().filter(function (target) {
    return monitorChartTargetIds.indexOf(target.id) >= 0;
  });
}

function renderMonitorCharts() {
  if (typeof NetworkMonitorChart === "undefined") {
    return;
  }

  const targets = getSelectedMonitorChartTargets();
  if (monitorChartTargetIds.length > NetworkMonitorChart.MAX_SERIES) {
    setMonitorStorageMessage(
      "图表最多同时显示 5 个目标，请取消多余选择。",
      "error"
    );
    return;
  }

  const filter =
    monitorAppliedHistoryFilter || getMonitorHistoryFilter();
  const durationModel = NetworkMonitorChart.computeDurationTrend({
    samples: monitorHistorySamples,
    targets,
    startTime: filter.startTime,
    endTime: filter.endTime,
    monitorCore: NetworkMonitor,
  });
  const successModel = NetworkMonitorChart.computeSuccessTrend({
    samples: monitorHistorySamples,
    targets,
    startTime: filter.startTime,
    endTime: filter.endTime,
    monitorCore: NetworkMonitor,
  });
  const compact = window.matchMedia("(max-width: 600px)").matches;

  NetworkMonitorChart.renderSvgChart(
    monitorDurationChart,
    durationModel,
    {
      compact: compact,
      description:
        "所选历史时间范围内，各目标浏览器 Fetch 响应头耗时。",
    }
  );
  NetworkMonitorChart.renderSvgChart(
    monitorSuccessChart,
    successModel,
    {
      compact: compact,
      description:
        "所选历史时间范围内，仅 category=success 的记录计为成功。",
    }
  );

  monitorDurationChartSummary.textContent = durationModel.empty
    ? "当前筛选范围没有可读取的 HTTP 响应耗时。"
    : "平均 " +
      formatMonitorMetric(durationModel.averageDurationMs, " ms") +
      " · P95 " +
      formatMonitorMetric(durationModel.p95DurationMs, " ms");
  monitorDurationChartNote.textContent =
    durationModel.aggregatePointCount > 0
      ? "为控制图表密度，显示 " +
        durationModel.aggregatePointCount +
        " 个时间聚合点；IndexedDB 原始样本未修改。"
      : "图表展示原始采样点。";
  monitorSuccessChartSummary.textContent =
    successModel.empty
      ? "当前筛选范围没有有效成功率样本。"
      : "有效样本 " +
        successModel.sampleCount +
        " 条" +
        (successModel.lowSampleWarning
          ? "，样本过少，不建议据此判断稳定性。"
          : "。");
  monitorSuccessChartNote.textContent =
    successModel.aggregatePointCount > 0
      ? "成功率按时间桶聚合，聚合点同时保留样本数；取消请求未计入。"
      : "每个采样点显示对应成功率；取消请求未计入。";
}

function updateMonitorHistorySummary(filter, skippedCount, truncated) {
  const rangeText =
    filter.preset === "all"
      ? "全部历史"
      : (filter.startTime ? formatMonitorTime(filter.startTime) : "最早") +
        " 至 " +
        (filter.endTime ? formatMonitorTime(filter.endTime) : "现在");
  monitorHistorySummary.textContent =
    "记录数量：" +
    monitorHistorySamples.length +
    " · 范围：" +
    rangeText +
    (skippedCount > 0 ? " · 已跳过 " + skippedCount + " 条损坏记录" : "") +
    (truncated ? " · 已达到 50,000 条查询上限" : "");
}

async function runMonitorHistoryQuery(forceWhileBusy) {
  if (!monitorStorageReady || (monitorActionPending && !forceWhileBusy)) {
    return;
  }

  let filter;
  try {
    filter = getMonitorHistoryFilter();
  } catch (error) {
    monitorHistorySummary.textContent = "历史时间范围无效。";
    return;
  }
  // “全部历史”也会固定查询结束时间，避免分页期间新样本改变页偏移。
  if (!filter.endTime) {
    filter.endTime = new Date().toISOString();
  }

  const queryId = ++monitorHistoryQueryId;
  monitorAppliedHistoryFilter = { ...filter };
  monitorHistorySummary.textContent = "正在通过 IndexedDB 索引查询历史...";
  monitorDeleteTargetHistoryButton.disabled =
    !filter.targetId || !isMonitorHistoryFilterCurrent();
  monitorExportFilteredButton.disabled = true;

  try {
    const result = await loadAllMonitorSamples(filter);
    if (queryId !== monitorHistoryQueryId) {
      return;
    }

    monitorHistorySamples = result.samples;
    monitorHistoryVisibleCount = Math.min(100, result.samples.length);
    monitorHistoryHasQueried = true;
    monitorAppliedHistoryFilter.truncated = result.truncated;
    syncMonitorSelectors();
    monitorHistoryFilterDirty = false;
    updateMonitorHistorySummary(
      filter,
      result.skipped.length,
      result.truncated
    );
    monitorDeleteTargetHistoryButton.disabled =
      !filter.targetId || !isMonitorHistoryFilterCurrent();
    monitorExportFilteredButton.disabled =
      result.samples.length === 0 || !isMonitorHistoryFilterCurrent();
    renderMonitorHistoryList();
    renderMonitorCharts();
  } catch (error) {
    if (queryId !== monitorHistoryQueryId) {
      return;
    }
    monitorHistorySamples = [];
    monitorHistoryVisibleCount = 0;
    monitorHistoryHasQueried = true;
    monitorHistoryFilterDirty = true;
    monitorHistorySummary.textContent =
      "历史查询失败，请检查浏览器存储权限或数据库状态。";
    monitorExportFilteredButton.disabled = true;
    renderMonitorHistoryList();
    renderMonitorCharts();
  }
}

function setMonitorView(view) {
  monitorCurrentView = view;
  monitorViewButtons.forEach(function (button) {
    const active = button.dataset.monitorViewButton === view;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  monitorViewPanels.forEach(function (panel) {
    panel.hidden = panel.dataset.monitorView !== view;
  });

  if (view === "history" && !monitorHistoryHasQueried) {
    void runMonitorHistoryQuery();
  }
}

async function deleteMonitorSample(sampleId) {
  if (monitorActionPending) {
    return;
  }
  if (!window.confirm("删除这一条历史样本？此操作不可撤销。")) {
    return;
  }

  monitorActionPending = true;
  renderMonitorControls();
  try {
    await monitorStorage.deleteSample(sampleId);
    setMonitorStorageMessage("单条历史样本已删除。", "warning");
    await runMonitorHistoryQuery(true);
  } catch (error) {
    setMonitorStorageMessage("单条历史删除失败。", "error");
  } finally {
    monitorActionPending = false;
    renderMonitorControls();
  }
}

async function deleteSelectedTargetHistory() {
  if (
    monitorActionPending ||
    !monitorAppliedHistoryFilter ||
    !isMonitorHistoryFilterCurrent()
  ) {
    setMonitorStorageMessage(
      "筛选条件已更改，请先重新查询历史。",
      "warning"
    );
    return;
  }
  const targetId = monitorAppliedHistoryFilter.targetId;
  if (!targetId) {
    return;
  }
  const target = getMonitorKnownTargets().find(function (item) {
    return item.id === targetId;
  });
  const label = target ? target.name : targetId;
  if (!window.confirm("删除目标“" + label + "”的全部历史？目标配置会保留。")) {
    return;
  }

  monitorActionPending = true;
  renderMonitorControls();
  try {
    const result = await monitorStorage.deleteSamplesByTarget(targetId);
    setMonitorStorageMessage(
      "已删除该目标的 " + result.deletedCount + " 条历史；目标配置保留。",
      "warning"
    );
    await runMonitorHistoryQuery(true);
  } catch (error) {
    setMonitorStorageMessage("目标历史删除失败。", "error");
  } finally {
    monitorActionPending = false;
    renderMonitorControls();
  }
}

function downloadMonitorJson(payload, fileName) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = fileName;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(function () {
    URL.revokeObjectURL(objectUrl);
  }, 0);
}

async function exportMonitorHistory(mode) {
  if (!monitorStorageReady || monitorActionPending) {
    return;
  }

  let filter = { targetId: null, startTime: null, endTime: null, preset: "all" };
  let samples = [];
  const exportMode = mode;

  try {
    if (mode === "filtered") {
      if (!monitorAppliedHistoryFilter || !isMonitorHistoryFilterCurrent()) {
        setMonitorStorageMessage(
          "筛选条件已更改，请先重新查询再导出当前结果。",
          "warning"
        );
        return;
      }
      filter = { ...monitorAppliedHistoryFilter };
      samples = monitorHistorySamples.slice();
    } else {
      const stats = await monitorStorage.getStorageStats();
      if (stats.sampleCount === 0) {
        setMonitorStorageMessage("没有可导出的历史数据。", "warning");
        return;
      }
      const result = await loadAllMonitorSamples(filter);
      samples = result.samples;
      filter.truncated = result.truncated;
    }

    if (samples.length === 0) {
      setMonitorStorageMessage("当前筛选结果为空，没有生成 JSON 文件。", "warning");
      return;
    }
    if (
      !window.confirm(
        "预计导出 " +
          samples.length +
          " 条采样记录" +
          (filter.truncated ? "（已达到 50,000 条上限）" : "") +
          "。JSON 只会在本地生成，是否继续？"
      )
    ) {
      return;
    }

    const [targetsResult, sessionsResult] = await Promise.all([
      monitorStorage.getTargets(),
      monitorStorage.getSessions(),
    ]);
    const sampleTargetIds = new Set(
      samples.map(function (sampleValue) {
        return sampleValue.targetId;
      })
    );
    const sampleSessionIds = new Set(
      samples.map(function (sampleValue) {
        return sampleValue.sessionId;
      })
    );
    const exportTargets =
      exportMode === "all"
        ? targetsResult.items
        : targetsResult.items.filter(function (target) {
            return sampleTargetIds.has(target.id);
          });
    const exportSessions =
      exportMode === "all"
        ? sessionsResult.items
        : sessionsResult.items.filter(function (sessionValue) {
            return sampleSessionIds.has(sessionValue.id);
          });
    const exportedAt = Date.now();
    const payload = NetworkMonitorAnalysis.buildExportPayload({
      targets: exportTargets,
      sessions: exportSessions,
      samples,
      filters: filter,
      now: function () {
        return exportedAt;
      },
      monitorCore: NetworkMonitor,
    });
    downloadMonitorJson(
      payload,
      NetworkMonitorAnalysis.buildExportFileName(exportedAt)
    );
    setMonitorStorageMessage(
      "已生成含 " + samples.length + " 条采样记录的本地 JSON 文件。"
    );
  } catch (error) {
    setMonitorStorageMessage("JSON 导出失败，未生成文件。", "error");
  }
}

function renderMonitorComparison(result) {
  monitorCompareResults.replaceChildren();
  const labels = {
    sampleCount: "样本数量",
    averageDurationMs: "平均请求耗时",
    p95DurationMs: "P95",
    minDurationMs: "最小耗时",
    maxDurationMs: "最大耗时",
    successRate: "成功率",
    failureRate: "失败率",
    timeoutCount: "超时次数",
  };
  const units = {
    averageDurationMs: " ms",
    p95DurationMs: " ms",
    minDurationMs: " ms",
    maxDurationMs: " ms",
    successRate: "%",
    failureRate: "%",
  };

  const header = document.createElement("div");
  header.className = "monitor-compare-row is-header";
  ["指标", "基准时间段", "对比时间段", "绝对变化", "百分比变化"].forEach(
    function (text) {
      const item = document.createElement("span");
      item.textContent = text;
      header.append(item);
    }
  );
  monitorCompareResults.append(header);

  Object.keys(labels).forEach(function (field) {
    const baselineValue = result.baseline.statistics[field];
    const currentValue = result.current.statistics[field];
    const change = result.changes[field];
    const row = document.createElement("div");
    row.className = "monitor-compare-row";
    const suffix = units[field] || "";
    const values = [
      labels[field],
      formatMonitorMetric(baselineValue, suffix),
      formatMonitorMetric(currentValue, suffix),
      formatMonitorMetric(change.absolute, suffix),
      change.percentUnavailable || change.percent === null
        ? "无法计算（基准为空或 0）"
        : (change.percent > 0 ? "+" : "") + change.percent + "%",
    ];
    values.forEach(function (value) {
      const item = document.createElement("span");
      item.textContent = value;
      row.append(item);
    });
    monitorCompareResults.append(row);
  });
}

async function runMonitorComparison(event) {
  event.preventDefault();

  if (monitorActionPending) {
    return;
  }

  const targetId = monitorCompareTarget.value;
  const baselineStart = new Date(monitorBaselineStart.value);
  const baselineEnd = new Date(monitorBaselineEnd.value);
  const currentStart = new Date(monitorCurrentStart.value);
  const currentEnd = new Date(monitorCurrentEnd.value);

  if (
    !targetId ||
    [baselineStart, baselineEnd, currentStart, currentEnd].some(function (
      date
    ) {
      return Number.isNaN(date.getTime());
    }) ||
    baselineStart > baselineEnd ||
    currentStart > currentEnd
  ) {
    monitorCompareStatus.textContent = "请选择同一个目标和两个有效时间段。";
    monitorCompareStatus.classList.add("is-error");
    return;
  }

  monitorActionPending = true;
  const queryId = ++monitorCompareQueryId;
  monitorCompareStatus.classList.remove("is-error");
  monitorCompareStatus.textContent = "正在分批查询两个时间段...";
  renderMonitorControls();

  try {
    const [baselineResult, currentResult] = await Promise.all([
      loadAllMonitorSamples({
        targetId,
        startTime: baselineStart.toISOString(),
        endTime: baselineEnd.toISOString(),
      }),
      loadAllMonitorSamples({
        targetId,
        startTime: currentStart.toISOString(),
        endTime: currentEnd.toISOString(),
      }),
    ]);
    if (queryId !== monitorCompareQueryId) {
      return;
    }
    const truncated =
      baselineResult.truncated === true || currentResult.truncated === true;
    const comparison = NetworkMonitorAnalysis.comparePeriods({
      targetId,
      baselineSamples: baselineResult.samples,
      currentSamples: currentResult.samples,
      baselineStartTime: baselineStart.toISOString(),
      baselineEndTime: baselineEnd.toISOString(),
      currentStartTime: currentStart.toISOString(),
      currentEndTime: currentEnd.toISOString(),
      monitorCore: NetworkMonitor,
    });
    renderMonitorComparison(comparison);
    monitorCompareStatus.textContent =
      (comparison.empty
        ? "至少一个时间段没有有效样本，部分变化无法计算。"
        : "两个时间段使用相同目标和统计口径完成对比。") +
      (truncated
        ? " 至少一个时间段达到 50,000 条上限，对比结果不完整。"
        : "");
  } catch (error) {
    if (queryId !== monitorCompareQueryId) {
      return;
    }
    monitorCompareResults.replaceChildren();
    monitorCompareStatus.textContent = "时间段对比查询失败。";
    monitorCompareStatus.classList.add("is-error");
  } finally {
    if (queryId === monitorCompareQueryId) {
      monitorActionPending = false;
      renderMonitorControls();
    }
  }
}

function renderMonitorStatistics(samples) {
  const stats = NetworkMonitor.calculateStatistics(samples);
  monitorStatCount.textContent = String(stats.sampleCount);
  monitorStatAverage.textContent = formatMonitorMetric(
    stats.averageDurationMs,
    " ms"
  );
  monitorStatMin.textContent = formatMonitorMetric(
    stats.minDurationMs,
    " ms"
  );
  monitorStatMax.textContent = formatMonitorMetric(
    stats.maxDurationMs,
    " ms"
  );
  monitorStatMedian.textContent = formatMonitorMetric(
    stats.medianDurationMs,
    " ms"
  );
  monitorStatP95.textContent = formatMonitorMetric(
    stats.p95DurationMs,
    " ms"
  );
  monitorStatSuccess.textContent = stats.successRate + "%";
  monitorStatFailure.textContent = stats.failureRate + "%";
  monitorStatTimeout.textContent = String(stats.timeoutCount);
  monitorStatStreak.textContent = String(stats.consecutiveFailures);
}

function getMonitorResultTone(category) {
  if (category === "success") {
    return "success";
  }
  if (category === "aborted") {
    return "warning";
  }
  return "error";
}

function createMonitorResultCard(target, targetSamples) {
  const latest = getLatestMonitorSample(targetSamples);
  const stats = NetworkMonitor.calculateStatistics(targetSamples);
  const category = latest ? latest.category : "idle";
  const tone =
    category === "idle" ? "warning" : getMonitorResultTone(category);
  const card = document.createElement("article");
  card.className = "monitor-target-result";

  const head = document.createElement("header");
  head.className = "monitor-target-result-head";

  const name = document.createElement("strong");
  name.textContent = target.name;

  const status = document.createElement("span");
  status.className = "monitor-target-result-status is-" + tone;
  status.textContent =
    category === "idle"
      ? "等待采样"
      : HttpCheck.getResultLabel(category);
  head.append(name, status);

  const url = document.createElement("p");
  url.className = "monitor-target-result-url";
  url.textContent = target.safeUrl;

  const details = document.createElement("div");
  details.className = "monitor-target-result-grid";
  const values = [
    "最近采样：" +
      formatMonitorTime(
        latest && (latest.sampledAt || latest.completedAt)
      ),
    "最近耗时：" +
      (latest ? Math.max(0, Math.round(latest.durationMs)) + " ms" : "--"),
    "HTTP 状态：" +
      (latest && typeof latest.httpStatus === "number"
        ? latest.httpStatus
        : "未取得"),
    "成功 / 失败：" + stats.successCount + " / " + stats.failureCount,
  ];

  values.forEach(function (value) {
    const item = document.createElement("span");
    item.textContent = value;
    details.append(item);
  });

  card.append(head, url, details);
  return card;
}

function renderMonitorTargetResults() {
  const samples = getDisplayedMonitorSamples();
  monitorTargetResults.replaceChildren();

  if (monitorTargets.length === 0) {
    const empty = document.createElement("p");
    empty.className = "monitor-empty";
    empty.textContent = "请先添加至少一个监测目标。";
    monitorTargetResults.append(empty);
  } else {
    monitorTargets.forEach(function (target) {
      const targetSamples = samples.filter(function (sample) {
        return sample.targetId === target.id;
      });
      monitorTargetResults.append(
        createMonitorResultCard(target, targetSamples)
      );
    });
  }

  renderMonitorStatistics(samples);
}

function canManageMonitorTargets() {
  const status = getCurrentMonitorState().status;
  return (
    monitorStorageReady &&
    !monitorActionPending &&
    status !== "running" &&
    status !== "paused"
  );
}

function renderMonitorTargetList() {
  monitorTargetList.replaceChildren();
  monitorTargetLimit.textContent = monitorTargets.length + " / 10";
  const managementDisabled = !canManageMonitorTargets();

  if (monitorTargets.length === 0) {
    const empty = document.createElement("p");
    empty.className = "monitor-empty";
    empty.textContent = "尚未添加目标。";
    monitorTargetList.append(empty);
    return;
  }

  monitorTargets.forEach(function (target) {
    const item = document.createElement("article");
    item.className = "monitor-target-item";

    const copy = document.createElement("div");
    copy.className = "monitor-target-copy";
    const name = document.createElement("strong");
    name.textContent = target.name;
    const url = document.createElement("span");
    url.textContent = target.safeUrl;
    copy.append(name, url);

    const actions = document.createElement("div");
    actions.className = "monitor-target-actions";
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "secondary-button";
    editButton.dataset.monitorAction = "edit";
    editButton.dataset.targetId = target.id;
    editButton.textContent = "编辑";
    editButton.disabled = managementDisabled;

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "secondary-button monitor-target-danger";
    deleteButton.dataset.monitorAction = "delete";
    deleteButton.dataset.targetId = target.id;
    deleteButton.textContent = "删除";
    deleteButton.disabled = managementDisabled;
    actions.append(editButton, deleteButton);

    item.append(copy, actions);
    monitorTargetList.append(item);
  });
}

function renderMonitorControls() {
  const state = getCurrentMonitorState();
  monitorRunState.classList.remove(
    "is-running",
    "is-paused",
    "is-stopped",
    "is-error"
  );

  let stateText = "未开始";
  if (monitorActionPending) {
    stateText = "处理中";
  } else if (state.status === "running") {
    stateText = "监测中";
    monitorRunState.classList.add("is-running");
  } else if (state.status === "paused") {
    stateText =
      state.pauseReason === "visibility" ? "页面隐藏，已暂停" : "已暂停";
    monitorRunState.classList.add("is-paused");
  } else if (state.status === "stopped") {
    stateText = "已停止";
    monitorRunState.classList.add("is-stopped");
  }
  monitorRunStateText.textContent = stateText;

  const active =
    state.status === "running" || state.status === "paused";
  const managementDisabled = !canManageMonitorTargets();
  [monitorTargetName, monitorTargetUrl, monitorSaveTargetButton].forEach(
    function (element) {
      element.disabled = managementDisabled;
    }
  );
  monitorCancelEditButton.disabled = managementDisabled;
  monitorInterval.disabled = active || monitorActionPending || !monitorStorageReady;

  monitorStartButton.disabled =
    !monitorStorageReady ||
    monitorActionPending ||
    active ||
    monitorTargets.length === 0;
  monitorPauseButton.disabled =
    !monitorStorageReady ||
    monitorActionPending ||
    state.status !== "running";
  monitorResumeButton.disabled =
    !monitorStorageReady ||
    monitorActionPending ||
    state.status !== "paused";
  monitorStopButton.disabled =
    !monitorStorageReady ||
    monitorActionPending ||
    !active;
  monitorClearHistoryButton.disabled =
    !monitorStorageReady ||
    monitorActionPending ||
    active;
  monitorHistoryQueryButton.disabled =
    !monitorStorageReady || monitorActionPending;
  monitorExportAllButton.disabled =
    !monitorStorageReady || monitorActionPending;
  monitorExportFilteredButton.disabled =
    !monitorStorageReady ||
    monitorActionPending ||
    monitorHistorySamples.length === 0 ||
    !isMonitorHistoryFilterCurrent();
  monitorDeleteTargetHistoryButton.disabled =
    !monitorStorageReady ||
    monitorActionPending ||
    !monitorHistoryTarget.value ||
    !isMonitorHistoryFilterCurrent();
  monitorHistoryLoadMore.disabled = monitorActionPending;
  Array.from(
    monitorChartTargetList.querySelectorAll('input[type="checkbox"]')
  ).forEach(function (checkbox) {
    checkbox.disabled = monitorActionPending;
  });
  monitorCompareTarget.disabled = !monitorStorageReady || monitorActionPending;
  [
    monitorBaselineStart,
    monitorBaselineEnd,
    monitorCurrentStart,
    monitorCurrentEnd,
  ].forEach(function (input) {
    input.disabled = !monitorStorageReady || monitorActionPending;
  });
  document.querySelector("#monitor-compare-button").disabled =
    !monitorStorageReady ||
    monitorActionPending ||
    monitorCompareTarget.options.length === 0;

  renderMonitorTargetList();
  renderMonitorTargetResults();
}

function resetMonitorTargetEditor() {
  monitorEditingTargetId = null;
  monitorTargetForm.reset();
  monitorSaveTargetLabel.textContent = "添加目标";
  monitorCancelEditButton.hidden = true;
  clearMonitorTargetError();
}

function editMonitorTarget(targetId) {
  const target = monitorTargets.find(function (item) {
    return item.id === targetId;
  });
  if (!target) {
    return;
  }

  monitorEditingTargetId = target.id;
  monitorTargetName.value = target.name;
  monitorTargetUrl.value = target.safeUrl;
  monitorSaveTargetLabel.textContent = "保存修改";
  monitorCancelEditButton.hidden = false;
  clearMonitorTargetError();
  monitorTargetName.focus();
}

async function saveMonitorTarget(event) {
  event.preventDefault();

  if (!canManageMonitorTargets()) {
    return;
  }

  const editingTarget = monitorTargets.find(function (target) {
    return target.id === monitorEditingTargetId;
  });
  const validation = NetworkMonitor.validateTarget({
    id: editingTarget ? editingTarget.id : undefined,
    name: monitorTargetName.value,
    url: monitorTargetUrl.value,
    createdAt: editingTarget ? editingTarget.createdAt : undefined,
  });

  if (!validation.valid) {
    showMonitorTargetError(validation.error);
    return;
  }

  const duplicate = monitorTargets.some(function (target) {
    return (
      target.id !== validation.target.id &&
      target.safeUrl === validation.target.safeUrl
    );
  });
  if (duplicate) {
    showMonitorTargetError("该监测地址已经存在。");
    return;
  }
  if (!editingTarget && monitorTargets.length >= NetworkMonitor.MAX_TARGETS) {
    showMonitorTargetError("最多只能添加 10 个监测目标。");
    return;
  }

  monitorActionPending = true;
  renderMonitorControls();

  try {
    const saved = await monitorStorage.saveTarget({
      id: validation.target.id,
      name: validation.target.name,
      safeUrl: validation.target.safeUrl,
      createdAt: validation.target.createdAt,
    });

    if (editingTarget) {
      monitorTargets = monitorTargets.map(function (target) {
        return target.id === saved.id ? saved : target;
      });
    } else {
      monitorTargets.push(saved);
    }
    syncMonitorSelectors();
    resetMonitorTargetEditor();
    setMonitorSavedState("目标已保存");
    setMonitorStorageMessage("目标配置已保存到浏览器本地。");
  } catch (error) {
    showMonitorTargetError("目标保存失败，请检查浏览器存储权限。");
    setMonitorStorageMessage(
      "目标配置未保存；本次操作没有修改持久化数据。",
      "error"
    );
  } finally {
    monitorActionPending = false;
    renderMonitorControls();
  }
}

async function deleteMonitorTarget(targetId) {
  const target = monitorTargets.find(function (item) {
    return item.id === targetId;
  });
  if (!target || !canManageMonitorTargets()) {
    return;
  }

  const confirmed = window.confirm(
    "删除目标“" +
      target.name +
      "”只会移除目标配置，历史样本仍会保留。是否继续？"
  );
  if (!confirmed) {
    return;
  }

  monitorActionPending = true;
  renderMonitorControls();

  try {
    await monitorStorage.deleteTarget(targetId);
    monitorTargets = monitorTargets.filter(function (item) {
      return item.id !== targetId;
    });
    syncMonitorSelectors();
    if (monitorEditingTargetId === targetId) {
      resetMonitorTargetEditor();
    }
    setMonitorStorageMessage(
      "目标配置已删除；已有历史样本按设计保留。",
      "warning"
    );
    setMonitorSavedState("目标删除已保存");
  } catch (error) {
    setMonitorStorageMessage("目标删除失败，配置没有被移除。", "error");
  } finally {
    monitorActionPending = false;
    renderMonitorControls();
  }
}

function upsertMonitorRecentSamples(samples) {
  const byId = new Map();
  monitorRecentSamples.concat(samples).forEach(function (sample) {
    byId.set(sample.id, sample);
  });
  monitorRecentSamples = Array.from(byId.values())
    .sort(function (left, right) {
      return Date.parse(right.sampledAt) - Date.parse(left.sampledAt);
    })
    .slice(0, 1000);
}

async function refreshMonitorRecentSamples() {
  const endTime = Date.now();
  const startTime = endTime - 24 * 60 * 60 * 1000;
  const result = await monitorStorage.getSamplesByTimeRange(
    new Date(startTime).toISOString(),
    new Date(endTime).toISOString(),
    { limit: 1000, descending: true }
  );
  monitorRecentSamples = result.items;

  if (result.skipped.length > 0) {
    setMonitorStorageMessage(
      "最近历史中有 " +
        result.skipped.length +
        " 条损坏记录已跳过，数据库未删除。",
      "warning"
    );
  }
}

async function updateStoredMonitorSession(sessionId, updates) {
  if (!monitorStorageReady || !sessionId) {
    return false;
  }

  try {
    await monitorStorage.updateSession(sessionId, updates);
    monitorSessionWriteFailed = false;
    return true;
  } catch (error) {
    monitorSessionWriteFailed = true;
    setMonitorSaveState("failed", "保存失败");
    setMonitorStorageMessage(
      "监测会话状态未能保存到浏览器；当前页面状态仍会继续显示。",
      "error"
    );
    return false;
  }
}

function enqueueMonitorRoundPersistence(round, generation) {
  monitorPendingWrites += 1;
  setMonitorSaveState(
    "saving",
    "保存中 · " + monitorPendingWrites + " 个待写入"
  );
  monitorPersistenceQueue = monitorPersistenceQueue
    .catch(function () {
      // 前一轮保存失败后，后续轮次仍应继续尝试持久化。
    })
    .then(async function () {
      try {
        const saved = await monitorStorage.saveSamples(round.samples);
        if (generation === monitorUiGeneration) {
          upsertMonitorRecentSamples(round.samples);
          setMonitorStorageMessage(
            "本轮 " +
              saved.savedCount +
              " 条样本已保存；本地历史清理完成。"
          );
          renderMonitorControls();
        }
      } catch (error) {
        if (error.code === "CLEANUP_FAILED") {
          if (generation === monitorUiGeneration) {
            upsertMonitorRecentSamples(round.samples);
            setMonitorStorageMessage(
              "本轮样本已保存，但历史清理失败；数据仍保留在浏览器中。",
              "warning"
            );
            renderMonitorControls();
          }
          return;
        }

        if (generation === monitorUiGeneration) {
          monitorWriteFailed = true;
          setMonitorStorageMessage(
            "本轮采样已产生，但持久化失败；页面实时结果仍保留，未标记为已保存。",
            "error"
          );
        }
      } finally {
        monitorPendingWrites = Math.max(0, monitorPendingWrites - 1);
        if (generation === monitorUiGeneration) {
          if (monitorPendingWrites > 0) {
            setMonitorSaveState(
              "pending",
              "存在未完成写入 · " + monitorPendingWrites
            );
          } else if (hasMonitorWriteFailure()) {
            setMonitorSaveState("failed", "保存失败");
          } else {
            setMonitorSaveState("saved", "已保存");
          }
        }
      }
    });

  return monitorPersistenceQueue;
}

function createMonitorSessionRecord(monitor) {
  return {
    id: monitor.sessionId,
    startedAt: new Date().toISOString(),
    endedAt: null,
    intervalMs: monitor.intervalMs,
    targetSnapshots: monitor.targets,
    status: "running",
  };
}

async function synchronizeHiddenMonitorAfterAction(monitor) {
  if (document.visibilityState !== "hidden") {
    return { paused: false, saved: true };
  }

  const currentState = monitor.getState();
  if (currentState.status === "running") {
    monitor.handleVisibilityChange(false);
  }
  const hiddenState = monitor.getState();
  if (
    hiddenState.status !== "paused" ||
    hiddenState.pauseReason !== "visibility"
  ) {
    return { paused: false, saved: true };
  }

  const saved = await updateStoredMonitorSession(monitor.sessionId, {
    status: "paused",
    endedAt: null,
  });
  return { paused: true, saved };
}

async function startNetworkMonitor() {
  if (
    !monitorStorageReady ||
    monitorActionPending ||
    monitorTargets.length === 0
  ) {
    return;
  }

  const currentStatus = getCurrentMonitorState().status;
  if (currentStatus === "running" || currentStatus === "paused") {
    return;
  }

  monitorActionPending = true;
  monitorWriteFailed = false;
  monitorSessionWriteFailed = false;
  monitorSessionClaimed = true;
  setMonitorStorageMessage("正在创建监测会话并保存目标快照。");
  resetMonitorTargetEditor();
  renderMonitorControls();
  const generation = ++monitorUiGeneration;
  const intervalMs = Number(monitorInterval.value);
  const monitor = NetworkMonitor.createMonitorSession({
    targets: monitorTargets.map(function (target) {
      return {
        id: target.id,
        name: target.name,
        url: target.safeUrl,
        createdAt: target.createdAt,
      };
    }),
    intervalMs,
    onSample: function () {
      if (generation === monitorUiGeneration) {
        renderMonitorControls();
      }
    },
    onRoundComplete: function (round) {
      void enqueueMonitorRoundPersistence(round, generation);
    },
    onStateChange: function () {
      if (generation === monitorUiGeneration) {
        renderMonitorControls();
      }
    },
    onError: function () {
      if (generation === monitorUiGeneration) {
        setMonitorStorageMessage(
          "本轮采样未正常完成，监测仍会按计划继续。",
          "warning"
        );
      }
    },
  });

  try {
    monitorSettings = await monitorStorage.saveSettings({
      ...(monitorSettings || NetworkMonitorStorage.DEFAULT_SETTINGS),
      samplingInterval: intervalMs,
    });
    await monitorStorage.saveSession(createMonitorSessionRecord(monitor));
    currentMonitorSession = monitor;
    monitor.start();
    const hiddenResult = await synchronizeHiddenMonitorAfterAction(monitor);
    if (!hiddenResult.saved) {
      currentMonitorSession.stop();
      monitorSessionClaimed = false;
      setMonitorStorageMessage(
        "监测会话已创建，但页面隐藏后的暂停状态未能写入本地数据库。",
        "error"
      );
    } else if (hiddenResult.paused) {
      setMonitorSavedState("会话已保存");
      setMonitorStorageMessage("监测会话已创建；页面隐藏，监测已自动暂停。");
    } else {
      setMonitorSavedState("会话已保存");
      setMonitorStorageMessage("监测会话已创建并开始采样。");
    }
  } catch (error) {
    currentMonitorSession = null;
    monitorSessionClaimed = false;
    monitorSessionWriteFailed = true;
    setMonitorSaveState("failed", "会话保存失败");
    setMonitorStorageMessage(
      "监测会话未能保存，监测没有启动。",
      "error"
    );
  } finally {
    monitorActionPending = false;
    renderMonitorControls();
  }
}

async function pauseNetworkMonitor() {
  if (!currentMonitorSession || !currentMonitorSession.pause("user")) {
    return;
  }

  monitorActionPending = true;
  renderMonitorControls();
  const saved = await updateStoredMonitorSession(currentMonitorSession.sessionId, {
    status: "paused",
    endedAt: null,
  });
  monitorActionPending = false;
  setMonitorStorageMessage(
    saved
      ? "监测已暂停，当前轮采样已取消。"
      : "监测已暂停，但会话状态未写入本地数据库。",
    saved ? "" : "error"
  );
  if (saved) {
    setMonitorSavedState("暂停状态已保存");
  }
  renderMonitorControls();
}

async function resumeNetworkMonitor() {
  if (!currentMonitorSession) {
    return;
  }
  if (document.visibilityState === "hidden") {
    setMonitorStorageMessage(
      "页面当前不可见，返回页面后再恢复监测。",
      "warning"
    );
    return;
  }
  if (!currentMonitorSession.resume()) {
    return;
  }

  monitorActionPending = true;
  renderMonitorControls();
  const saved = await updateStoredMonitorSession(currentMonitorSession.sessionId, {
    status: "running",
    endedAt: null,
  });
  monitorActionPending = false;
  if (!saved) {
    setMonitorStorageMessage(
      "监测已恢复，但会话状态未写入本地数据库。",
      "error"
    );
  } else {
    const hiddenResult = await synchronizeHiddenMonitorAfterAction(
      currentMonitorSession
    );
    if (!hiddenResult.saved) {
      setMonitorStorageMessage(
        "监测已恢复，但页面隐藏后的暂停状态未能写入本地数据库。",
        "error"
      );
    } else if (hiddenResult.paused) {
      setMonitorSavedState("暂停状态已保存");
      setMonitorStorageMessage("页面隐藏，监测已自动暂停。");
    } else {
      setMonitorSavedState("运行状态已保存");
      setMonitorStorageMessage("监测已恢复。");
    }
  }
  renderMonitorControls();
}

async function stopNetworkMonitor() {
  if (!currentMonitorSession || !currentMonitorSession.stop()) {
    return;
  }

  monitorSessionClaimed = false;
  monitorActionPending = true;
  renderMonitorControls();
  await monitorPersistenceQueue.catch(function () {});
  const saved = await updateStoredMonitorSession(currentMonitorSession.sessionId, {
    status: "stopped",
    endedAt: new Date().toISOString(),
  });
  monitorActionPending = false;
  setMonitorStorageMessage(
    saved
      ? "监测已停止，尚未完成的采样不会进入历史。"
      : "监测已停止，但停止状态未写入本地数据库。",
    saved ? "" : "error"
  );
  if (saved) {
    setMonitorSavedState("停止状态已保存");
  }
  renderMonitorControls();
}

async function clearMonitorHistory() {
  if (!monitorStorageReady || monitorActionPending) {
    return;
  }
  if (!window.confirm("清空全部监测样本和会话？目标配置与设置会保留。")) {
    return;
  }

  monitorActionPending = true;
  renderMonitorControls();
  try {
    const result = await monitorStorage.clearHistory();
    monitorRecentSamples = [];
    if (
      currentMonitorSession &&
      currentMonitorSession.getState().status === "stopped"
    ) {
      currentMonitorSession = null;
    }
    setMonitorStorageMessage(
      "已删除 " +
        result.deletedSamples +
        " 条样本和 " +
        result.deletedSessions +
        " 个会话；目标配置与设置已保留。",
      "warning"
    );
    monitorHistorySamples = [];
    monitorHistoryVisibleCount = 0;
    monitorHistoryHasQueried = false;
    renderMonitorHistoryList();
    setMonitorSavedState("历史已清空");
    if (monitorCurrentView === "history") {
      void runMonitorHistoryQuery(true);
    }
  } catch (error) {
    setMonitorStorageMessage("历史清空失败，已有数据没有被标记为已删除。", "error");
  } finally {
    monitorActionPending = false;
    renderMonitorControls();
  }
}

function detectOtherActiveMonitorTab() {
  if (!monitorTabChannel) {
    return Promise.resolve({ supported: false, active: false });
  }

  return new Promise(function (resolve) {
    const requestId = monitorTabId + "-" + Date.now();
    let finished = false;

    function finish(active) {
      if (finished) {
        return;
      }
      finished = true;
      window.clearTimeout(timeoutId);
      monitorTabChannel.removeEventListener("message", handleMessage);
      resolve({ supported: true, active: active });
    }

    function handleMessage(event) {
      const message = event.data || {};
      if (
        message.type === "monitor-tab-alive" &&
        message.requestId === requestId &&
        message.senderId !== monitorTabId
      ) {
        finish(true);
      }
    }

    const timeoutId = window.setTimeout(function () {
      finish(false);
    }, 180);
    monitorTabChannel.addEventListener("message", handleMessage);
    monitorTabChannel.postMessage({
      type: "monitor-tab-probe",
      requestId,
      senderId: monitorTabId,
    });
  });
}

async function initializeMonitorPanel() {
  if (
    typeof NetworkMonitor === "undefined" ||
    typeof NetworkMonitorStorage === "undefined"
  ) {
    setMonitorStorageMessage("监测模块未加载，其他工具仍可正常使用。", "error");
    renderMonitorControls();
    return;
  }

  monitorStorage = NetworkMonitorStorage.createMonitorStorage();

  try {
    await monitorStorage.openDatabase();
    let sessionCleanupFailed = false;
    let interruptedSessionResult = { skippedCount: 0 };
    let otherMonitorTabActive = false;
    const tabDetection = await detectOtherActiveMonitorTab();
    if (!tabDetection.supported) {
      sessionCleanupFailed = true;
    } else if (!tabDetection.active) {
      try {
        // 页面不会自动恢复旧任务，因此上次未正常停止的会话应收敛为 stopped。
        interruptedSessionResult = await monitorStorage.closeOpenSessions();
      } catch (error) {
        sessionCleanupFailed = true;
      }
    } else {
      otherMonitorTabActive = true;
    }
    const [targetsResult, loadedSettings] = await Promise.all([
      monitorStorage.getTargets(),
      monitorStorage.getSettings(),
    ]);
    monitorTargets = targetsResult.items;
    monitorSettings = loadedSettings;
    monitorInterval.value =
      NetworkMonitor.SUPPORTED_INTERVALS.indexOf(loadedSettings.samplingInterval) >=
      0
        ? String(loadedSettings.samplingInterval)
        : String(NetworkMonitor.DEFAULT_INTERVAL_MS);
    monitorStorageReady = true;
    syncMonitorSelectors();
    await refreshMonitorRecentSamples();
    const startupWarnings = [];
    if (targetsResult.skipped.length > 0) {
      startupWarnings.push(
        "另有 " + targetsResult.skipped.length + " 条损坏目标记录被跳过。"
      );
    }
    if (loadedSettings.warning) {
      startupWarnings.push(loadedSettings.warning);
    }
    if (interruptedSessionResult.skippedCount > 0) {
      startupWarnings.push(
        "另有 " +
          interruptedSessionResult.skippedCount +
          " 条损坏会话记录被跳过。"
      );
    }
    if (sessionCleanupFailed) {
      startupWarnings.push(
        "无法确认其他标签页的监测状态，本次未自动收敛旧会话。"
      );
    }
    if (otherMonitorTabActive) {
      startupWarnings.push(
        "检测到另一个标签页可能正在监测；本页不会自动恢复旧任务。"
      );
    }
    setMonitorStorageMessage(
      startupWarnings.length > 0
        ? "已读取本地数据；" + startupWarnings.join(" ")
        : "本地监测数据已就绪，页面刷新后不会自动恢复旧监测任务。",
      startupWarnings.length > 0 ? "warning" : ""
    );
  } catch (error) {
    monitorStorageReady = false;
    setMonitorStorageMessage(
      "IndexedDB 不可用或打开失败，监测功能暂不可用；其他工具不受影响。",
      "error"
    );
  } finally {
    renderMonitorControls();
  }
}

function initializeMonitorTimeInputs() {
  const now = Date.now();
  const oneDay = 24 * 60 * 60 * 1000;
  monitorHistoryStart.value = formatDateTimeInput(now - oneDay);
  monitorHistoryEnd.value = formatDateTimeInput(now);
  monitorBaselineStart.value = formatDateTimeInput(now - 2 * oneDay);
  monitorBaselineEnd.value = formatDateTimeInput(now - oneDay);
  monitorCurrentStart.value = formatDateTimeInput(now - oneDay);
  monitorCurrentEnd.value = formatDateTimeInput(now);
  setMonitorSaveState("", "等待采样");
}

function updateMonitorCustomTimeVisibility() {
  const isCustom = monitorHistoryPreset.value === "custom";
  monitorCustomTimeFields.forEach(function (field) {
    field.hidden = !isCustom;
  });
}

monitorTargetForm.addEventListener("submit", saveMonitorTarget);
monitorCancelEditButton.addEventListener("click", resetMonitorTargetEditor);
monitorTargetName.addEventListener("input", clearMonitorTargetError);
monitorTargetUrl.addEventListener("input", clearMonitorTargetError);
monitorTargetList.addEventListener("click", function (event) {
  const button = event.target.closest("[data-monitor-action]");
  if (!button) {
    return;
  }

  const targetId = button.dataset.targetId;
  if (button.dataset.monitorAction === "edit") {
    editMonitorTarget(targetId);
  } else if (button.dataset.monitorAction === "delete") {
    void deleteMonitorTarget(targetId);
  }
});
monitorStartButton.addEventListener("click", startNetworkMonitor);
monitorPauseButton.addEventListener("click", pauseNetworkMonitor);
monitorResumeButton.addEventListener("click", resumeNetworkMonitor);
monitorStopButton.addEventListener("click", stopNetworkMonitor);
monitorClearHistoryButton.addEventListener("click", clearMonitorHistory);
monitorViewButtons.forEach(function (button) {
  button.addEventListener("click", function () {
    setMonitorView(button.dataset.monitorViewButton);
  });
});
const monitorChartBreakpoint = window.matchMedia("(max-width: 600px)");
function handleMonitorChartBreakpointChange() {
  // 屏幕跨越手机断点时重新渲染，避免固定 viewBox 中的文字被过度缩小。
  if (monitorCurrentView === "history" && monitorHistoryHasQueried) {
    renderMonitorCharts();
  }
}
if (typeof monitorChartBreakpoint.addEventListener === "function") {
  monitorChartBreakpoint.addEventListener(
    "change",
    handleMonitorChartBreakpointChange
  );
} else {
  monitorChartBreakpoint.addListener(handleMonitorChartBreakpointChange);
}
monitorHistoryFilters.addEventListener("submit", function (event) {
  event.preventDefault();
  void runMonitorHistoryQuery();
});
monitorHistoryPreset.addEventListener("change", function () {
  updateMonitorCustomTimeVisibility();
  try {
    const range = getMonitorHistoryRange(monitorHistoryPreset.value);
    if (range.startTime) {
      monitorHistoryStart.value = formatDateTimeInput(range.startTime);
    }
    if (range.endTime) {
      monitorHistoryEnd.value = formatDateTimeInput(range.endTime);
    }
  } catch (error) {
    setMonitorStorageMessage("自定义历史时间范围无效。", "error");
  }
  invalidateMonitorHistoryActions();
});
monitorHistoryTarget.addEventListener("change", function () {
  invalidateMonitorHistoryActions();
});
[monitorHistoryStart, monitorHistoryEnd].forEach(function (input) {
  input.addEventListener("input", invalidateMonitorHistoryActions);
  input.addEventListener("change", invalidateMonitorHistoryActions);
});
monitorChartTargetList.addEventListener("change", function (event) {
  const targetId = event.target && event.target.value;
  if (!targetId) {
    return;
  }

  if (event.target.checked) {
    if (monitorChartTargetIds.length >= NetworkMonitorChart.MAX_SERIES) {
      event.target.checked = false;
      setMonitorStorageMessage(
        "图表最多同时显示 5 个目标。",
        "warning"
      );
      return;
    }
    monitorChartTargetIds.push(targetId);
  } else {
    monitorChartTargetIds = monitorChartTargetIds.filter(function (id) {
      return id !== targetId;
    });
  }
  renderMonitorCharts();
});
monitorHistoryLoadMore.addEventListener("click", function () {
  monitorHistoryVisibleCount = Math.min(
    monitorHistorySamples.length,
    monitorHistoryVisibleCount + 100
  );
  renderMonitorHistoryList();
});
monitorHistoryList.addEventListener("click", function (event) {
  const button = event.target.closest("[data-delete-monitor-sample]");
  if (button) {
    void deleteMonitorSample(button.dataset.deleteMonitorSample);
  }
});
monitorDeleteTargetHistoryButton.addEventListener(
  "click",
  deleteSelectedTargetHistory
);
monitorExportFilteredButton.addEventListener("click", function () {
  void exportMonitorHistory("filtered");
});
monitorExportAllButton.addEventListener("click", function () {
  void exportMonitorHistory("all");
});
monitorCompareForm.addEventListener("submit", runMonitorComparison);
document.addEventListener("visibilitychange", function () {
  if (!currentMonitorSession) {
    return;
  }

  const changed = currentMonitorSession.handleVisibilityChange(
    document.visibilityState === "visible"
  );
  if (!changed) {
    return;
  }

  const status = currentMonitorSession.getState().status;
  void updateStoredMonitorSession(currentMonitorSession.sessionId, {
    status,
    endedAt: null,
  });
  renderMonitorControls();
});
window.addEventListener("pagehide", function () {
  if (currentMonitorSession) {
    const sessionId = currentMonitorSession.sessionId;
    const endedAt = new Date().toISOString();
    currentMonitorSession.stop();
    monitorSessionClaimed = false;
    if (monitorStorageReady) {
      // 卸载页面无法等待 Promise，这里做尽力而为的状态收敛，不承诺写入一定完成。
      void monitorStorage
        .updateSession(sessionId, { status: "stopped", endedAt })
        .catch(function () {});
    }
  }
});

initializeMonitorTimeInputs();
updateMonitorCustomTimeVisibility();

// 切换标签时，同时更新按钮状态、可见面板和键盘焦点顺序。
function activateTab(selectedTab) {
  tabButtons.forEach(function (tab) {
    const isSelected = tab === selectedTab;

    tab.setAttribute("aria-selected", String(isSelected));
    tab.tabIndex = isSelected ? 0 : -1;

    const panel = document.querySelector(
      "#" + tab.getAttribute("aria-controls")
    );
    panel.hidden = !isSelected;
    panel.classList.toggle("is-active", isSelected);
  });
}

tabButtons.forEach(function (tab) {
  tab.addEventListener("click", function () {
    activateTab(tab);
  });
});

// 支持用方向键、Home 和 End 在工具导航之间切换。
tabButtons.forEach(function (tab, index) {
  tab.addEventListener("keydown", function (event) {
    let nextIndex = index;

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % tabButtons.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + tabButtons.length) % tabButtons.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = tabButtons.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    activateTab(tabButtons[nextIndex]);
    tabButtons[nextIndex].focus();
  });
});

// 页面加载时同步主题按钮状态，工具内容默认显示第一个面板。
updateThemeToggle(document.documentElement.dataset.theme || "light");
activateTab(tabButtons[0]);

// 开发期结构检查：如果页面缺少工具入口或面板，就在控制台给出提示。
if (tabButtons.length !== 6 || toolPanels.length !== 6) {
  console.warn("工具导航或面板数量与预期不一致，请检查 index.html。");
}

initializeMonitorPanel();
