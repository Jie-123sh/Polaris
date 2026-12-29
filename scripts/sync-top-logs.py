#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把仓库里的日志与报告同步到 05_Final_Project/04_Logs（顶层阅读入口）。

正本仍在 02_Workspace/docs/logs 与 docs/report；本脚本只负责拷一份到顶层，
方便像其它学科一样在 05_Final_Project 里直接点开。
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
SRC_REPORT = ROOT / "docs" / "report"
SRC_PDF = ROOT / "03_Submission" / "CS385_Final_Report_Team14.pdf"


def sync_tree(src: Path, dst: Path) -> int:
    """镜像拷贝目录（目标里多出来的旧文件删掉）。"""
    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(src, dst)
    return sum(1 for p in dst.rglob("*") if p.is_file())


def main() -> int:
    daily = DEST / "daily"
    report = DEST / "report"
    DEST.mkdir(parents=True, exist_ok=True)

    n_logs = sync_tree(SRC_LOGS, daily)
    report.mkdir(parents=True, exist_ok=True)
    for old in report.glob("*.md"):
        old.unlink()
    n_md = 0
    for md in sorted(SRC_REPORT.glob("*.md")):
        shutil.copy2(md, report / md.name)
        n_md += 1
    pdf_name = "CS385_Final_Report_Team14.pdf"
    shutil.copy2(SRC_PDF, report / pdf_name)

    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    worklogs = sorted(daily.glob("worklog-*.md"))
    n_img = sum(1 for p in daily.rglob("*") if p.suffix.lower() == ".png")
    shot_dirs = sorted(p.name for p in (daily / "shots").glob("*") if p.is_dir()) if (daily / "shots").exists() else []
    shot_list = "、".join(f"`shots/{d}/`" for d in shot_dirs) or "（暂无）"
    first_day = worklogs[0].stem.replace("worklog-", "")
    last_day = worklogs[-1].stem.replace("worklog-", "")
    readme = f"""# 04_Logs — Polaris 日志与报告（顶层入口）

> CS385FZ Mobile Application Development · Team 14 · 2026-27 S1

顶层放一份好翻的副本，和其它学科的 `04_Logs` 对齐。**正本在 git 仓库 `02_Workspace/` 里**，
这里的东西由 `02_Workspace/scripts/sync-top-logs.py` 生成，不要手改；要改去仓库改完重跑脚本。

上次同步：{now}（日志 {len(worklogs)} 篇 + 配图 {n_img} 张；报告 {n_md} 篇 Markdown + 1 份 PDF）

```
04_Logs/
├── daily/        worklog-YYYY-MM-DD.md + shots/（日志里的截图，路径与仓库内一致）
└── report/       00-abstract … 07-ai-tools + 最终报告 PDF
```

| 位置 | 内容 | 正本 |
|---|---|---|
| `daily/worklog-YYYY-MM-DD.md`（{first_day} ~ {last_day}，共 {len(worklogs)} 篇） | 每日开发日志（一天 04:00 分界） | `02_Workspace/docs/logs/` |
| `daily/` 下的 {shot_list} | 日志内嵌截图 | `02_Workspace/docs/logs/shots/` |
| `report/00-abstract.md` … `07-ai-tools.md` | 报告 8 节 Markdown 源 | `02_Workspace/docs/report/` |
| `report/{pdf_name}` | 最终报告 PDF（与 `03_Submission/01_Final_Report/` 同一份） | `02_Workspace/03_Submission/` |

## 重新同步

```bash
cd 02_Workspace
python scripts/sync-top-logs.py
```

项目计划、评分自查、可用性素材等其它文档仍在 `02_Workspace/docs/`（`team-plan.md`、`rubric-checklist.md`、`report-outline.md` 等）；提交件在 `03_Submission/`。
"""
    (DEST / "README.md").write_text(readme, encoding="utf-8")
    print(f"synced -> {DEST}: files={n_logs}, report_md={n_md}, pdf=1")
    return 0


if __name__ == "__main__":
    sys.exit(main())
