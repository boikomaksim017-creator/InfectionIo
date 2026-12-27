SELECT substr(match_id,-4) AS game, player AS p, serial, build,
  strftime('%H:%M:%S',max(updated_ms)/1000,'unixepoch') AS utc,
  round(avg(metrics->>'avg')) AS fps,
  round(avg(metrics->>'rtt'),1) AS ping, max(metrics->>'rttMax') AS peak,
  sum(metrics->>'spikeCount') AS slow, sum(metrics->>'warm') AS warm,
  sum(metrics->>'rejected') AS conflicts,
  sum(metrics->>'actor') AS actor, sum(metrics->>'ram') AS ram,
  sum((metrics->>'ws')-(metrics->>'ram')) AS journal,
  sum(metrics->>'http') AS http, sum(metrics->>'errors') AS errors
FROM match_performance
WHERE updated_ms >= 1000*unixepoch('now','-1 hour')
GROUP BY match_id,serial,player,build
ORDER BY max(updated_ms) DESC LIMIT 12;
