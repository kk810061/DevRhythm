import { describe, expect, it } from "vitest";
import { parseCodeChefDetails, parseCodeChefRecent, parseCodeChefTime } from "../src/services/platformDetailsService.js";

const NOW = Date.parse("2026-12-17T10:00:00Z");

// A trimmed-down profile page with the pieces the parser reads.
const html = `
<div class="user-details-container">
  <h1 class="h2-style">Test Coder</h1>
  <div class="user-league-container"><img src="league.svg" alt="Silver League"></div>
  <span class="user-country-name" style="vertical-align:bottom">India</span>
  <li><label>Institution:</label><span>Test Institute</span></li>
  <script>
    jQuery.extend(Drupal.settings, {"currentUser":null,"date_versus_rating":{"all":[
      {"code":"A1","rating":"1000","rank":"900","name":"Starters 1","end_date":"2026-01-10 22:00:00"},
      {"code":"A2","rating":"1150","rank":"300","name":"Starters 2","end_date":"2026-02-10 22:00:00"},
      {"code":"A3","rating":"1120","rank":"700","name":"Starters 3","end_date":"2026-03-10 22:00:00"},
      {"code":"RATING_SHIFT_TO_ELO_RATING_CODE","rating":"1120","rank":"700","name":"Starters 3","end_date":"2026-03-20 00:00:00"}],
      "dsa_monday":[
      {"code":"DSAMONDAY001","rating":"1050","rank":"120","name":"Monday Munch - DSA Challenge 001 (Rated)","end_date":"2026-02-02 22:00:00"},
      {"code":"DSAMONDAY002","rating":"1010","rank":"340","name":"Monday Munch - DSA Challenge 002 (Rated)","end_date":"2026-02-09 22:00:00"}]},
      "user_initial_ratings":{"all":1500,"dsa_monday":1000}});
    var all_rating = [
      {"code":"A1","rating":"1000","rank":"900","name":"Starters 1","end_date":"2026-01-10 22:00:00"},
      {"code":"A2","rating":"1150","rank":"300","name":"Starters 2","end_date":"2026-02-10 22:00:00"},
      {"code":"A3","rating":"1120","rank":"700","name":"Starters 3","end_date":"2026-03-10 22:00:00"}];
    var userDailySubmissionsStats = [{"date":"2025-12-30","value":2},{"date":"2026-3-4","value":5}];
  </script>
  <section class="rating-data-section problems-solved">
    <h3>Learning Paths (1)</h3>
    <div class="cards__container"><a href=/learn/course/basics><div class='learning__card'><p class='card__title'>Basics</p><div class="bottom__row"><p class='completed__text'>Completed</p></div></div></a></div>
    <h3>Practice Paths (1) </h3>
    <div class="cards__container"><a href=/practice/arrays><div class='learning__card'><p class='card__title'>Arrays &amp; Strings</p><div class='progress'><div class='fill' style='width: 40%'></div></div></div></a></div>
    <h3>Contests (2) </h3>
    <div class='content'><h5><span>Starters 1</span></h5><p><span><span>Two Sum</span>,&nbsp;<span>Lamps</span></span></p></div>
    <div class='content'><h5><span>Starters 2</span></h5><p><span><span>Cake</span></span></p></div>
    <h3>Total Problems Solved: 42</h3>
  </section>
  <div id="rating-block-all"><div class="rating-header text-center"><div class="rating-number"> 1120?<a>i</a></div><div>(Div 3)</div>
    <div class="rating-star"><span>&#9733;</span><span>&#9733;</span></div>
    <small>(Highest Rating 1150)</small></div>
  <div class="rating-ranks"><ul class="inline-list"><li><a><strong> 5000 </strong></a> Global Rank</li><li><a><strong> 4000 </strong></a> Country Rank</li></ul></div></div>
  <div id="rating-block-dsa-monday" style="display:none"><div class="rating-header text-center"><div class="rating-number"> 1010</div><small>(Highest Rating 1030)</small></div>
  <div class="rating-ranks"><ul><li><a><strong> 900 </strong></a> Global Rank</li><li><a><strong> 800 </strong></a> Country Rank</li></ul></div></div>
  No. of DSA Contests Participated: <b>2</b>
  <div class='widget badges'><div class='badge'><div class='badge__image'><img src='https://cdn/bronze.svg' alt='x'/></div><div><p class='badge__title'>Problem Solver - Bronze Badge</p><p class='badge__description'>Received for solving <span class='badge__goal'>50</span> Problems</p></div></div></div>
</div>`;

