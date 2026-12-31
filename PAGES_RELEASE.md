# 智慧买房网页版维护说明

网页版复用小程序 1.5.1 的全国和北京宏观数据、指标逻辑、走势图、月供计算和预算模型。可复用模块在 `static/macro/miniapp/` 和 `static/explorer/`。五个入口在电脑顶部、手机底部。北京原有地图、滑动趋势、分位数筛选和付费市场报告在城市的市场分析页与小区详情下方。

## 前端更新

```sh
npm ci --ignore-scripts
npm run build:cloud
npm run build:explorer
python3 scripts/export_ui.py
python3 -m http.server 18876 --bind 127.0.0.1 --directory docs
```

仅将 `docs/` 用作站点根目录，切勿在项目根或数据库目录启动静态服务器。`app.py` 的本地数据工具与 Pages 的数据路径不同。地图代理已允许本机 18876 端口。UI 资源使用内容哈希，历史数据、统计和账号服务按需加载。

## 数据范围和更新顺序

- 北京使用原有 Supabase 邮箱账号、会员码及查看次数。免费至 2026-01-01，默认完整月为 2025-12。按次查询新成交需要在详情页明确选择，查看免费历史、对比和测算均不扣次。付费市场报告在市场分析页单独请求。
- 超级管理员和有效的不限次会员在北京自动显示授权行情、小区榜单、对比和逐套成交。按次会员主动选“查看最新”后才发起计次查询。市场分析单独查询最新报告，管理员进入该页自动加载。切换账号、权限降级或退出时清除内存里的授权数据。
- 北京最新曲线收录至 2026-11-09，11 月为部分月，首页默认聚焦 2026 年 10 月。按完整月份计算排行和涨跌。普通会员的查看次数、兑换方式、有效期和管理员签发方式保持原有规则。
- 小区档案、上海逐套历史与全国住宅目录按已验证账号限流读取。公开站点只分发上海行情汇总、检索索引和全国城市名称。上海样本止于 2025-08-02。新报价与旧成交不可混作同一时间序列。
- 统计解读基于界面可见样本执行。预算由用户主动保存在本机，付费或需登录才能取得的成交价仅供临时试算。微信身份、订单、广告与消息独立于网页账号。网页版 AI 报告复用网页会员授权。
- 价格在导出或服务端读取时按稳定成交编号处理。同笔总价、挂牌和单价共用比例，按元舍入。原库只读，价格处理不保证匿名性，已下载的版本与历史提交仍可能保留原值。更换本地私钥或改变成交编号会破坏跨版本一致性。上海使用已核验的原始快照行号，换库时需先按稳定来源编号核对行号映射。
- 在受信任机器上提供 `PAGES_SOURCE_DB`（核验后的完整源库）和 `PAGES_PRICE_KEY_FILE`（原有私钥文件，权限 0600）。用 `python3 scripts/export_pages_site.py --data-only` 更新北京公开快照，接着运行 `python3 scripts/audit_price_mask.py`。用 `python3 scripts/build_explorer.py "$CITY_CATALOG_PATH"` 更新两城索引和本地私有导入文件。输入目录含 `bj.sqlite3`、`sh.sqlite3` 与 `directory/`。不要把私有库、导入文件、目录压缩包、密钥或完整坐标复制进 Git。
- 私有补充资料由 `scripts/publish_explorer.py --confirm-project "$PROJECT_REF" sh` 和 `bj` 依次导入。先确认覆盖期、主键、数据许可和权限策略。导入按键更新，删除、重排或缩小范围需要额外核对下线记录。不要并行导入两个城市。
- 北京私有事实和日期边界的更新仍需单独处理。已安装价格视图后，增量数据应同步运行 `scripts/cloud_price_mask.py append` 并以 `verify` 核对原库和展示库。缺失映射时查询失败并回滚扣次。仅首次安装使用 `rehearse`、`install`。首次 SQL 安装脚本以已有线上函数的签名为前提。
- 发布北京私有数据后，先运行 `python3 scripts/publish_member_index.py "$CITY_CATALOG_PATH" --source "$PAGES_SOURCE_DB" --confirm-project "$PROJECT_REF" --rehearse`。核对覆盖期、行数和价格指纹后去掉 `--rehearse` 重跑。该命令只在内存合并免费快照和受保护的增量，更新私有库中的城市和小区汇总。数据版本变化后旧汇总自动失效，不能将它们放进 Pages。新快照需同步修改构建和页面中的日期、总数与统计截止月。
- 运行 `python3 scripts/cloud_price_mask.py manifest` 更新历史清单。报告公开片段的最后月份固定在 2025-08，2025-09 起由私有库按权限提供。推送后核对原始内容地址与 Git 文件哈希，设置 `MARKET_PUBLIC_BASE_V2` 为对应提交的 raw GitHub `/docs/` 路径，依次部署 `market-compute` 和 `market-report`。核对匿名、已登录、管理员、权限失效和重试场景。
- 新数据覆盖期变化时同步更新首页口径、发布检查的固定日期和总数、云端权限及回归测试。检查 `npm run test:ui`、`npm run test:permissions`、`npm run test:pages`、`python3 -m unittest discover -s tests`、`python3 scripts/check_public_release.py`。

