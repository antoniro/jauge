# Review of Jauge's test suite

Measured on 2026-12-05 against commit `df9f0796`, ignoring `toHaveScreenshot` assertions (since screenshot tests are being removed in parallel).

## 1. Where the time goes today

### Unit tests (`npm test`) — already fast

| Suite | Tests | Local | GitHub Checks |
| --- | ---: | ---: | ---: |
| Collector & road scripts (`node --test`) | 33 | 0.2 s | — |
| App unit tests (`vitest run`, 22 files) | 475 | 2.4 s | — |
| **Total `npm test`** | **508** | **3.6 s** | **2–3 s** |

The unit tests are not a problem. They cover the ranking math, rounding, road graph/worker, map decluttering geometry, brand logos, settings, and screen state machine in ~3 seconds.

### GitHub Checks (`.github/workflows/ci.yml`) — 96% is Playwright

Recent successful `checks` runs on `main` took **7.0 to 8.5 minutes** (plus ~40 s for `build-site` and `publish`, so **7.5–9.2 min** end to end). Breakdown of the latest run (`47555061233`, 2026-12-05):

| Step | Time | Share |
| --- | ---: | ---: |
| Setup, checkout, Node + cached `npm ci` | 11 s | 2% |
| Format check (`prettier`) + lint (`oxlint`) | 3 s | <1% |
| Unit tests (`npm test`) | 3 s | <1% |
| App build (`npm run build`) | 2 s | <1% |
| **Browser tests (`npx playwright test --ignore-snapshots`)** | **486 s (8 m 06 s)** | **96%** |
| **Total `checks` job** | **509 s (8 m 29 s)** | **100%** |

### Browser tests (`e2e/flows.spec.ts`) — local vs GitHub

There are **118 tests** in one file (`e2e/flows.spec.ts`), run on two screen sizes (`phone` 390×844 and `wide` 1440×860) = **236 test slots**: 36 skipped, **200 actually run** (93 on phone, 107 on wide).

7 of those 118 tests (14 runs) live in `how it looks` and exist **only** to take screenshots (`L2760`, `L2770`, `L2779`, `L2790`, `L2827`, `L2833`, `L2843`). Excluding them leaves **111 behaviour tests (186 runs: 86 phone + 100 wide)**.

| Metric | GitHub Checks | Local (16-thread laptop) |
| --- | --- | --- |
| Parallel browsers (`workers`) | 2 (Playwright default: 50% of 4 vCPUs) | 8 (Playwright default: 50% of 16 threads) |
| Wall-clock time (all 200 runs, `--ignore-snapshots`) | **8 m 06 s** (486 s) | **3 m 01 s** (181 s) |
| Wall-clock time without the 7 screenshot-only tests | **~7 m 50 s** (470 s) | **~2 m 55 s** (175 s) |
| Sum of all 186 behaviour test durations | **903 s** (15.1 min) | **1 302 s** (21.7 min) |
| Average per phone test / per wide test | **3.9 s** / **5.3 s** (wide is **1.37× slower**) | **5.8 s** / **7.6 s** |
| Retries | 0 | 0 |

> **Failing test observed locally:** `[wide]` line 1178 (`"Ma position" chosen again shows the person again, even after they drove on`) hit the 30 s timeout locally (30.6 s) under 8 parallel browsers. Running it alone with 1 browser (`--workers=1`), `[phone]` timed out at 31.1 s inside `dragMap`'s mouse move (`e2e/support.ts:240`), and `[wide]` barely passed at 26.3 s. It calls `awayFromStart` twice = 8 map drags = 64 WebGL drag frames + 16 `mapAtRest` polls.

---

## 2. Total time by area (excluding the 7 screenshot-only tests)

