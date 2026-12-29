# Final Report PDF builder

从 `docs/report/` 的七份 Markdown 生成

`03_Submission/CS385_Final_Report_Team14.pdf`

（A4，含标题页、Abstract 单独页、目录、页脚页码、PDF 书签、当前 4 张界面截图与 Mermaid 渲染的 ER 图）。

## 依赖

- Node.js 20/22（或任何满足 `package.json` 的 Node）与 npm
- Python 3.10+ 与 pip
- 本机 Google Chrome（默认路径：Windows `C:\Program Files\Google\Chrome\Application\chrome.exe`，macOS `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`，Linux `/usr/bin/google-chrome`；可用 `CHROME_PATH` 覆盖）
- `node` 不在 PATH 时可设 `NODE_EXECUTABLE`

## 生成

在本目录下执行：

```bash
npm install
python -m pip install -r requirements.txt
python build_report.py
```

Windows 上若 `python` 不在 PATH，可用 `py -3 build_report.py`。

脚本会在 `.build/` 写入两轮中间 HTML/PDF，最终覆盖 `03_Submission/CS385_Final_Report_Team14.pdf`，并打印页数与目录映射结果。

## 改了报告内容之后

1. 改 `../00-abstract.md` … `../06-evaluation.md`（`## 写作说明` 为内部备注，生成时会自动删掉，不进 PDF）。
2. 若改了 `03-design.md` 里的 `mermaid` ER 图，先执行 `node render-mermaid.mjs` 重画 `assets/er-diagram.png`，再跑 `python build_report.py`。
3. 目录页码由脚本两遍渲染自动回填；`docs/report/06-evaluation.md` 的 `## 写作说明` 里记录了当前页数（38 页）与仍待回填项。
4. 截图在 `../../screenshots/`，标题页图标在 `../../../client/assets/icon.png`；换图后直接重跑即可。

当前页数 42 页（含标题页，12-29 增补 Section 7 并加入学习包 / 双语实现小节、Table 5.12 与缺陷 5.3.6），高于团队计划的 20–25 页目标；如需压缩，优先裁减测试用例明细表（5.2）或数据库逐字段表（3.4），而不是删掉结果与限制说明。