## 小区 AI 报告

- 小区详情可选择「AI 分析」，对比页选中 2 到 3 个小区或行政区后可选择「AI 对比」。报告使用所选时段的完整月、全部户型与面积。每个对象都要有至少 6 笔成交和 3 个有记录的月份。明细筛选不改变报告口径。
- 访客和普通免费账号只能看到预览。有效会员可分析已获授权的样本，AI 本身不扣查看次数。按次会员需先主动查看对应小区的最新成交，服务端校验本次查看凭据、会员状态和小区主键，最新范围不包含其他小区的参照数据。管理员可手动重新生成。
- 由数据库提供汇总值，Edge 按分档生成模型输入。Cloudflare Worker 仅接收匿名类别、可选分析主题和时间段类型，模型不会收到小区名称、逐笔记录、精确价格、账号或查看凭据。数值描述由服务端生成，模型从可用字段中选择重点，给出风险与核查建议。样本不足、额度用完或模型答复无法验证时保留统计结果。
- 相同版本、范围、时段和样本的报告可复用 30 天，每次读取仍需校验授权。按 UTC 日计算，全站最多发起 80 次新生成，普通会员每人 20 次，管理员只受全站额度限制。生成失败也计入尝试，读取缓存不占生成额度。Cloudflare 账户的免费用量与其他项目共享。调整模型、输出或提示词时检查缓存版本（当前 `oss20-v4`）和 Edge 中的模型显示名称。

### 更新数据

完成上面的北京授权库与两城快照更新后，在受信任机器上设置同一份 `PAGES_PRICE_KEY_FILE`，执行下列命令。先核实数据版本、行数、完整月份及日期范围，确认后再执行最后一行。构建与导入脚本的固定校验值、Edge 的区间长度和前端截止月需随新快照更新。

```sh
python3 scripts/build_insights.py "$CITY_CATALOG_PATH" --source "$PAGES_SOURCE_DB"
python3 scripts/publish_insights.py --confirm-project "$PROJECT_REF" --rehearse
python3 scripts/publish_insights.py --confirm-project "$PROJECT_REF"
```

导入分批校验服务端与本地汇总，全部通过后才切换版本。临时写入函数 `housing_stage_insights` 仅对服务角色开放，结束时删除。北京最新报告还需匹配 `market_dataset` 的版本，失配时停止输出。请勿把生成的汇总文件放在 `docs/` 或提交到 Git。

### 更新推理服务

Cloudflare 使用 `AI` 绑定和 `@cf/openai/gpt-oss-20b`。首次配置时在 Worker 与 Supabase 项目密钥库分别安全写入同一个随机 32 字节十六进制密钥 `INSIGHT_GATE`。仅在 Supabase 密钥库设置 `INSIGHT_URL`，值为该 Worker 的 HTTPS 地址加 `/review`。密钥不得进入前端、命令行参数或仓库。常规更新沿用已保存的密钥。

```sh
npx wrangler deploy -c cloudflare/housing-insight/wrangler.jsonc
npx supabase functions deploy community-insight --use-api --no-verify-jwt --project-ref "$PROJECT_REF"
```

Edge 自行调用 Supabase Auth 校验令牌、已验证邮箱和用户身份。只有服务角色能执行报告函数。上线后核验游客、普通会员、按次会员、管理员、缓存、退出登录与错误回退。
