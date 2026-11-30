const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "docs/index.html"), "utf8");
const app = fs.readFileSync(path.join(root, "docs/app.js"), "utf8");
const css = fs.readFileSync(path.join(root, "docs/style.css"), "utf8");

test("第六个网络监测入口和面板 ARIA 关系正确", function () {
  assert.equal((html.match(/role="tab"/g) || []).length, 6);
  assert.equal((html.match(/role="tabpanel"/g) || []).length, 6);
  assert.equal(html.includes('class="tool-count">06</span>'), true);
  assert.equal(html.includes('id="tab-monitor"'), true);
  assert.equal(html.includes('aria-controls="panel-monitor"'), true);
  assert.equal(html.includes('id="panel-monitor"'), true);
  assert.equal(html.includes('aria-labelledby="tab-monitor"'), true);
});

test("监测模块在 app.js 之前加载", function () {
  const monitorIndex = html.indexOf('<script src="./network-monitor.js"');
  const storageIndex = html.indexOf(
    '<script src="./network-monitor-storage.js"'
  );
  const analysisIndex = html.indexOf(
    '<script src="./network-monitor-analysis.js"'
  );
  const chartIndex = html.indexOf(
    '<script src="./network-monitor-chart.js"'
  );
  const appIndex = html.indexOf('<script src="./app.js"');

  assert.equal(monitorIndex > 0, true);
  assert.equal(storageIndex > monitorIndex, true);
  assert.equal(analysisIndex > storageIndex, true);
  assert.equal(chartIndex > analysisIndex, true);
  assert.equal(appIndex > chartIndex, true);
});

test("监测页面包含目标、控制、统计和清理区域", function () {
  const requiredIds = [
    "monitor-target-form",
    "monitor-target-name",
    "monitor-target-url",
    "monitor-target-list",
    "monitor-interval",
    "monitor-start-button",
    "monitor-pause-button",
    "monitor-resume-button",
    "monitor-stop-button",
    "monitor-stat-count",
    "monitor-stat-average",
    "monitor-stat-min",
    "monitor-stat-max",
    "monitor-stat-median",
    "monitor-stat-p95",
    "monitor-stat-success",
    "monitor-stat-failure",
    "monitor-stat-timeout",
    "monitor-stat-streak",
    "monitor-target-results",
    "monitor-clear-history-button",
    "monitor-history-filters",
    "monitor-history-target",
    "monitor-history-preset",
    "monitor-history-query-button",
    "monitor-history-list",
    "monitor-history-load-more",
    "monitor-delete-target-history-button",
    "monitor-export-filtered-button",
    "monitor-export-all-button",
    "monitor-chart-target-list",
    "monitor-duration-chart",
    "monitor-success-chart",
    "monitor-compare-form",
    "monitor-compare-target",
    "monitor-compare-button",
    "monitor-compare-results",
    "monitor-save-state",
  ];

  requiredIds.forEach(function (id) {
    assert.equal(html.includes('id="' + id + '"'), true, id);
  });
  assert.equal(
    html.includes('id="monitor-save-state"\n                    role="status"'),
    true
  );
});

test("app.js 接入监测生命周期、可见性和存储接口", function () {
  const expectedSnippets = [
    "NetworkMonitor.createMonitorSession",
    "monitor.start()",
    "currentMonitorSession.pause(\"user\")",
    "currentMonitorSession.resume()",
    "currentMonitorSession.stop()",
    "handleVisibilityChange",
    "monitorStorage.saveTarget",
    "monitorStorage.deleteTarget",
    "monitorStorage.saveSession",
    "monitorStorage.updateSession",
    "monitorStorage.saveSamples",
    "monitorStorage.getTargets",
    "monitorStorage.getSamplesByTimeRange",
    "monitorStorage.clearHistory",
    "monitorStorage.getSamplesPage",
    "monitorStorage.getSessions",
    "monitorStorage.closeOpenSessions",
    "monitorCompareTarget.options.length",
    "new window.BroadcastChannel",
    "detectOtherActiveMonitorTab",
    "monitorSessionClaimed",
    "document.visibilityState === \"hidden\"",
    "NetworkMonitorChart.computeDurationTrend",
    "NetworkMonitorChart.computeSuccessTrend",
    "NetworkMonitorChart.renderSvgChart",
    "NetworkMonitorAnalysis.comparePeriods",
    "NetworkMonitorAnalysis.buildExportPayload",
    "initializeMonitorPanel",
  ];

  expectedSnippets.forEach(function (snippet) {
    assert.equal(app.includes(snippet), true, snippet);
  });
  assert.equal(app.includes("tabButtons.length !== 6"), true);
  assert.equal(app.includes("toolPanels.length !== 6"), true);
});

test("历史操作与保存状态具备失败保护", function () {
  const expectedSnippets = [
    "isMonitorHistoryFilterCurrent()",
    "筛选条件已更改，请先重新查询历史。",
    "monitorHistoryFilterDirty = true",
    "monitorWriteFailed = true;",
    "monitorSessionWriteFailed = true;",
    "hasMonitorWriteFailure()",
    "至少一个时间段达到 50,000 条上限",
    "error.code === \"CLEANUP_FAILED\"",
  ];

  expectedSnippets.forEach(function (snippet) {
    assert.equal(app.includes(snippet), true, snippet);
  });
  assert.equal(
    html.includes("时间按当前浏览器本地时区解释"),
    true
  );
  assert.equal(
    html.includes("范围包含开始时间、不包含结束时间"),
    true
  );
  assert.equal(
    html.includes('id="monitor-history-summary"\n                    role="status"'),
    true
  );
});

test("实时统计复用监测核心且不重复实现统计公式", function () {
  assert.equal(
    app.includes("NetworkMonitor.calculateStatistics(samples)"),
    true
  );
  assert.equal(app.includes("function median("), false);
  assert.equal(app.includes("function calculateStatistics("), false);
});

test("页面文案明确区分 Fetch 应用层指标与 Ping/RTT/丢包率", function () {
  assert.equal(
    html.includes("不是 Ping、RTT、TCP 握手耗时或网络丢包率"),
    true
  );
  assert.equal(
    html.includes("HTTP 4xx/5xx 可以产生请求耗时"),
    true
  );
  assert.equal(
    html.includes("实时指标最多读取最近 1,000 条历史样本"),
    true
  );
  assert.equal(
    html.includes("删除目标只会移除目标配置"),
    true
  );
});

test("监测 UI 不含危险 DOM 或执行接口", function () {
  assert.equal(app.includes("innerHTML"), false);
  assert.equal(app.includes("outerHTML"), false);
  assert.equal(app.includes("insertAdjacentHTML"), false);
  assert.equal(app.includes("eval("), false);
  assert.equal(app.includes("new Function"), false);
});

test("监测 CSS 包含运行状态和手机单列适配", function () {
  assert.equal(css.includes(".monitor-run-state.is-running"), true);
  assert.equal(css.includes(".monitor-run-state.is-paused"), true);
  assert.equal(css.includes(".monitor-run-state.is-stopped"), true);
  assert.equal(css.includes(".monitor-target-form"), true);
  assert.equal(css.includes(".monitor-view-nav"), true);
  assert.equal(css.includes(".monitor-chart-card"), true);
  assert.equal(css.includes(".monitor-history-item"), true);
  assert.equal(
    css.includes(".monitor-target-form,\n  .monitor-control-row"),
    true
  );
});
