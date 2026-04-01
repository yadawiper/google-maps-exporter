# Google Maps Business Exporter

Chrome 扩展，一键将 Google Maps 搜索结果中的企业信息导出为 **CSV** 或 **JSON** 文件。

## 可导出字段

| 字段 | 说明 |
|------|------|
| 名称 | 企业名称 |
| 评分 | Google 评分（如 4.5） |
| 评价数 | 评价条数 |
| 类型 | 企业类别（如餐厅、酒店） |
| 地址 | 街道地址 |
| 电话 | 联系电话 |
| 网站 | 官方网站 |
| 营业时间 | 当前营业状态 |
| Google Maps 链接 | 直达链接 |

## 安装方法

1. 打开 Chrome，地址栏输入 `chrome://extensions/`
2. 右上角开启 **开发者模式**
3. 点击 **加载已解压的扩展程序**
4. 选择本目录（`google-maps-exporter/`）
5. 扩展图标出现在工具栏即安装完成

## 使用方法

1. 打开 [Google Maps](https://www.google.com/maps)
2. 搜索任意关键词，如 `上海 咖啡馆` 或 `Beijing restaurants`
3. 等搜索结果列表出现后，点击工具栏中的扩展图标
4. 点击 **开始抓取** — 扩展会自动滚动并收集所有结果
5. 完成后点击 **导出 CSV** 或 **导出 JSON**

## 注意事项

- Google Maps 的 DOM 结构由 Google 控制，可能随时更新导致解析失败。
  若数据为空，请提 issue 或更新 `content.js` 中的选择器。
- 本工具仅供学习和合理的商业调研使用，请遵守 Google 服务条款。
- 抓取大量数据时建议适当降速，避免触发风控。

## 文件结构

```
google-maps-exporter/
├── manifest.json   # MV3 配置
├── background.js   # Service Worker（消息中转）
├── content.js      # 页面注入脚本（数据提取）
├── popup.html      # 弹出窗口 UI
├── popup.js        # 弹出窗口逻辑 + 导出
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```
