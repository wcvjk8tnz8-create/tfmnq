# WPAC 分海域 ACE 与国际日期变更线

## 使用方式

点击主界面底部 **「展开台风列表」**，在 **风季回顾的下方** 保留唯一一块 **海域 ACE**：南海、远洋（160°E–180°）、吕宋以东、泰国湾、东海及其他西太。按选定自然年显示该年已归档记录的海域贡献，跨年气旋只取那年的入账段。**删除了记录窗口上方的重复卡片，也不再在每条台风记录、活跃详情或单台风回顾后附加分海域文字。**

顶部 ACE 恢复为 **`当前模拟洋区 ACE / 全球 ACE`**（两项均按当前自然年）：前项跟随正在模拟的 `env.basin`，不跟随选中的单个台风或正在回看的历史风季；后项为全部洋区合计。例如 `ACE 11.77 / 63.23`。原 WPAC 和全球总量按原算法一起统计，分海域只是明细，不重复加进总量。

五个用户指定海域：

- **吕宋以东**：121°E≤经度<160°E、5°N≤纬度<35°N，排除下列三个小海域。
- **160°E–180°远洋**：160°E≤经度<180°，且属于现有 WPAC。用户已确认最初的“160W”应为 160E。
- **南海**、**泰国湾**、**东海**：下列简化多边形。
- **其他西太**：现有 WPAC 内其余位置，不遗漏高纬、近赤道或不在上述范围的入账点。
- **未分区／旧档**：旧记录缺少入账位置、或旧账本比仍保留的点更完整时，明确列出余额，不把整条生命史硬塞到生成地或末态位置。

这些是游戏统计的互斥展示分区，不是法律、领海或航海界线。优先级为 **泰国湾 → 南海 → 东海 → 160°E–180° → 吕宋以东 → 其他西太**；边界点按此顺序分配。南海包括北部湾；陆上仍保持原 ACE 入账规则，按所在展示分区分类，不为此改变物理或删减 ACE。

### 简化多边形顶点 `[经度,纬度]`

泰国湾：

```text
[99,13.8],[100.8,13.8],[102.9,12.2],[104.7,8.6],[102.2,6.1],[99.6,7]
```

南海：

```text
[100,6],[104,1],[109.5,0],[116.8,4],[119.8,10],[120.5,14],
[121.2,19],[121,22],[116,23],[109,21.8],[107.5,21.7],
[105.7,19],[107.5,16],[108.5,12],[106,9.5],[104.7,8.6],[102.2,6.1]
```

东海：

```text
[120,30],[121,25.3],[122,24],[123.8,24],[125.2,25],[127.8,26.3],
[129.5,28],[131,31.3],[129.7,32.5],[128.6,33.3],[127,34.5],[122,34.5]
```

## 统计守恒与旧数据

- 原 `basinOf`、`basinAce`、`totalAce`、JTWC 风速和六小时报点算法保持不变；首个达标报点仍立即完整入账。
- 每次 `_book` 仅把同一笔原 ACE 增量追加到 `aceByWpacRegionYear[year][region]`，并在 `acePoints` 存入当时 `basin/wpacRegion`。跨海域后的新增入账归新海域，过去的贡献不搬家。
- 气旋消散后分区账转到 `aceDoneByWpacRegionYear` 一次，HIST 不再另加；裁剪归档记录不会让分区 ACE 丢失。跨年／切换年份／重置同步清空相关已完成账本。
- 有旧 `acePoints` 时按各点实际年份和位置回算；缺位置明确进入“未分区／旧档”。有新账时不再叠加历史点。
- 两位小数展示用最大余数法分配，显示的所有分区行之和严格等于原有 WPAC 合计。未经舍入的内部增量保留；仅显示对齐，不修改原总量。

## 曲折国际日期变更线

地图、年度回顾／ACE 热力图、单气旋路径图及使用共享地理格网的回顾视图共用 `INTL_DATE_LINE_PATH`。橙色虚线表示 **国际日期变更线（近似）**，包括白令海／阿留申绕行、基里巴斯向东伸至约 150°W、萨摩亚与汤加附近绕行。0–360 连续经度路径在实际投影中裁剪，跨 ±180° 接缝不会连出横穿整张图的线。

**180° 经线仍是西太与中太的气象海盆分界，不跟着民用日期线弯折。**本功能不修改模拟时钟、民用时区、命名移交或 ACE 海盆归属。

数据来源：

- [Natural Earth 10m Geographic Lines v5.0.0](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-geographic-lines/)，`International Date Line` 要素；[原 ZIP](https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_geographic_lines.zip)。公共领域，可修改和再分发。
- [固定版本 GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ace5fed0eaf3c6c03c951e75b439ba8fffbc218e/geojson/ne_10m_geographic_lines.geojson)。原 587 点、5 段，连续化后以 0.05° Douglas–Peucker 简化到 32 顶点，存到 0.001°。这是绘图存储精度，不代表测量精度。
- [NOAA：What is the international date line?](https://oceanservice.noaa.gov/facts/international-date-line.html)：日期线没有统一国际法定地位，各国可自行选择日期一侧。
- [萨摩亚 International Date Line Act 2011](https://mygov.gov.ws/wp-content/uploads/simple-file-list/International-Date-Line-Act-2011.pdf)：确认 2011 年之后萨摩亚在日期线西侧；Natural Earth 地图使用概化路径，不作为法律坐标。

## 验证

```sh
node tests/wpac-regions.cjs
node tests/wpac-records.cjs
node tests/ir-clouds.cjs
node tests/ts-llcc.cjs
node tests/smcy-events.cjs
node tests/warmcore.cjs
```

专项回归覆盖：五海域边界、160E／180E、跨区和跨年拆分、归档／裁剪／重置、旧档兼容、显示守恒、真实 Storm.step 物理／随机／原 ACE 基线、日期线曲折及投影裁剪。测试为离线合成场景，不是对真实台风预报精度的验证。
