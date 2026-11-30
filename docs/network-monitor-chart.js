// 网络监测原生 SVG 图表模型和渲染工具。
(function (globalScope) {
  const MAX_CHART_POINTS = 300;
  const MAX_SERIES = 5;
  const MIN_SUCCESS_SAMPLES = 5;
  const SVG_NS = "http://www.w3.org/2000/svg";
  const SERIES_COLORS = [
    "var(--monitor-series-1)",
    "var(--monitor-series-2)",
    "var(--monitor-series-3)",
    "var(--monitor-series-4)",
    "var(--monitor-series-5)",
  ];
  const SERIES_DASHES = ["", "7 4", "3 3", "10 4 2 4", "2 4"];

  function getMonitorCore(options) {
    if (options && options.monitorCore) {
      return options.monitorCore;
    }
    if (globalScope.NetworkMonitor) {
      return globalScope.NetworkMonitor;
    }
    if (typeof module !== "undefined" && module.exports) {
      return require("./network-monitor.js");
    }
    throw new Error("网络监测核心未加载");
  }

  function getSampleTimestamp(sample) {
    return Date.parse(sample.sampledAt || sample.completedAt || sample.startedAt || "");
  }

  function getDomain(samples, options) {
    const settings = options || {};
    const times = (Array.isArray(samples) ? samples : [])
      .map(getSampleTimestamp)
      .filter(Number.isFinite);
    const explicitStart = Date.parse(settings.startTime || "");
    const explicitEnd = Date.parse(settings.endTime || "");
    let start = Number.isFinite(explicitStart)
      ? explicitStart
      : times.length
        ? Math.min(...times)
        : 0;
    let end = Number.isFinite(explicitEnd)
      ? explicitEnd
      : times.length
        ? Math.max(...times)
        : 1;

    if (end <= start) {
      const padding = Math.max(1, Math.round((end - start) * 0.05));
      start -= padding;
      end += padding;
    }

    return { start, end };
  }

  function getSeriesTargets(samples, targets) {
    const requestedTargetsProvided = Array.isArray(targets);
    const requested = requestedTargetsProvided ? targets : [];
    if (requested.length > MAX_SERIES) {
      throw new RangeError("图表最多同时显示 5 个目标。");
    }

    const known = new Map();
    (Array.isArray(samples) ? samples : []).forEach(function (sample) {
      if (!known.has(sample.targetId)) {
        known.set(sample.targetId, {
          id: sample.targetId,
          name: sample.targetName || sample.targetId,
        });
      }
    });

    if (!requestedTargetsProvided) {
      return Array.from(known.values()).slice(0, MAX_SERIES);
    }

    return requested.map(function (target) {
      return {
        id: target.id,
        name: target.name || target.id,
      };
    });
  }

  function createBuckets(points, maxPoints, domain) {
    if (points.length <= maxPoints) {
      return points.map(function (point) {
        return {
          ...point,
          successRate: point.category === "success" ? 100 : 0,
          count: 1,
          isAggregate: false,
          startTime: new Date(point.time).toISOString(),
          endTime: new Date(point.time).toISOString(),
        };
      });
    }

    const bucketSize = Math.max(
      1,
      Math.ceil((domain.end - domain.start) / maxPoints)
    );
    const groups = new Map();

    points.forEach(function (point) {
      const bucketIndex = Math.min(
        maxPoints - 1,
        Math.max(0, Math.floor((point.time - domain.start) / bucketSize))
      );
      if (!groups.has(bucketIndex)) {
        groups.set(bucketIndex, []);
      }
      groups.get(bucketIndex).push(point);
    });

    return Array.from(groups.values()).map(function (bucket) {
      const times = bucket.map(function (point) {
        return point.time;
      });
      const durationSum = bucket.reduce(function (total, point) {
        return total + point.durationMs;
      }, 0);
      const successCount = bucket.filter(function (point) {
        return point.category === "success";
      }).length;

      return {
        time: times.reduce(function (total, value) {
          return total + value;
        }, 0) / times.length,
        durationMs: durationSum / bucket.length,
        successRate: (successCount / bucket.length) * 100,
        count: bucket.length,
        isAggregate: true,
        startTime: new Date(Math.min(...times)).toISOString(),
        endTime: new Date(Math.max(...times)).toISOString(),
      };
    });
  }

  function getBudgetedPoints(points, seriesCount) {
    if (points.length <= MAX_CHART_POINTS) {
      return points.length;
    }
    return Math.max(1, Math.floor(MAX_CHART_POINTS / seriesCount));
  }

  function computeDurationTrend(options) {
    const settings = options || {};
    const monitorCore = getMonitorCore(settings);
    const allSamples = Array.isArray(settings.samples) ? settings.samples : [];
    const targets = getSeriesTargets(allSamples, settings.targets);
    const selectedTargetIds = new Set(
      targets.map(function (target) {
        return target.id;
      })
    );
    const visibleSamples = allSamples.filter(function (sample) {
      return selectedTargetIds.has(sample.targetId);
    });
    const domain = getDomain(visibleSamples, settings);
    const allLatency = visibleSamples.filter(function (sample) {
      return (
        sample.responseReadable === true &&
        Number.isFinite(sample.durationMs) &&
        sample.durationMs >= 0
      );
    });
    const overallStats = monitorCore.calculateStatistics(visibleSamples);
    const budget = getBudgetedPoints(
      visibleSamples,
      Math.max(1, targets.length)
    );
    const series = targets.map(function (target, index) {
      const points = visibleSamples
        .filter(function (sample) {
          return (
            sample.targetId === target.id &&
            sample.responseReadable === true &&
            Number.isFinite(sample.durationMs) &&
            sample.durationMs >= 0
          );
        })
        .map(function (sample) {
          return {
            time: getSampleTimestamp(sample),
            durationMs: sample.durationMs,
            category: sample.category,
          };
        })
        .filter(function (point) {
          return Number.isFinite(point.time);
        })
        .sort(function (left, right) {
          return left.time - right.time;
        });

      return {
        targetId: target.id,
        label: target.name,
        color: SERIES_COLORS[index],
        dash: SERIES_DASHES[index],
        points: createBuckets(points, budget, domain),
        statistics: monitorCore.calculateStatistics(
          visibleSamples.filter(function (sample) {
            return sample.targetId === target.id;
          })
        ),
      };
    });

    return {
      type: "duration",
      domain,
      yDomain: {
        min: 0,
        max: Math.max(
          1,
          overallStats.p95DurationMs || 1,
          ...allLatency.map(function (sample) {
            return sample.durationMs;
          })
        ),
      },
      averageDurationMs: overallStats.averageDurationMs,
      p95DurationMs: overallStats.p95DurationMs,
      sampleCount: overallStats.sampleCount,
      series,
      empty: allLatency.length === 0,
      aggregatePointCount: series.reduce(function (total, item) {
        return total + item.points.filter(function (point) {
          return point.isAggregate;
        }).length;
      }, 0),
    };
  }

  function computeSuccessTrend(options) {
    const settings = options || {};
    const monitorCore = getMonitorCore(settings);
    const filteredSamples = (
      Array.isArray(settings.samples) ? settings.samples : []
    ).filter(function (sample) {
      return sample.category !== "aborted";
    });
    const targets = getSeriesTargets(filteredSamples, settings.targets);
    const selectedTargetIds = new Set(
      targets.map(function (target) {
        return target.id;
      })
    );
    const allSamples = filteredSamples.filter(function (sample) {
      return selectedTargetIds.has(sample.targetId);
    });
    const domain = getDomain(allSamples, settings);
    const budget = getBudgetedPoints(allSamples, Math.max(1, targets.length));
    const series = targets.map(function (target, index) {
      const points = allSamples
        .filter(function (sample) {
          return sample.targetId === target.id;
        })
        .map(function (sample) {
          return {
            time: getSampleTimestamp(sample),
            durationMs: sample.durationMs,
            category: sample.category,
          };
        })
        .filter(function (point) {
          return Number.isFinite(point.time);
        })
        .sort(function (left, right) {
          return left.time - right.time;
        });
      const targetSamples = allSamples.filter(function (sample) {
        return sample.targetId === target.id;
      });

      return {
        targetId: target.id,
        label: target.name,
        color: SERIES_COLORS[index],
        dash: SERIES_DASHES[index],
        points: createBuckets(points, budget, domain),
        statistics: monitorCore.calculateStatistics(targetSamples),
      };
    });

    return {
      type: "success",
      domain,
      yDomain: {
        min: 0,
        max: 100,
      },
      sampleCount: allSamples.length,
      lowSampleWarning: allSamples.length < MIN_SUCCESS_SAMPLES,
      series,
      empty: allSamples.length === 0,
      aggregatePointCount: series.reduce(function (total, item) {
        return total + item.points.filter(function (point) {
          return point.isAggregate;
        }).length;
      }, 0),
    };
  }

  function createLinePath(points, mapX, mapY, getValue) {
    if (!Array.isArray(points) || points.length === 0) {
      return "";
    }

    const valueReader =
      typeof getValue === "function"
        ? getValue
        : function (point) {
            return point.durationMs;
          };

    return points
      .map(function (point, index) {
        const x = mapX(point.time);
        const y = mapY(valueReader(point));
        return (index === 0 ? "M" : "L") + x + " " + y;
      })
      .join(" ");
  }

  function shortenChartLabel(value, maxLength) {
    const characters = Array.from(String(value || ""));
    if (characters.length <= maxLength) {
      return characters.join("");
    }
    return characters.slice(0, Math.max(1, maxLength - 1)).join("") + "…";
  }

  function formatChartTime(time, compact) {
    const date = new Date(time);
    if (!compact) {
      return date.toLocaleString("zh-CN", { hour12: false });
    }
    const pad = function (value) {
      return String(value).padStart(2, "0");
    };
    return (
      pad(date.getMonth() + 1) +
      "/" +
      pad(date.getDate()) +
      " " +
      pad(date.getHours()) +
      ":" +
      pad(date.getMinutes())
    );
  }

  function createSvgElement(documentRef, name, attributes, text) {
    const element = documentRef.createElementNS(SVG_NS, name);
    Object.keys(attributes || {}).forEach(function (key) {
      element.setAttribute(key, String(attributes[key]));
    });
    if (text !== undefined) {
      element.textContent = String(text);
    }
    return element;
  }

  function renderSvgChart(svg, model, options) {
    if (!svg || !svg.ownerDocument) {
      throw new TypeError("SVG 容器无效");
    }

    const settings = options || {};
    const documentRef = svg.ownerDocument;
    const compact = settings.compact === true;
    const width = compact ? 390 : 720;
    const height = compact ? 390 : 300;
    const plot = {
      left: compact ? 68 : 58,
      right: compact ? 374 : 702,
      top: 30,
      bottom: compact ? 250 : 238,
    };
    const yMin = model.yDomain.min;
    const yMax = Math.max(model.yDomain.max, yMin + 1);
    const mapX = function (time) {
      const ratio =
        (time - model.domain.start) /
        Math.max(1, model.domain.end - model.domain.start);
      return plot.left + Math.max(0, Math.min(1, ratio)) * (plot.right - plot.left);
    };
    const mapY = function (value) {
      const ratio = (value - yMin) / (yMax - yMin);
      return plot.bottom - Math.max(0, Math.min(1, ratio)) * (plot.bottom - plot.top);
    };

    svg.replaceChildren();
    svg.setAttribute("viewBox", "0 0 " + width + " " + height);
    svg.setAttribute("role", "img");
    svg.setAttribute(
      "aria-label",
      model.type === "duration"
        ? "HTTP 请求耗时趋势图"
        : "HTTP 请求成功率趋势图"
    );
    svg.append(
      createSvgElement(
        documentRef,
        "title",
        {},
        model.type === "duration"
          ? "HTTP 请求耗时趋势"
          : "HTTP 请求成功率趋势"
      ),
      createSvgElement(
        documentRef,
        "desc",
        {},
        settings.description ||
          "图表显示浏览器 Fetch 应用层观测，不代表 Ping、RTT 或网络丢包率。"
      )
    );

    if (model.empty) {
      svg.append(
        createSvgElement(
          documentRef,
          "text",
          {
            x: width / 2,
            y: height / 2,
            "text-anchor": "middle",
            class: "monitor-chart-empty",
          },
          "所选范围内没有可绘制的有效样本"
        )
      );
      return;
    }

    [0, 0.5, 1].forEach(function (ratio) {
      const y = plot.bottom - ratio * (plot.bottom - plot.top);
      const value = yMin + ratio * (yMax - yMin);
      svg.append(
        createSvgElement(documentRef, "line", {
          x1: plot.left,
          x2: plot.right,
          y1: y,
          y2: y,
          class: "monitor-chart-grid",
        }),
        createSvgElement(
          documentRef,
          "text",
          {
            x: plot.left - 8,
            y: y + 4,
            "text-anchor": "end",
            class: "monitor-chart-axis-label",
          },
          Math.round(value) + (model.type === "success" ? "%" : " ms")
        )
      );
    });

    svg.append(
      createSvgElement(
        documentRef,
        "text",
        {
          x: plot.left,
          y: plot.bottom + 20,
          class: "monitor-chart-time-label",
        },
        formatChartTime(model.domain.start, compact)
      ),
      createSvgElement(
        documentRef,
        "text",
        {
          x: plot.right,
          y: plot.bottom + 20,
          "text-anchor": "end",
          class: "monitor-chart-time-label",
        },
        formatChartTime(model.domain.end, compact)
      )
    );

    if (model.type === "duration") {
      [model.averageDurationMs, model.p95DurationMs].forEach(function (
        reference,
        index
      ) {
        if (!Number.isFinite(reference) || reference <= 0) {
          return;
        }
        const y = mapY(reference);
        svg.append(
          createSvgElement(documentRef, "line", {
            x1: plot.left,
            x2: plot.right,
            y1: y,
            y2: y,
            class:
              "monitor-chart-reference " +
              (index === 0 ? "is-average" : "is-p95"),
          }),
          createSvgElement(
            documentRef,
            "text",
            {
              x: plot.right,
              y: y - 4,
              "text-anchor": "end",
              class: "monitor-chart-reference-label",
            },
            (index === 0 ? "平均 " : "P95 ") +
              Math.round(reference) +
              " ms"
          )
        );
      });
    }

    model.series.forEach(function (series, seriesIndex) {
      const valueReader =
        model.type === "success"
          ? function (point) {
              return point.successRate;
            }
          : function (point) {
              return point.durationMs;
            };
      const path = createLinePath(series.points, mapX, mapY, valueReader);

      if (path) {
        const pathElement = createSvgElement(documentRef, "path", {
          d: path,
          fill: "none",
          stroke: series.color,
          "stroke-width": 2.2,
          "stroke-dasharray": series.dash,
          class: "monitor-chart-series",
        });
        pathElement.append(
          createSvgElement(documentRef, "title", {}, series.label)
        );
        svg.append(pathElement);
      }

      series.points.forEach(function (point) {
        const x = mapX(point.time);
        const y = mapY(
          model.type === "success" ? point.successRate : point.durationMs
        );

        if (point.isAggregate) {
          svg.append(
            createSvgElement(documentRef, "rect", {
              x: x - 3,
              y: y - 3,
              width: 6,
              height: 6,
              fill: series.color,
              class: "monitor-chart-point is-aggregate",
            })
          );
        } else {
          svg.append(
            createSvgElement(documentRef, "circle", {
              cx: x,
              cy: y,
              r: 2.8,
              fill: series.color,
              class: "monitor-chart-point",
            })
          );
        }
      });

      svg.append(
        createSvgElement(
          documentRef,
          "text",
          {
            x: compact
              ? plot.left
              : plot.left + (seriesIndex % 3) * 210,
            y: compact
              ? plot.bottom + 38 + seriesIndex * 18
              : 268 + Math.floor(seriesIndex / 3) * 16,
            class: "monitor-chart-legend-label",
          },
          seriesIndex +
            1 +
            ". " +
            shortenChartLabel(series.label, compact ? 20 : 28) +
            (series.dash ? "（虚线）" : "（实线）") +
            (series.points.some(function (point) {
              return point.isAggregate;
            })
              ? "（聚合）"
              : "")
        )
      );
    });
  }

  const NetworkMonitorChart = {
    MAX_CHART_POINTS,
    MAX_SERIES,
    MIN_SUCCESS_SAMPLES,
    createBuckets,
    computeDurationTrend,
    computeSuccessTrend,
    createLinePath,
    shortenChartLabel,
    renderSvgChart,
  };

  globalScope.NetworkMonitorChart = NetworkMonitorChart;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = NetworkMonitorChart;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
