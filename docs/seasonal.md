# Seasonal looks

The whole site changes its look on special days. Each look needs its own small logo and title graphic. A decoration under the top bar and a moving overlay are optional. The dates and the plain colour strips come from the party game template (`seasonal/`).

## Christmas

| Asset | Where |
| --- | --- |
| Falling snow | Every page, over everything, without taking clicks. Pages with results get fewer and fainter flakes |
| String of lights | The strip under the top bar |
| Tree scene | The start page, in place of the title |
| Small tree | The top bar, in place of the ◭ |

The tree is the site's own ◭ mark: light left half, dark right half. "Stop the snow" in the top bar turns the snow off in that browser. With reduced motion set in the system there is no snow and the lights stay still.

![The start page at Christmas](seasonal-christmas.png)

The other looks have only a colour strip under the top bar so far, and still need their logo and title graphic.

## Calendar

`SEASONS` in `src/seasonal/calendar.ts` turns this on or off and sets the calendar: Hungary's, with days that start at midnight in Budapest, for every visitor. The visitor's language and location are never used. One look shows at a time, and a one-day event wins over a longer one.

| Look | When | Shown here |
| --- | --- | --- |
| `new-year` | Dec 31 to Jan 1 | Yes |
| `valentines` | Feb 14 | Yes |
| `st-patricks` | Mar 17 | Yes |
| `easter` | Western Easter, Saturday to Monday | Yes |
| `april-fools` | Apr 1 | Yes |
| `may-day` | May 1; first Monday of September in US and CA | Yes |
| `mothers-day` | First Sunday of May in HU; other dates in GB, IE, US, CA, DE, AU, NZ | Yes |
| `hungary-august-20` | Aug 20, HU only | Yes |
| `back-to-school` | Sep 1 to 7 in HU, US, CA, GB, FR | Yes |
| `halloween` | Oct 31 | Yes |
| `christmas` | Dec 1 to 30 (Dec 24 to 30 in the template) | Yes |
| `lunar-new-year` | First 3 days in CN, HK, TW, SG, 2026 to 2030 ([Hong Kong Observatory](https://www.hko.gov.hk/en/gts/time/conversion.htm)) | No |
| `ramadan` | SA, Feb 18 to Mar 19, 2026, as announced | No |
| `eid-al-fitr` | SA, Mar 20 to 22, 2026, as announced | No |
| `midsummer` | SE and FI, Friday between Jun 19 and 25, and the Saturday after ([Swedish Institute](https://sweden.se/culture/celebrations/midsummer)) | No |
| `oktoberfest` | DE, Sep 19 to Oct 4, 2026 and Sep 18 to Oct 3, 2027 ([Munich](https://www.oktoberfest.de/en/)) | No |
| `thanksgiving` | US, fourth Thursday of November; CA, second Monday of October | No |

The looks marked "No" belong to other countries' calendars and show only if the region is changed. Dates that are announced each year stay off until someone adds the confirmed ones.

On the development server, `?season=halloween` before the `#` shows a look on any day.
