# Season podium achievements

From Season 2 onward, completed seasons award three achievements:

| Place | Achievement | Achievement points |
| --- | --- | --- |
| 1 | Season Champion | 100 |
| 2 | Season Runner-up | 75 |
| 3 | Season Bronze | 50 |

Each season has its own three podium achievements, named with the season number.
Each achievement unlocks once per profile per season. The exact place is also
stored for each season in `stats.seasonPlacements`. Winning first place awards
the first-place achievement only.
Achievement points do not contribute to the season score.

## Recurring achievements and visibility

`seasonAchievements` in `shared/achievements.js` defines eight achievements for
every season from Season 2 onward: Debut (1 match), Winner (10 wins), Slayer
(50 kills), Guardian (500 effective support), Regular (25 matches), Champion,
Runner-up and Bronze. Future seasons use the same targets and glory values.
Definitions are generated on demand, with no last preconfigured season.

`visibleAchievements` includes all general achievements and every season that
has started, using the shared Swedish calendar in `shared/seasons.js`. Future
seasons are excluded from cards, filters, completion counts, glory totals,
rarity statistics and achievement evaluation. Older seasons remain visible,
including locked achievements and seasons in which the player did not play.
The client uses the synchronized server clock. A season transition requires
no release or restart; opening the view uses the current catalog.

Season 2 retains its existing `season_two_*` IDs and podium IDs
`season_champion`, `season_runner_up`, `season_bronze`. Later seasons use
`season_<number>_<kind>` IDs, validated independently of visibility so saved
unlocks survive loading. All progress is restricted to that particular season.

## Ranking

Live season standings and the final podium share `compareSeasonRows` in
`server/season-standings.js`. Compare these fields in order:

1. Total season contribution score, using that season's scoring rules.
2. Wins.
3. Kills.
4. Assists.
5. Damage dealt.
6. Effective healing.
7. Effective protection.
8. Buff damage.
9. Fewer deaths.
10. Matches played.
11. Playtime.
12. Powerups.
13. Kebabs.
14. Lower profile ID as a stable final fallback.

All comparisons prefer higher values except deaths and profile ID. Historical
and other seasons' statistics do not affect a season's ranking. Profiles without
any recorded activity that season are excluded from the final podium. A season
with fewer than three participants awards only the available places.

## Finalization and storage

The server checks completed seasons every second. It flushes the direct-join
arena's previous season and waits for ranked lobby matches belonging to that
season to finish. Matches retain the season in which they started, including
matches that cross the calendar boundary.

The final podium, score, tie-breaking counters and finalization timestamp are
saved in `globalStats.seasonResults`. Placements and achievement unlocks are saved
in the same SQLite snapshot. Finalized results are not recalculated, including
after a restart. Previously completed seasons with saved counters and no final
result are finalized automatically when the server starts with this code.
Season 1 is historical data without the required season counters and is excluded.

Run `node test/season-standings.mjs` for ranking, boundaries, pending matches,
achievement awards, live leaderboard ordering and persistence checks. The test
uses its own temporary database and server.
Run `node test/season-achievements.mjs` for future visibility, calendar boundaries,
recurring definitions, season-specific progress, save/load validation and UI totals.
