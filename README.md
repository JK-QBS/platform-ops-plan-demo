# Platform plan demo

A demo of how a plan repo can link to a hosted, readable version of its own plan. All data here is invented.

**Read the plan page: https://jk-qbs.github.io/platform-ops-plan-demo/**

The page breaks the plan down by theme, epic, feature and story. It has a left nav, a search box, horizon filters and an outcomes-by-quarter view for each theme.

## How it works

| Path | Holds |
|---|---|
| `plan/epics/` | One JSON file per epic, with its features and stories |
| `plan/themes.json` | The themes and the order of epics in each |
| `plan/plan.json` | Outcomes, horizons, dependencies, risks, decisions and page text |
| `plan/domains.json` | The domains every product is checked against |
| `build/build-page.cjs` | Builds `site/index.html` from the files above |
| `.github/workflows/pages.yml` | On every push to `main`, rebuilds the page and publishes it to GitHub Pages |

Edit a file under `plan/`, push to `main`, and the page updates in a minute or two.

To build locally: `node build/build-page.cjs . site/index.html`, then open `site/index.html`.
