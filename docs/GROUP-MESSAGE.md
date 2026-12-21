# 发群里的消息（可直接复制）

---

各位，Sprint 2 **最终整合版**已经在 `feature/Jimmy_HomeAndReminders` 的 `sprint2/frontend/`，个人记录在 `sprint2/Task-Jimmy/`，并已同步到 GitHub Pages。拆分后我负责的故事是 **US02 #IL4S8T — Respond to habit reminders after meals and workouts**（旧 #IL46X7 保留为历史；旧 AC2→US02-AC1、旧 AC3→US02-AC2、BR07–BR09→US02-AC3；原 Task #IL4DCP 现在挂在 #IL4S8T 下；US01/US03/US04 的编号待团队关联）：

- **主入口（真实 localStorage，新浏览器从空开始）：** https://1212-ajx.github.io/healthhub-sprint2-demo/
- **固定历史样例（看日历/进度、截图用）：** https://1212-ajx.github.io/healthhub-sprint2-demo/?demo=sample
- **旧 AC1 / AC3 沙盘 + 调试开关（路径名保留）：** https://1212-ajx.github.io/healthhub-sprint2-demo/?demo=ac&dev=1
- **调试工作台（真实存储）：** https://1212-ajx.github.io/healthhub-sprint2-demo/?dev=1
- **自动化测试：446/446** → https://1212-ajx.github.io/healthhub-sprint2-demo/tests/

本版内容：团队总代码（256/256）+ 兰 `Task-Alex` 的 `real-store.js` @ `827f4d4`（73 条存储测试接入后 329/329）+ 我补的联调 87 条 + US02 专项 30 条（合计 446/446）。正式入口已改用兰的真实 localStorage 适配器；`?demo=ac` / `?demo=sample` 是独立 key 的固定演示数据，不会覆盖正式记录。

本轮保留/修复：
- 达标仍显示 **0 left**（BR05 / AC5）；切日历月份时 Today 仍按今天（Today 按钮回到当天）
- 两个习惯都开餐后提醒：A 打卡失败、B 成功不再清掉 A 的 Retry；首页与提醒弹窗都保留各自的失败请求
- 今日计划训练补上 **Log actual**：用原记录 ID 补录实际时长，仍只有一条记录，差值 −10，仅首次完成可提醒
- 贺的 QA 两条 Partial 已补：**B-06** 已完成训练卡新增 **Edit actual**（同 ID、单行、不重复提醒）；**B-01** Check in 现在显示 **Saving…** 约 0.6 秒并禁用重复提交，连点只产生一次保存
- 兰 US03 的 **BR15** 前端缺口已补：Undo 写入失败时保留原记录 ID 和计数，显示持久的 **Retry undo**；之后新增 B 再重试仍只删原记录 A，不会误删 B

US02-AC1–AC3 证据表、演示词与问答在 `sprint2/Task-Jimmy/US02.md`；手动 AC1–AC5、多习惯失败重试、餐食保存失败/重试/编辑、计划完成和跳过的实测记录在 `sprint2/Task-Jimmy/evidence/`；集成说明在 `sprint2/Task-Jimmy/integration.md`。请贺按同一个提交做独立复测、两位同学帮忙评审 MR。

- 复现说明：`sprint2/frontend/README.md`
- 接口：`docs/API-CONTRACT.md`　·　组件：`docs/COMPONENTS.md`
- 演示源码镜像：https://github.com/1212-AJX/healthhub-sprint2-demo
- Gitee 分支：https://gitee.com/CDUT-Sino-British/l5c3team-2/tree/feature/Jimmy_HomeAndReminders/sprint2/frontend
