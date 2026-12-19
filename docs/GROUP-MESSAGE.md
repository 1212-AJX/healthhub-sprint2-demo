# 发群里的消息（可直接复制）

---

各位，Sprint 2 的前端骨架 + 公共组件已经推到 `feature/Jimmy_HomeAndReminders`（commit `2380178`）：

- 目录：`sprint2/frontend/`
- 看效果：`cd sprint2/frontend` → `python -m http.server 8000` → http://localhost:8000/
- 组件清单：`docs/COMPONENTS.md`　·　设计 tokens：`styles/tokens.css`（v3 那套 paper · pine · sunrise）
- 给兰的接口清单：`docs/API-CONTRACT.md`
- 截图：`docs/screenshot-app-home.png`

公共组件（大家直接复用，不要再另起一套颜色/圆角/字号）：
`Button`、`Field / Input`、`Stepper`、`Card / HabitCard`、`ProgressSegments`、`GoalDayChip`、`SegmentedControl`、`BottomSheet（Reminder）`、`Dialog（Skip）`、`Toast`、`TabBar`、`ArtTile`。

代码在 `src/components.js`，六个屏在 `src/screens.js`，现在是 `src/store.js` 的 mock 数据（60/60 逻辑断言通过，浏览器打开 `tests/` 可看）。
兰的接口到了我只换 adapter，页面组件不动 —— 你们表单/进度卡可以先用我的组件和 tokens。

分支：https://gitee.com/CDUT-Sino-British/l5c3team-2/tree/feature/Jimmy_HomeAndReminders/sprint2/frontend
