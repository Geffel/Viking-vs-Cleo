# Season contribution points

Season 2 starts 1 December 2026 at 00:00 Europe/Stockholm and ends 1 March
2027 at 00:00. Later seasons follow March–May, June–August, September–November
and December–February. Boundaries are evaluated at Swedish local midnight.

The existing `profiles.points` field remains the historical kill-based counter
and stops growing when Season 2 begins. Lifetime kills continue to be recorded
in the opponent and combat statistics.
Season counters live under `stats.seasons[seasonId]` in `stats_json`, so the
SQLite schema and existing accounts do not change. Season 1 is historical;
its support contributions cannot be reconstructed. The leaderboard switches
from historical points to the active season's contribution points at the
Season 2 boundary. Previous season counters remain available in profile data.

| Effective contribution | Points |
| --- | ---: |
| Credited kill | 50 |
| Assist within 5 seconds of a kill | 25 |
| Damage to enemy HP | 1 per 5 HP |
| Missing HP restored to an ally | 1 per 5 HP |
| Damage absorbed by an ally's Diora barrier | 1 per 5 HP |
| Extra enemy HP damage caused by an ally's Battle Tonic | 1 per 5 HP |

The five HP counters store raw values; each category is rounded down only when
displaying points. Self-healing and self-shielding do not score. Overkill,
overhealing, an unused barrier and a buff without extra HP damage do not score.
An assist is awarded once per player per kill for recent damage to the victim
or effective support to the killer. The server records the events and owns the
calculation; clients display the result.
Each match is locked to the season in which play starts. A match that crosses a
season boundary keeps all of its events, result and play time in that season;
the next match starts in the new season.
The persistent direct-join arena has no round boundary. It switches at the
calendar boundary, flushes the previous season's events and play time first,
and clears live contribution and recent-assist counters for the new season.
Rule weights are selected by season ID. A later season can add its own weights
without changing archived Season 2 totals.

Team Battle still uses kills for the team score, and Free for All still uses
kills to decide the winner. Contribution points decide MVP and the result
podium. The lobby and public leaderboards show only the active season's points,
kills, deaths, matches, wins, play time, powerups, kebabs and team wins.
The fighter profile shows all-time points: historical kills × 50 plus points
earned in every season. It also shows the season breakdown, lifetime kills and
support totals. Historical kills remain stored independently of the converted
point display. The profile has an all-time tab and one tab per tracked season.
Season tabs show points, kills, deaths, assists, effective damage, healing,
protection, buff impact, matches and wins. Season 1 has only historical kill
points; its other statistics cannot be reliably separated from lifetime totals.

## Release and rollback

No live data migration is required. Before deploying, take a verified backup
of the production SQLite database using the existing profile backup procedure.
The release needs a normal server restart to load the new code; it does not
need a database rewrite. Verify legacy kills, season points, support events,
leaderboard order, disconnect/reconnect and a restart against an isolated copy
before deployment. A code rollback can read the existing database because the
new season counters are JSON fields; the old server ignores them. An old server
will not accrue season points while it runs, and that missing contribution
cannot be reconstructed later.
