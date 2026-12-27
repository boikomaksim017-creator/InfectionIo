WITH recent AS (
  SELECT match_id, player, serial, updated_ms, wave, metrics
  FROM match_performance
  WHERE updated_ms >= 1000*unixepoch('now','-1 hour')
  ORDER BY updated_ms DESC LIMIT 2000
)
SELECT substr(match_id,-4) AS game,
  strftime('%H:%M:%S',updated_ms/1000,'unixepoch') AS utc,
  player AS p, serial, wave, s.value->>0 AS seq, s.value->>1 AS ms,
  CASE s.value->>2 WHEN 0 THEN 'HTTP' WHEN 1 THEN 'D1' WHEN 2 THEN 'RAM'
    WHEN 3 THEN 'WS lost' WHEN 4 THEN 'HTTP lost' WHEN 5 THEN 'WS stale' ELSE 'HTTP stale' END AS path,
  nullif(s.value->>3,-1) AS srv, nullif(s.value->>4,-1) AS verify_ms,
  nullif(s.value->>5,-1) AS wait_ms, nullif(s.value->>6,-1) AS read_ms,
  nullif(s.value->>7,-1) AS claim_ms, nullif(s.value->>8,-1) AS journal_ms,
  s.value->>9 AS warm, s.value->>10 AS reason,
  nullif(s.value->>11,-1) AS parse_ms, nullif(s.value->>12,-1) AS apply_ms,
  nullif(s.value->>13,-1) AS gap, s.value->>15 AS actor
FROM recent JOIN json_each(metrics,'$.spikes') AS s
ORDER BY updated_ms DESC, s.key DESC LIMIT 40;