const recentJson = {
  content: `<table><tbody>
    <tr><td title='2 hours ago'>x</td><td title='CAKE'><a href='/START2/problems/CAKE'>CAKE</a></td><td title='(100)'><span title='accepted'>ok</span></td><td title='C++'>C++</td></tr>
    <tr><td title='3 hours ago'>x</td><td title='CAKE'><a href='/START2/problems/CAKE'>CAKE</a></td><td title=''><span title='wrong answer'>no</span></td><td title='C++'>C++</td></tr>
    <tr><td title='09:30 PM 09/12/26'>x</td><td title='STUCK'><a href='/problems/STUCK'>STUCK</a></td><td title=''><span title='time limit exceeded'>no</span></td><td title='Python3'>Python3</td></tr>
  </tbody></table>`,
};

describe("parseCodeChefTime", () => {
  it("reads relative and IST timestamps", () => {
    expect(parseCodeChefTime("2 hours ago", NOW)).toBe(NOW - 2 * 3600 * 1000);
    expect(new Date(parseCodeChefTime("09:30 PM 09/12/26", NOW)).toISOString()).toBe("2026-12-09T16:00:00.000Z");
    expect(parseCodeChefTime("sometime", NOW)).toBeNull();
  });
});

describe("parseCodeChefDetails", () => {
  const d = parseCodeChefDetails(html, "tester", parseCodeChefRecent(recentJson, NOW));

  it("reads rating, ranks, league and the DSA rating", () => {
    expect(d).toMatchObject({ rating: 1120, highestRating: 1150, provisional: true, league: "Silver League", country: "India" });
    expect(d.globalRank).toBe(5000);
    expect(d.dsa).toMatchObject({ rating: 1010, highest: 1030, globalRank: 900, countryRank: 800, contests: 2 });
  });

  it("summarises the contest record without inventing drops", () => {
    expect(d.bestRank).toBe(300);
    expect(d.lastChange).toBe(-30);
    expect(d.maxGain).toBe(150);
    expect(d.maxDrop).toBe(-30);
    expect(d.contestProblems).toEqual([
      { name: "Starters 1", problems: ["Two Sum", "Lamps"] },
      { name: "Starters 2", problems: ["Cake"] },
    ]);
    expect(d.avgSolvedPerContest).toBe(1.5);
  });

  it("reads paths, badges and yearly heatmaps", () => {
    expect(d.learningPaths).toEqual([{ name: "Basics", url: "https://www.codechef.com/learn/course/basics", progress: 100 }]);
    expect(d.practicePaths[0]).toMatchObject({ name: "Arrays & Strings", progress: 40 });
    expect(d.badges[0]).toMatchObject({ name: "Problem Solver - Bronze Badge", description: "Received for solving 50 Problems" });
    expect(d.activeYears).toEqual([2026, 2025]);
  });

  it("groups recent submissions by problem", () => {
    expect(d.recentProblems.map((p) => p.code)).toEqual(["CAKE", "STUCK"]);
    expect(d.recentProblems[0].attempts.map((a) => a.status)).toEqual(["Wrong answer", "Accepted"]);
    expect(d.recentProblems[0].url).toBe("https://www.codechef.com/START2/problems/CAKE");
    expect(d.recentProblems[1]).toMatchObject({ solved: false, url: "https://www.codechef.com/problems/STUCK" });
  });

  it("never reports a drop for an account that only gained", () => {
    const up = parseCodeChefDetails(html.replace('"rating":"1120"', '"rating":"1200"'), "tester");
    expect(up.maxDrop).toBeNull();
  });
});

