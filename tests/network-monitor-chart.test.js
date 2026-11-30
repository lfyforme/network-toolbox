const test = require("node:test");
const assert = require("node:assert/strict");

const NetworkMonitor = require("../docs/network-monitor.js");
const NetworkMonitorChart = require("../docs/network-monitor-chart.js");

function sample(index, options) {
  const settings = options || {};
  const base = Date.parse("2026-11-30T00:00:00.000Z");
  const sampledAt = new Date(base + index * 1000).toISOString();

  return {
    id: "sample-" + index,
    targetId: settings.targetId || "target-a",
    targetName: settings.targetName || "目标 A",
    sampledAt,
    startedAt: sampledAt,
    completedAt: new Date(Date.parse(sampledAt) + 50).toISOString(),
    durationMs:
      settings.durationMs === undefined ? 100 + index : settings.durationMs,
    httpStatus:
      settings.httpStatus === undefined ? 200 : settings.httpStatus,
    responseReadable:
      settings.responseReadable === undefined
        ? true
        : settings.responseReadable,
    category: settings.category || "success",
  };
}

function createFakeSvg() {
  class FakeElement {
    constructor(name) {
      this.name = name;
      this.attributes = {};
      this.children = [];
      this.textContent = "";
    }

    setAttribute(name, value) {
      this.attributes[name] = value;
    }

    append() {
      this.children.push(...arguments);
    }

    replaceChildren() {
      this.children = [];
    }
  }

  const documentRef = {
    createElementNS: function (namespace, name) {
      return new FakeElement(name);
    },
  };
  const svg = new FakeElement("svg");
  svg.ownerDocument = documentRef;
  return svg;
}

test("空数据图表明确返回空状态", function () {
  const duration = NetworkMonitorChart.computeDurationTrend({
    samples: [],
    targets: [],
    monitorCore: NetworkMonitor,
  });
  const success = NetworkMonitorChart.computeSuccessTrend({
    samples: [],
    targets: [],
    monitorCore: NetworkMonitor,
  });

  assert.equal(duration.empty, true);
  assert.equal(success.empty, true);
  assert.equal(success.yDomain.min, 0);
  assert.equal(success.yDomain.max, 100);
});

test("单点耗时图保留原始点位和统计参考值", function () {
  const model = NetworkMonitorChart.computeDurationTrend({
    samples: [sample(0, { durationMs: 120 })],
    targets: [{ id: "target-a", name: "目标 A" }],
    monitorCore: NetworkMonitor,
  });

  assert.equal(model.series[0].points.length, 1);
  assert.equal(model.series[0].points[0].isAggregate, false);
  assert.equal(model.averageDurationMs, 120);
  assert.equal(model.p95DurationMs, 120);
  assert.equal(model.domain.start <= model.domain.end, true);
});

test("多目标趋势图分别生成系列且最多五个目标", function () {
  const samples = [
    sample(0, { targetId: "a", targetName: "A" }),
    sample(1, { targetId: "b", targetName: "B" }),
    sample(2, { targetId: "c", targetName: "C" }),
  ];
  const model = NetworkMonitorChart.computeDurationTrend({
    samples,
    targets: [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
      { id: "c", name: "C" },
    ],
    monitorCore: NetworkMonitor,
  });

  assert.equal(model.series.length, 3);
  assert.equal(model.series.every((series) => series.points.length === 1), true);
  assert.throws(function () {
    NetworkMonitorChart.computeDurationTrend({
      samples,
      targets: [
        { id: "1" },
        { id: "2" },
        { id: "3" },
        { id: "4" },
        { id: "5" },
        { id: "6" },
      ],
      monitorCore: NetworkMonitor,
    });
  }, /最多同时显示 5 个目标/);
});

test("超过 300 个采样点时执行时间桶降采样", function () {
  const samples = Array.from({ length: 301 }, function (_, index) {
    return sample(index);
  });
  const model = NetworkMonitorChart.computeDurationTrend({
    samples,
    targets: [{ id: "target-a", name: "目标 A" }],
    startTime: samples[0].sampledAt,
    endTime: samples[300].sampledAt,
    monitorCore: NetworkMonitor,
  });
  const points = model.series[0].points;

  assert.equal(points.length <= 300, true);
  assert.equal(points.some((point) => point.isAggregate), true);
  assert.equal(
    points.every(function (point) {
      return (
        point.count >= 1 &&
        Date.parse(point.startTime) <= Date.parse(point.endTime)
      );
    }),
    true
  );
  assert.equal(model.domain.start, Date.parse(samples[0].sampledAt));
  assert.equal(model.domain.end, Date.parse(samples[300].sampledAt));
});

test("多目标共享 300 点预算", function () {
  const samples = [];
  const targets = Array.from({ length: 5 }, function (_, targetIndex) {
    return {
      id: "target-" + targetIndex,
      name: "目标 " + targetIndex,
    };
  });

  targets.forEach(function (target, targetIndex) {
    for (let index = 0; index < 100; index++) {
      samples.push(
        sample(targetIndex * 100 + index, {
          targetId: target.id,
          targetName: target.name,
        })
      );
    }
  });

  const model = NetworkMonitorChart.computeDurationTrend({
    samples,
    targets,
    monitorCore: NetworkMonitor,
  });
  const totalPoints = model.series.reduce(function (total, series) {
    return total + series.points.length;
  }, 0);

  assert.equal(totalPoints <= 300, true);
  assert.equal(model.aggregatePointCount > 0, true);
});

