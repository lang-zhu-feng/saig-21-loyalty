# 模型、运行依赖与服务

本项目使用明确的计分、核销、授权与统计规则。没有机器学习推理、模型 API 或模型权重。无须下载、安装或配置权重，无模型许可、模型密钥或在线推理费用。未接入 DeepSeek。应用启动和会员业务不依赖外部地图。

| 用途 | 提供方、版本及许可 | 安装与降级 |
|---|---|---|
| 应用 | [Python Software Foundation · CPython](https://www.python.org/downloads/) 3.11 以上，测试用 3.12，见 [PSF License](https://docs.python.org/3/license.html)。标准库 [sqlite3](https://docs.python.org/3/library/sqlite3.html) 使用 [SQLite](https://www.sqlite.org/copyright.html) 公有领域引擎，版本随解释器。 | 系统 Python 或容器内官方 [python:3.12-slim](https://hub.docker.com/_/python) 基础镜像。依赖标准库，无需 pip。 |
| 可选验收 | [Node.js 24](https://nodejs.org/en/download) 使用 [Node 许可](https://github.com/nodejs/node/blob/main/LICENSE)。[Microsoft Playwright 1.62.1](https://www.npmjs.com/package/playwright/v/1.62.1) 使用 [Apache-2.0](https://github.com/microsoft/playwright/blob/main/LICENSE)。[Edge](https://www.microsoft.com/edge/download) 依微软浏览器许可。 | 测试机上的 Node、项目 node_modules 和系统浏览器。版本见 package.json 及实测 JSON。无这些组件仍可运行网页。 |

## 只在主动操作时使用的位置功能

- 地图由浏览器按用户选择请求 [OpenStreetMap 标准图块](https://operations.osmfoundation.org/policies/tiles/)，使用标准 XYZ 路径与 Web Mercator 投影，图块实时更新，无固定数据版本。数据 © OpenStreetMap 贡献者，遵循 [ODbL 及署名要求](https://www.openstreetmap.org/copyright)。采用页面内原生脚本，无地图 SDK、API 密钥、批量下载或预置图块。加载会向图块服务透露访问网络地址、来源和浏览视野。不可用时可手动填写已核实的 WGS84 营业坐标。
- [浏览器 Geolocation](https://www.w3.org/TR/geolocation/) 由操作系统和浏览器实现。仅在顾客主动请求并允许后在本页计算直线距离。应用不把精确设备位置传给后端、地图或导航，不存轨迹。定位服务自身的网络行为由设备和浏览器权限控制。无法定位可按公开营业地址找店。
- [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started) 使用 api=1 的 directions 链接，顾客点导航才离开本站，参数仅含公开目的地。该服务适用 [Google Maps 条款](https://www.google.com/help/terms_maps/)，未部署 SDK 或路线服务。地区、网络和设备可能影响可用性，导航页自行决定是否请求起点。无导航仍可查看地址。
- 本次隔离测试禁止外发，未向这些外部地图服务提交数据，未验真实图块或外部导航。运行时不加载在线字体、分析脚本或消息平台。