| Area (`test.describe`) | Runs (P + W) | GitHub sum | GitHub phone / wide | Local sum |
| --- | ---: | ---: | ---: | ---: |
| `the map` | 25 + 26 = 51 | **342.4 s** | 141.2 s / 201.2 s | 500.7 s |
| `with a position` | 24 + 19 = 43 | **196.4 s** | 86.0 s / 110.4 s | 267.0 s |
| `on a wide screen` | 0 + 20 = 20 | **123.1 s** | — / 123.1 s | 182.0 s |
| `road distances` | 10 + 10 = 20 | **64.5 s** | 29.5 s / 35.0 s | 97.9 s |
| `settings` | 6 + 6 = 12 | **47.7 s** | 22.1 s / 25.6 s | 74.0 s |
| `the fill-up, at the top of the screen` | 6 + 4 = 10 | **37.1 s** | 22.5 s / 14.6 s | 47.5 s |
| `a place chosen by hand` | 6 + 6 = 12 | **30.1 s** | 13.9 s / 16.2 s | 49.2 s |
| `prices we could not collect lately` | 3 + 3 = 6 | **21.3 s** | 10.5 s / 10.8 s | 37.6 s |
| `the fuel` | 2 + 2 = 4 | **19.6 s** | 9.2 s / 10.4 s | 26.1 s |
| `first open` | 3 + 3 = 6 | **16.4 s** | 11.7 s / 4.7 s | 11.5 s |
| `how it looks` (dark contrast only) | 1 + 1 = 2 | **4.8 s** | 2.3 s / 2.5 s | 8.2 s |
| **Total behaviour tests** | **86 + 100 = 186** | **903.4 s** | **348.9 s / 554.5 s** | **1 301.8 s** |
| *(For reference: 7 screenshot-only tests)* | *(7 + 7 = 14)* | *(31.9 s)* | *(15.0 s / 16.9 s)* | *(51.4 s)* |

**Two things jump out immediately:**
1. **`the map` + `with a position` + `on a wide screen` = 73% of the entire browser suite.**
2. **75 behaviour tests run on BOTH phone and wide** (`701.8 s` on GitHub = **78%** of all behaviour test time), even though `wide` already has 20 dedicated wide-screen tests of its own.

---

## 3. Fixed costs and hidden drags

- **MapLibre startup on every test (~2–4 s per test, ~40% of total suite time):** On 1 local browser, a Welcome-screen test (no map) takes **1.3 s**, whereas the simplest map test (`ranks by real savings`) takes **5.1–5.9 s** locally (**2.6–3.1 s** on GitHub). Since commit `7f6deadb` hides cards/column until the map finishes its first render, every one of the ~180 non-Welcome test runs pays for booting a fresh WebGL context in software-rendered headless Chrome. Splitting small checks into separate `test()` blocks multiplies this cost.
- **`awayFromStart()` drags the map 4 times in a row (184 s on GitHub, 297 s locally across 9 tests):** Each of the 4 `dragMap` calls runs `mapAtRest` before **and** after (`8` polls × 3 animation frames) plus an 8-step mouse drag (= 32 WebGL drag frames). Two tests (`L1178` and `L1022`) call `awayFromStart` **twice** (= 8 drags = 16 `mapAtRest` polls). This single helper accounts for **8 of the 10 slowest tests** and causes the 30 s local timeout.
- **`makeReference()` on wide screens (+6 to +8 s per call):** On phone, tapping a row makes it the reference in 2 clicks. On wide, `makeReference` switches to `Liste`, scrolls to row 60 (with `content-visibility` observers), switches back to `Fiches`, opens details, clicks `Ma référence`, and folds details (6 clicks + two full view switches). Across 8 tests, `makeReference` costs **35 s on phone** vs **98 s on wide** on GitHub.
- **Explicit `waitForTimeout()` sleeps (~39 s across all runs on GitHub ≈ 20 s wall time):** 24 tests contain fixed sleeps, led by `L1059` (8 × 600 ms = 4.8 s), `L987` (3 × 800 ms × 2 screen sizes = 4.8 s), and 3 mouse-wheel zoom loops (`L1231`, `L1360`, `L1725`, each looping 150 ms per notch = ~6 s total).
- **`mapAtRest()` left over from screenshots:** 6 behaviour tests (`L141`, `L196`, `L257`, `L384`, `L726`, `L2002`) call `mapAtRest(page)` only so `toHaveScreenshot` would be stable (12 calls across both screen sizes).
- **Double Vite build:** GitHub runs `npm run build` (2 s), then Playwright's `webServer.command` runs `vite build --outDir dist-e2e` again (~3 s on GitHub, **6.4 s** locally every time you run `npm run e2e` without a server already up).
- **8-browser CPU/WebGL contention locally:** Running 8 headless Chrome instances with software WebGL on one laptop makes each individual test **45% slower** than on GitHub's 2-worker runner (6.8 s vs 4.7 s average).
- **Browser & `npm ci` caching on GitHub:** Already in good shape — `ci.yml` uses `cache: npm` (`npm ci` takes 5–6 s) and `playwright.config.ts` uses `channel: 'chrome'` (pre-installed on `ubuntu-latest`, 0 s download). No meaningful time left to save there.

