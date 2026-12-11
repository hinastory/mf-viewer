from pathlib import Path
import csv

def summarize_csv(path: Path) -> dict[str, int]:
    """CSVファイルの行数と列数を集計するサンプル関数"""
    with path.open(encoding="utf-8", newline="") as f:
        rows = list(csv.reader(f))
    if not rows:
        return {"rows": 0, "columns": 0}
    return {"rows": len(rows) - 1, "columns": len(rows[0])}

if __name__ == "__main__":
    target = Path("../data/metrics.csv")
    print(summarize_csv(target))
