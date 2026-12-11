-- DuckDB で分割CSVを直接集計するサンプルクエリ
SELECT
    category,
    COUNT(*) AS format_count,
    ROUND(AVG(ai_readability), 2) AS avg_ai_score,
    ROUND(AVG(human_inspectability), 2) AS avg_human_score
FROM read_csv_auto('../data/metrics.csv')
GROUP BY category
ORDER BY avg_ai_score DESC;