---

## 4. Top 20 slowest behaviour tests — audit & call

Times below are **combined phone + wide on GitHub Checks** (and local combined), because combined time is what your workers actually spend.

| # | Line | Runs | GitHub (P / W) | Local | Test | What it protects & git history | Call |
| ---: | ---: | :---: | ---: | ---: | --- | --- | --- |
| 1 | `L1178` | Both | **29.0 s** (14.2 / 14.8) | 49.5 s* | `"Ma position" chosen again shows the person again, even after they drove on` | Real bug (`2c91e3df`): map skipped identical views so "Ma position" didn't recenter after panning away. Calls `awayFromStart` **twice**; times out locally! | **Speed up + phone only** (1 pan after driving, fix `awayFromStart`; ~29 s → ~3 s) |
| 2 | `L1022` | Both | **27.4 s** (13.2 / 14.2) | 48.6 s | `shows a station again when its sign or its card is tapped, even if it was already in front` | Real fix (`080225eb`): tapping the already-front station's sign or card recentres. Calls `awayFromStart` **twice** + fake 5-min price refresh. Wide already tests card-click recentre in `L2620`. | **Speed up + phone only** (skip price refresh, fix `awayFromStart`; ~27 s → ~3 s) |
| 3 | `L987` | Both | **26.9 s** (12.8 / 14.1) | 42.7 s | `stays where the person moved it when the litres, the fuel or a setting change what is in front` | Real bug (`080225eb`): changing 50 L → 25 L jumped map back to Costco. Sleeps 3 × 800 ms + `awayFromStart` on both screen sizes. | **Merge + speed up + phone only** — merge `L946` + `L965` + `L987` (and `L888`'s stay-put check) into **one** phone test with one pan (saves ~65 s) |
| 4 | `L1163` | Both | **20.9 s** (6.2 / 14.7) | 25.0 s | `releasing a reference picked around a position leaves the map where it is` | Design check (`6daf3ddc`): releasing a picked ref keeps the map still (unlike releasing a place's starting point). `makeReference` costs 14.7 s on wide + 800 ms sleep. | **Phone only + trim sleep** (or merge into the single map-stays-still test; saves ~16–21 s) |
| 5 | `L888` | Both | **20.3 s** (9.8 / 10.5) | 30.6 s | `stays where the person moved it while they drive on, until they select a station` | Real bug (`b3eee769`): driving moved the camera away from where the user panned. Same `asked.count` rule as `L946`/`L965`/`L987`. | **Phone only + speed up** (fix `awayFromStart`, or fold into the merged map-stays-still test; saves ~15 s) |
| 6 | `L534` | Both | **20.2 s** (8.5 / 11.7) | 23.4 s | `on every card the two lines of the details add up to its amount, to the cent` | Real bug (`f55d2abd`): separate rounding caused 1¢ mismatch. Loops over 5 cards × 2 screen sizes, **and `ranking.test.ts` already tests whole-cent rounding in <1 ms**. | **Drop** (rely on `ranking.test.ts`; saves 20.2 s) |
| 7 | `L1204` | Both | **19.7 s** (9.1 / 10.6) | 31.1 s | `a round button brings the map back to the person, and changes nothing else` | Feature (`9c4656b3`): recentre button returns to user without resetting card/ref. Useful user flow, slowed only by `awayFromStart` + running on both screen sizes. | **Phone only + speed up** (`awayFromStart`; ~20 s → ~3.5 s) |
| 8 | `L2558` | Wide | **18.8 s** (— / 18.8) | 14.0 s | `on a wide screen › a selected station that is not ranked has its row in the list: last, without a rank` | Real review fix (`e6bd5e35`): unranked selected station had no list row on wide. **Slowest single test on GitHub** because it calls `makeReference` twice! | **Keep, speed up** (select an out-of-radius price tag on the map in 1 click instead of 2× `makeReference`; ~19 s → ~4 s) |
| 9 | `L965` | Both | **18.1 s** (8.7 / 9.4) | 28.5 s | `stays where the person moved it when new prices bring another station in front` | Real bug (`3914e40d`). Exact same `StationMap` 1-line guard (`asked.count !== answered.current`) as `L987` and `L946`. | **Merge** into `L987` on phone only (saves 18.1 s) |
| 10 | `L508` | Both | **18.0 s** (6.3 / 11.7) | 19.7 s | `the detour counted one way, set in the settings, halves the driving and says so` | Feature (`7dc8fad9`): "Aller simple" setting. Already unit-tested in `ranking.test.ts` & `settings.test.ts`. Reloads the whole page just to re-check localStorage. | **Merge with `L489` + phone only** (drop `reload()`; saves ~25 s across both tests) |
| 11 | `L946` | Both | **17.9 s** (8.6 / 9.3) | 28.5 s | `stays where the person moved it when new prices arrive after they drove on` | Companion check from `2c91e3df`. Duplicate of `L888` + `L965` (same 1-line camera guard). | **Merge** into `L987` on phone only (saves 17.9 s) |
| 12 | `L591` | Both | **17.1 s** (4.8 / 12.3) | 14.0 s | `distances and savings follow the person as they drive, and the reference they picked stays` | Real bug/feature (`8415f445`): live geolocation updates. `screen.test.ts` already tests the <150 m wobble guard. Wide adds 12.3 s via `makeReference`. | **Phone only** + drop 500 ms wobble wait (saves ~13.5 s) |
| 13 | `L875` | Both | **17.1 s** (8.0 / 9.1) | 22.4 s | `"Chercher ici" appears once the starting point is out of view, and opens an overview there` | Core flow (`f7ea1529`). Worth keeping on **both** screen sizes, just slowed by `awayFromStart`. | **Keep on both, speed up** (`awayFromStart`; ~17 s → ~6 s) |
| 14 | `L384` | Both | **16.8 s** (4.5 / 12.3) | 15.8 s | `a reference with a better station around points to it, with what it saves` | Core UI (`6f1f960e` / `e468779d`): "Il y a mieux" orange row + click-through. Same `StationCard` on wide; `makeReference` costs 12.3 s on wide + leftover `mapAtRest`. | **Phone only + drop `mapAtRest`** (saves ~13 s) |
| 15 | `L637` | Both | **16.6 s** (4.9 / 11.7) | 15.7 s | `a reference released with its × keeps its card in front, even from beyond the radius` | Real bug (`0f6a5929`), now covered by 2 unit tests in `screen.test.ts` **and** on wide by `L2558`. Calls `makeReference` twice × 2 screen sizes. | **Phone only** (or **drop** since `screen.test.ts` + `L2558` cover it; saves 11.7–16.6 s) |
| 16 | `L1390` | Both | **14.6 s** (6.2 / 8.4) | 19.2 s | `moving the map keeps the bubbles it shows, and takes away on the way those it leaves behind` | Polish (`924f2390`): checks bubble DOM reuse during a slow 12-step drag (480 ms sleep). | **Phone only** (or **drop** — polish micro-check; saves 8.4–14.6 s) |
| 17 | `L489` | Both | **13.5 s** (4.6 / 8.9) | 17.9 s | `a station closer than the reference shows the driving it saves` | Real bug (`00b2c594`), already covered by 4 unit tests in `ranking.test.ts`. `L508` literally starts from the exact same two stations. | **Merge into `L508` + phone only** (saves 13.5 s) |
| 18 | `L1577` | Both | **12.8 s** (6.1 / 6.7) | 19.4 s | `no bubble sits under the button for the map's credits` | Minor visual polish (`dc7ba1df`: phone "i" button overlap). 10-step drag + 300 ms sleep; `declutter.test.ts` already tests box avoidance. | **Drop** (saves 12.8 s) |
| 19 | `L706` | Both | **12.3 s** (5.7 / 6.6) | 15.6 s | `a station that would cost more shows a plus, in red` | Minor formatting check (`31960740`). Clicks "5 L de moins" 8 times on both screen sizes; math/sign already tested in `ranking.test.ts` & `format.test.ts`. | **Phone only** (or **drop**; saves 6.6–12.3 s) |
| 20 | `L1953` | Both | **11.8 s** (5.4 / 6.4) | 20.0 s | `road distances › while they cannot be had, a reference picked without a price for the fuel is let go at once` | Real edge case (`a7bba750`), **already unit-tested** in `screen.test.ts` ("picked, is forgotten at once, without waiting for the ranking..."). | **Drop** (rely on `screen.test.ts`; saves 11.8 s) |

*\*`L1178` timed out locally at 30.6 s on `[wide]`.*

### Other notable slow / questionable tests outside the top 20

- **3 wheel-zoom tests on wide (`L1360` 11.4 s, `L1231` 10.9 s, `L1725` 7.7 s = 30.0 s):** All three repeat a slow `mouse.wheel` loop with `waitForTimeout(150)` per notch to zoom out to town/region view. **Merge into one test** (zoom out once, check town bubbles → region bubbles → tap region bubble) with bigger wheel steps and no 150 ms sleep. Saves **~22 s**.
- **`L1059` (`on a wide screen, stays still when something opens or closes`, 11.1 s):** Calls `still()` **8 times**, sleeping **600 ms each = 4.8 s of pure waiting**. Check 3 representative actions (settings, details, list switch) with one wait → drops to **~4 s**.
- **6 more road-distance edge cases (`L1788`, `L1804`, `L1830`, `L1912`, `L1953`, `L1979` = 36 s on GitHub):** `L1804` and `L1830` each sleep 1 000 ms, and all six test state/timing edge cases already covered in `useRoadDistances.test.ts`, `worker.test.ts`, and `screen.test.ts`. Keep the 3 core browser checks on phone only (`L1765` road distances + OSM credit, `L1859` late tiles keep front card, `L1878` two-step widening keeps front card) and **drop the other 6** (plus `L1781`, already covered by `L223`). Takes `road distances` from **64.5 s → ~9 s** on GitHub.
- **CSS-animation & pixel-counting tests (`L1448` 8.1 s, `L1467` 7.0 s, `L1566` 4.1 s, `L1656` 6.6 s = 25.8 s):** `L1448`/`L1467`/`L1566` assert CSS transition classes/durations; `L1656` takes clipped PNG screenshots and counts grey pixels on a canvas to check dots already unit-tested by 5 tests in `declutter.test.ts`. **Drop all 4.**
- **Settings & brand logos split into too many browser boots:**
  - `settings` has 6 separate tests × 2 screen sizes (**47.7 s**). Drop `L2023` (car icon range, 6.9 s), merge `L2034` + `L2059` (town/highway split, already in `settings.test.ts`), and run the remaining 3–4 settings checks on **phone only** → drops **47.7 s → ~10 s**.
  - Brand logos have 3 separate tests × 2 screen sizes (`L156`, `L170`, `L187` = **11.9 s**), plus **88 unit tests** in `brandLogos.test.ts`. Drop `L170`, keep 1 phone-only test (`L156` + broken logo check) → drops **11.9 s → ~2.5 s**.
- **3 phone-width loop tests (`L276` × 320 / 360 / 430 px = 9.0 s):** Boots Chrome + MapLibre 3 separate times. Test 320 px and 430 px in **one** test via `setViewportSize` → saves **~5 s**.
- **Low-value wide micro-tests (`L2455` controls pixel positions 4.8 s, `L2729` hide `¢/L` under 1400 px 3.6 s) & mergeable pairs (`L2223` into `L2169`, `L2525` into `L2486`, `L2425` single boot instead of 2× `openWithPosition`):** Saves **~22 s** on wide without losing any real workflow.

### Full list of tests recommended to drop (16 behaviour tests, ~120 s GitHub test-time today)

1. `L170` — banner with no logo shows pump *(covered by 88 tests in `brandLogos.test.ts` + `L187`)*
2. `L534` — 5-card loop checking rounding adds up to the cent *(covered by `ranking.test.ts`)*
3. `L1448` — bubbles grow in and fade out CSS classes *(animation polish)*
4. `L1467` — reduced motion bubble CSS classes *(animation polish)*
5. `L1566` — bubble slide `transition-duration: 0.16s` *(CSS-only check)*
6. `L1577` — no bubble under map credits "i" button *(minor corner overlap; `declutter.test.ts` covers box avoidance)*
7. `L1656` — station dot pixel-counting via clipped PNG screenshots *(covered by 5 tests in `declutter.test.ts`)*
8. `L1788` — road distances arriving quickly never show `≈` *(covered by `L1765` + `useRoadDistances.test.ts`)*
9. `L1804` — road distances widening waits without showing `≈` *(1 s sleep; covered by unit tests)*
10. `L1830` — station tapped in a place waits for road distances *(1 s sleep; covered by `screen.test.ts`)*
11. `L1912` — kept card loses price between two road-distance steps *(edge case covered by `screen.test.ts`)*
12. `L1953` — picked ref without fuel dropped during road outage *(edge case covered by `screen.test.ts`)*
13. `L1979` — late-arriving road-distance kept card lets go at next spot *(edge case covered by `screen.test.ts`)*
14. `L2023` — each car drawing maps to a consumption range *(trivial UI mapping)*
15. `L2455` — wide controls stay at exact pixel coordinates *(brittle layout micro-check)*
16. `L2729` — under 1400 px hides `¢/L` *(trivial CSS media query; could be 1 line in `L2740` if wanted)*

*(Plus the 7 screenshot-only tests in `how it looks` already being removed in parallel.)*

---

## 5. Suite-wide speedups & estimated gains

Baseline below starts from the behaviour suite **after** the 7 screenshot-only tests are removed (**~7 m 50 s** on GitHub, **~2 m 55 s** locally).

| Speedup | How | Est. GitHub wall saved | Est. local wall saved | Effort |
| --- | --- | ---: | ---: | :---: |
| **1. Split GitHub Checks across 3–4 parallel machines (sharding)** | Add a `matrix: { shard: [1, 2, 3, 4] }` Playwright job in `.github/workflows/ci.yml` (`--shard=N/4`), reusing the `dist/` built by the fast lint/unit/build job. Public repo = free GitHub Actions minutes. | **~5 m 40 s** standalone (8 m → ~2 m 25 s) | — | Tiny (20 lines YAML) |
| **2. Run most tests on one screen size only** | Keep only ~8 layout-divergent/core tests on both (`L113`, `L141`, `L196`, `L223`, `L359`, `L421`, `L875`, `L2801`); run the other 67 behaviour tests on **phone only** (wide already has its own 20-test block). | **~3 m 00 s** (357 s test-time ÷ 2 workers) | **~1 m 05 s** | Small (config/tags) |
| **3. Fix `awayFromStart` / `dragMap`, `L2558`, & cut sleeps** | Make `awayFromStart` do 1–2 long drags with `steps: 3` and `mapAtRest` only at start/end (also fixes the local 30 s timeout on `L1178`). Fix `L2558` to click a map tag instead of 2× `makeReference`. Trim `waitForTimeout` sleeps (especially `L1059` and wheel loops). | **~40 s** (after #2; **~1 m 15 s** standalone) | **~30 s** (+ fixes timeout) | Small |
| **4. Drop the 16 low-value/unit-duplicated tests + merge ~11 overlapping ones** | Drop the 16 tests listed above and merge redundant groups (4 map-stays-still → 1, 3 wheel zooms → 1, closer+one-way → 1, 3 phone widths → 1, settings pairs, etc.). Fewer tests = fewer 2–4 s WebGL boots. | **~1 m 10 s** (after #2; **~2 m 15 s** standalone) | **~30 s** | Medium |
| **5. Reuse `dist/` instead of building `dist-e2e`** | Point `webServer.command` at `npx vite preview --port 4317 --strictPort` (serving `dist/` built by `npm run build`), so CI doesn't build twice and local runs reuse one build. | **~3 s** | **~6 s** per run | Tiny |
| **6. Cap local workers at 4–6** | Set `workers: process.env.CI ? 2 : 5` (or 4) in `playwright.config.ts` to stop 8 headless WebGL instances from thrashing the laptop CPU. | — | Same wall time, far steadier & quieter | Tiny |
| **7. Optional fast `e2e:smoke` script (~18 core tests)** | Tag ~18 main flows (welcome, overview, start-from-here, ranking, unfold, reference, fuel/litres, road distances, stale prices, Chercher ici, 4 wide checks) for a quick local check (`npm run e2e:smoke`). | ~40 s if run on pushes, full on PRs | **~25–30 s** total | Small |
| **8. Caching `npm` & Playwright browsers on GitHub** | **Already done** (`cache: npm` is enabled and `channel: 'chrome'` uses pre-installed Chrome). | **0 s** | — | None |

### What the numbers look like combined

- **Today (with screenshot tests removed):** ~**8 m 00 s** on GitHub (`checks`), **~3 m 00 s** locally (with 1 test timing out locally).
- **Clean up tests alone (#2 + #3 + #4 + #5, no GitHub sharding):** **~2 m 40 s** on GitHub (`checks` under 3 minutes), **~55–65 s** locally, zero timeouts.
- **Clean up tests + 3-way GitHub sharding (#1–#5):** **~1 m 15 s – 1 m 30 s** total GitHub Checks time (~85% faster), **~55–65 s** locally — and **~25–30 s** locally with an optional `e2e:smoke` script.