test("成功率趋势排除取消样本且 4xx 不算成功", function () {
  const samples = [
    sample(0, { category: "success" }),
    sample(1, { category: "http-error", httpStatus: 503 }),
    sample(2, { category: "aborted", responseReadable: false }),
    sample(3, { category: "timeout", responseReadable: false }),
  ];
  const model = NetworkMonitorChart.computeSuccessTrend({
    samples,
    targets: [{ id: "target-a", name: "目标 A" }],
    monitorCore: NetworkMonitor,
  });
  const points = model.series[0].points;

  assert.equal(model.sampleCount, 3);
  assert.equal(model.lowSampleWarning, true);
  assert.equal(model.yDomain.min, 0);
  assert.equal(model.yDomain.max, 100);
  assert.deepEqual(
    points.map((point) => point.successRate),
    [100, 0, 0]
  );
});

test("折线路径只包含合法 M/L 坐标", function () {
  const path = NetworkMonitorChart.createLinePath(
    [
      { time: 0, durationMs: 10 },
      { time: 10, durationMs: 20 },
      { time: 20, durationMs: 5 },
    ],
    function (x) {
      return x;
    },
    function (y) {
      return y;
    }
  );

  assert.match(path, /^M0 10 L10 20 L20 5$/);
});

test("成功率折线使用 successRate 而不是请求耗时", function () {
  const path = NetworkMonitorChart.createLinePath(
    [
      { time: 0, durationMs: 20, successRate: 0 },
      { time: 10, durationMs: 30, successRate: 100 },
    ],
    function (x) {
      return x;
    },
    function (y) {
      return y;
    },
    function (point) {
      return point.successRate;
    }
  );

  assert.equal(path, "M0 0 L10 100");
});

test("图表仅统计当前勾选目标，全部取消时返回空模型", function () {
  const samples = [
    sample(0, { targetId: "target-a", category: "success" }),
    sample(1, { targetId: "target-b", category: "http-error" }),
  ];
  const selected = NetworkMonitorChart.computeSuccessTrend({
    samples,
    targets: [{ id: "target-b", name: "目标 B" }],
    monitorCore: NetworkMonitor,
  });
  const none = NetworkMonitorChart.computeSuccessTrend({
    samples,
    targets: [],
    monitorCore: NetworkMonitor,
  });

  assert.equal(selected.sampleCount, 1);
  assert.equal(selected.series.length, 1);
  assert.equal(selected.series[0].targetId, "target-b");
  assert.equal(none.series.length, 0);
  assert.equal(none.empty, true);
});

test("SVG 渲染使用安全 DOM 节点并输出合法基础结构", function () {
  const model = NetworkMonitorChart.computeDurationTrend({
    samples: [sample(0), sample(1)],
    targets: [{ id: "target-a", name: "目标 A" }],
    monitorCore: NetworkMonitor,
  });
  const svg = createFakeSvg();

  NetworkMonitorChart.renderSvgChart(svg, model);

  assert.equal(svg.attributes.viewBox, "0 0 720 300");
  assert.equal(svg.attributes.role, "img");
  assert.equal(svg.children[0].name, "title");
  assert.equal(svg.children[1].name, "desc");
  assert.equal(
    svg.children.some(function (child) {
      return child.name === "path";
    }),
    true
  );
  assert.equal(
    svg.children.some(function (child) {
      return child.attributes && child.attributes.class === "monitor-chart-series";
    }),
    true
  );
});

test("手机紧凑图表使用较小 viewBox 并截断长图例", function () {
  const model = NetworkMonitorChart.computeDurationTrend({
    samples: [sample(0)],
    targets: [
      {
        id: "target-a",
        name: "这是一个非常非常长并且应该在紧凑图表中被安全截断的目标名称",
      },
    ],
    monitorCore: NetworkMonitor,
  });
  const svg = createFakeSvg();

  NetworkMonitorChart.renderSvgChart(svg, model, { compact: true });
  const legend = svg.children.find(function (child) {
    return child.attributes && child.attributes.class === "monitor-chart-legend-label";
  });
  const axisLabel = svg.children.find(function (child) {
    return child.attributes && child.attributes.class === "monitor-chart-axis-label";
  });

  assert.equal(svg.attributes.viewBox, "0 0 390 390");
  assert.equal(legend.textContent.includes("…"), true);
  assert.equal(Number(axisLabel.attributes.x) >= 60, true);
});

test("图表模块不使用 innerHTML 或动态执行代码", function () {
  const source = require("fs").readFileSync(
    require("path").join(__dirname, "../docs/network-monitor-chart.js"),
    "utf8"
  );

  assert.equal(source.includes("innerHTML"), false);
  assert.equal(source.includes("eval("), false);
  assert.equal(source.includes("new Function"), false);
});
