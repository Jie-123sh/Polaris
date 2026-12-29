#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把仓库 / 提交目录里的日志与各类报告镜像到 05_Final_Project/04_Logs（顶层阅读入口）。

正本仍在 02_Workspace/docs/logs、docs/report 与 03_Submission；
本脚本只负责拷一份到顶层，方便像其它学科一样在 05_Final_Project 里直接点开。
用法：cd 02_Workspace && python scripts/sync-top-logs.py
"""
from __future__ import annotations

import shutil
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]          # 02_Workspace
PROJECT = ROOT.parent                               # 05_Final_Project
DEST = PROJECT / "04_Logs"

SRC_LOGS = ROOT / "docs" / "logs"
SRC_REPORT_MD = ROOT / "docs" / "report"
SRC_FINAL_PDF = ROOT / "03_Submission" / "CS385_Final_Report_Team14.pdf"
SRC_PROGRESS = PROJECT / "03_Submission" / "00_Progress_Report_Archive"
SRC_INDIVIDUAL = PROJECT / "03_Submission" / "07_Individual_Reports"


def reset_dir(path: Path) -> None:
    if path.exists():
        shutil.rmtree(path)
    path.mkdir(parents=True, exist_ok=True)


def copy_dir(src: Path, dst: Path, pattern: str | None = None) -> int:
    reset_dir(dst)
    n = 0
    for p in sorted(src.iterdir()):
        if p.is_dir():
            if pattern is None:
                shutil.copytree(p, dst / p.name)
                n += sum(1 for f in (dst / p.name).rglob("*") if f.is_file())
        elif pattern is None or p.match(pattern):
            shutil.copy2(p, dst / p.name)
            n += 1
    return n


def main() -> int:
    DEST.mkdir(parents=True, exist_ok=True)
    legacy = DEST / "report"
    if legacy.exists():
        shutil.rmtree(legacy)
    counts = {}
    counts["daily"] = copy_dir(SRC_LOGS, DEST / "daily")
    counts["final"] = copy_dir(SRC_REPORT_MD, DEST / "reports" / "final", "*.md")
    shutil.copy2(SRC_FINAL_PDF, DEST / "reports" / "final" / "CS385_Final_Report_Team14.pdf")
    counts["final"] += 1
    counts["progress"] = copy_dir(SRC_PROGRESS, DEST / "reports" / "progress")
    counts["individual"] = copy_dir(SRC_INDIVIDUAL, DEST / "reports" / "individual")

    daily = DEST / "daily"
    worklogs = sorted(daily.glob("worklog-*.md"))
    n_img = sum(1 for p in daily.rglob("*") if p.suffix.lower() == ".png")
    shot_dirs = sorted(p.name for p in (daily / "shots").glob("*") if p.is_dir()) if (daily / "shots").exists() else []
    shot_list = "、".join(f"`shots/{d}/`" for d in shot_dirs) or "（暂无）"
    first_day = worklogs[0].stem.replace("worklog-", "")
    last_day = worklogs[-1].stem.replace("worklog-", "")

    n_report_md = len(list((DEST / "reports" / "final").glob("*.md")))
    n_progress = len(list((DEST / "reports" / "progress").glob("*")))
    n_individual = len(list((DEST / "reports" / "individual").glob("*")))

    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    readme = f"""# 04_Logs — Polaris 日志与报告（顶层入口）

> CS385FZ Mobile Application Development · Team 14 · 2026-27 S1

顶层放一份好翻的副本，和其它学科的 `04_Logs` 对齐。**正本在 `02_Workspace/` 与 `03_Submission/` 里**，
这里的东西全部由 `02_Workspace/scripts/sync-top-logs.py` 生成，不要手改；要改去正本改完重跑脚本。

上次同步：{now}（日志 {len(worklogs)} 篇 + 配图 {n_img} 张；报告 Markdown {n_report_md} 篇 + PDF 1 份；进度报告 {n_progress} 份；个人报告 {n_individual} 份）

```
04_Logs/
├── README.md
├── daily/                 每日开发日志 worklog-YYYY-MM-DD.md + shots/（内嵌截图）
└── reports/
    ├── final/             最终报告：8 节 Markdown 源 + 最终 PDF
    ├── progress/          小组进度报告归档：12-11 / 12-25 / 12-29 中英各一份
    └── individual/        个人报告：Individual Report 与 AI Tool Use Report（docx / pdf）
```

| 位置 | 内容 | 正本 |
|---|---|---|
| `daily/worklog-YYYY-MM-DD.md`（{first_day} ~ {last_day}，共 {len(worklogs)} 篇） | 每日开发日志（一天 04:00 分界） | `02_Workspace/docs/logs/` |
| `daily/` 下的 {shot_list} | 日志内嵌截图 | `02_Workspace/docs/logs/shots/` |
| `reports/final/00-abstract.md` … `07-ai-tools.md` | 最终报告 {n_report_md} 节 Markdown 源 | `02_Workspace/docs/report/` |
| `reports/final/CS385_Final_Report_Team14.pdf` | 最终报告 PDF（与 `03_Submission/01_Final_Report/` 同一份） | `02_Workspace/03_Submission/` |
| `reports/progress/Group14_Report_YYYYMMDD_CN.docx` / `_EN.docx` | 历次小组进度报告（{n_progress} 份） | `03_Submission/00_Progress_Report_Archive/` |
| `reports/individual/` | Individual Report 与 AI Tool Use Report（{n_individual} 份） | `03_Submission/07_Individual_Reports/` |

## 重新同步

```bash
cd 02_Workspace
python scripts/sync-top-logs.py
```

项目计划、评分自查、可用性素材等其它文档仍在 `02_Workspace/docs/`（`team-plan.md`、`rubric-checklist.md`、`report-outline.md` 等）；正式提交件仍在 `03_Submission/`（原目录不动）。
"""
    (DEST / "README.md").write_text(readme, encoding="utf-8")
    print(f"synced -> {DEST}: {counts}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