describe("CodeChef rating history", () => {
  it("is flagged missing when the profile has a rating but no history", () => {
    expect(parseCodeChefDetails(html, "tester", []).ratingHistoryMissing).toBe(false);
    const withoutHistory = html
      .replace(/var all_rating = \[[\s\S]*?\];/, "")
      .replace(/"all":\[[\s\S]*?\],\s*"dsa_monday"/, '"all":[],"dsa_monday"');
    const d = parseCodeChefDetails(withoutHistory, "tester", []);
    expect(d.rating).toBe(1120);
    expect(d.ratingHistory).toEqual([]);
    expect(d.ratingHistoryMissing).toBe(true);
  });

  it("is not flagged for an unrated account", () => {
    const unrated = html
      .replace(/var all_rating = \[[\s\S]*?\];/, "")
      .replace(/"all":\[[\s\S]*?\],\s*"dsa_monday"/, '"all":[],"dsa_monday"')
      .replace(/<div class="rating-number"> 1120\?<a>i<\/a><\/div>/, "")
      .replace(/<h3>Contests \(2\) <\/h3>/, "")
      .replace(/<div id="rating-block-dsa-monday"[\s\S]*?<\/div><\/div>/, "");
    const d = parseCodeChefDetails(unrated, "tester", []);
    expect(d.rating).toBeNull();
    expect(d.ratingHistoryMissing).toBe(false);
  });
});

describe("CodeChef CP and DSA ratings", () => {
  it("reads the DSA history apart from the CodeChef rating history", () => {
    const d = parseCodeChefDetails(html, "tester", []);
    expect(d.ratingHistory.map((h) => h.code)).toEqual(["A1", "A2", "A3"]);
    expect(d.dsa.ratingHistory.map((h) => h.code)).toEqual(["DSAMONDAY001", "DSAMONDAY002"]);
    expect(d.dsa).toMatchObject({ bestRank: 120, latestRank: 340, lastChange: -40, maxGain: null, maxDrop: -40 });
  });

  it("never takes the DSA rating for the CodeChef rating", () => {
    // Rated in DSA contests only: the CodeChef rating reads "NA".
    const dsaOnly = html
      .replace(/<div class="rating-number"> 1120\?<a>i<\/a><\/div><div>\(Div 3\)<\/div>/, '<div class="rating-number"> NA </div>')
      .replace("(Highest Rating 1150)", "(Highest Rating 0)")
      .replace(/<strong> 5000 <\/strong>/, "<strong> Inactive </strong>")
      .replace(/<strong> 4000 <\/strong>/, "<strong> Inactive </strong>")
      .replace(/var all_rating = \[[\s\S]*?\];/, "")
      .replace(/"all":\[[\s\S]*?\],\s*"dsa_monday"/, '"all":[],"dsa_monday"')
      .replace(/<h3>Contests \(2\) <\/h3>/, "");
    const d = parseCodeChefDetails(dsaOnly, "tester", []);
    expect(d).toMatchObject({ rating: null, highestRating: null, division: null, globalRank: "Inactive", contests: 0, ratingHistoryMissing: false });
    expect(d.dsa).toMatchObject({ rating: 1010, highest: 1030, contests: 2 });
  });

  it("keeps a DSA block that reads NA as unrated", () => {
    const noDsa = html
      .replace('<div class="rating-number"> 1010</div>', '<div class="rating-number"> NA </div>')
      .replace("(Highest Rating 1030)", "(Highest Rating 0)")
      .replace(/"dsa_monday":\[[\s\S]*?\]\}/, '"dsa_monday":[]}')
      .replace(/No\. of DSA Contests Participated: <b>2<\/b>/, "");
    const d = parseCodeChefDetails(noDsa, "tester", []);
    expect(d.rating).toBe(1120);
    expect(d.dsa).toMatchObject({ rating: null, highest: null, contests: 0, ratingHistory: [] });
  });
});

