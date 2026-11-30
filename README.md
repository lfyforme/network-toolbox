# Network Toolbox

一个使用原生 HTML、CSS 和 JavaScript 构建的轻量网络工具箱，包含：

- 公网 IP 查询
- DNS 查询
- DNS 服务连接诊断
- IPv4 子网计算
- HTTP / HTTPS 连通性检测
- 综合网络诊断与 JSON 报告导出
- 网络质量监测与本地历史存储
- 历史趋势图、时间段对比与 JSON 数据导出

## 项目结构

```text
network-toolbox/
├── docs/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   ├── dns-compare.js
│   ├── dns-diagnostics.js
│   ├── dns-wire.js
│   ├── http-check.js
│   ├── ip-lookup.js
│   ├── network-diagnosis.js
│   ├── network-monitor.js
│   ├── network-monitor-analysis.js
│   ├── network-monitor-chart.js
│   ├── network-monitor-storage.js
│   └── subnet.js
├── tests/
│   ├── dns-compare.test.js
│   ├── dns-diagnostics.test.js
│   ├── dns-wire.test.js
│   ├── http-check.test.js
│   ├── ip-lookup.test.js
│   ├── network-diagnosis.test.js
│   ├── network-monitor.test.js
│   ├── network-monitor-analysis.test.js
│   ├── network-monitor-chart.test.js
│   ├── network-monitor-storage.test.js
│   ├── network-monitor-ui.test.js
│   └── subnet.test.js
├── AGENTS.md
└── README.md
```

`docs` 目录包含可直接部署到 GitHub Pages 的静态网站文件。

## 本地运行

在项目根目录执行：

```bash
python3 -m http.server 8000 --directory docs
```

然后访问 [http://localhost:8000/](http://localhost:8000/)。

这里的 Python 命令只负责提供静态文件，不是项目后端。

## 数据与隐私

- 浏览器会直接向 IPify 和 ipapi.co 请求公网 IP 信息。
- DNS 查询和连接诊断会由浏览器直接发送到 Cloudflare、Google 或 Quad9 的 DNS-over-HTTPS 服务。
- 连接诊断固定查询 `example.com` 的 A 记录，不读取或保存用户公网 IP。
- HTTP 检测会由浏览器直接请求用户输入的网址；查询参数和 fragment 不会写入 LocalStorage。
- 综合诊断会在浏览器中依次复用 DNS、DNS 对比、连接诊断和 HTTP 检测能力，并生成可复制的脱敏报告或本地 JSON 文件。
- 网络监测会定时记录浏览器 Fetch 应用层结果，并通过 IndexedDB 仅保存在当前浏览器。
- 监测历史支持按目标和时间段查询，并使用原生 SVG 展示请求耗时与成功率趋势；超过图表点数预算时会按时间桶聚合。
- 历史查询和两个时间段对比按浏览器本地时区解释时间，并采用“包含开始时间、不包含结束时间”的区间，相邻时间段不会重复统计边界样本。
- 复制报告和 JSON 导出会在浏览器本地完成，并再次移除 URL 查询参数、fragment 和凭据；应用不会自动上传监测记录。
- 监测目标和 `finalUrl` 的路径会保留用于区分接口，请勿在 URL 路径中填写 token 或其他敏感信息。
- 页面仅在 LocalStorage 中保存主题选择，不保存 IP 地址或查询的域名。
- 项目没有自有后端、数据库或额外数据收集。

## 部署

项目不需要构建步骤。GitHub Pages 可将发布源设置为 `main` 分支的 `/docs` 目录。页面中的 CSS 和 JavaScript 使用相对路径，因此可以运行在项目子路径下。

## 运行测试

项目测试使用 Node.js 内置测试运行器，不需要安装依赖：

```bash
node --test tests/*.test.js
```
