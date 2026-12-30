# Perfectly Clean

A local, turn-based board game of hidden books and crooked cops. Play with four or five people on one device, or play against three or four bots. The game runs offline in a modern browser. No server, account, install or network access is needed.

## Play or build

- Open `index.html` in a browser with the repository intact.
- To create a single portable HTML file, run `npm run build` with Node.js 20+ and open `dist/Perfectly-Clean.html`. The build embeds the art, fonts, game logic and styles. No dependencies need to be installed.
- Run `npm test` to check game rules, bot simulations and UI events. The control tests use a minimal document stub, not a browser renderer.
- Before publishing, increment `BUILD` in `ui.js` and match the `?v=` values in `index.html`. The lobby and game header show this release number. The tests check that the asset versions match.

The game saves locally when storage is available. The privacy screens are for a friendly tabletop group, not a security boundary: everyone on the device shares the same save. Don't inspect the browser storage. On mobile, use a browser that runs local HTML and JavaScript instead of a file previewer.

## Prototype rules

1. **Set up.** Use four or five seats and four, six or eight weeks (default six). Everyone starts with two businesses, six white cubes, one free crooked cop for the first week and $18 clean cash. Dirty cash is unlimited and does not score. The first player rotates each week.
2. **Books.** Allocate the six cubes privately, up to three per business. Unused cubes go into reserve. You can only redistribute after all visits and settlement. A purchase can use the reserve but cannot borrow from other businesses.
3. **Market.** One offer per seat is drawn each week. Each player can spend $12 of clean cash to open one business from the market, or pass. Pay immediately on confirmation, before patrol. Add it to the start or the end of your row, never between existing spaces. Unsold cards leave the market. All businesses currently have the same economics.
4. **Move.** In two passes around the table, activate one unused cop at a time. Main Street links the rows end to end in a loop. Pick a gold stop to preview the shortest route, then confirm the move. The dashed roads connect junctions directly; the crossings in the centre do not count as spaces. Junctions are spaces. A cross street connects opposite junctions at four seats, and either non-neighbouring junction at five. A cop can move zero to three spaces and share any stop with other cops. Movement is free. An on-duty cop may stop at any reachable space, including an occupied business. Vacant slots skip patrol entirely. An on-duty cop who stays on your business guards it. Passing elsewhere leaves the cop in place without starting an audit. There is no refund.
5. **Visits.** A paid guard on your own business blocks all visits there, even if the guard arrives last. Otherwise, the first visiting cop leads the only visit. At a rival’s business, the owner claims the books are perfectly clean, then may make a cash offer. Talk before the auditor chooses to take the offer (or walk away for nothing), or to lift the screen. All destinations are fixed before the first screen opens. Offers are paid only if accepted and cannot exceed uncommitted cash.
6. **Audit.** Three cubes pass: the auditor pays the owner $9 and the business still earns $3. Two cubes earn $6 less a $3 fine. One cube earns $9 less a $9 fine. Both stay open. Zero cubes flip the card face down immediately. It earns nothing and all cops stay there until cleanup. The bank collects fines and pays the auditor $18, $12 or $6 for zero, one or two cubes, respectively. A clean audit costs $9 in compensation. There is no extra cop fee on any audit. Compensation can take cash below zero. There are no automatic inspections and no dice.
7. **Settlement.** Each open business pays $12 minus $3 per cube, less any fine. After all payouts, the owner of each closed business sends the auditing cop to the next open stop on either side of Main Street, including across a row boundary. Skip other closed cards. This is not a new patrol, guard or audit. Other visitors return home. Remove the closed card. Each player then privately chooses which cops to keep on duty next week. Each cop has a separate numbered pay cube. The first payment is $6; every consecutive payment costs $3 more. A new hire starts at the home junction. Skip a working cop’s pay to snitch on them: they leave the board, miss the entire next week and can be replaced for $6 at the following cleanup. Choices apply next week, not to the week just settled. No upkeep after the final week. Net profit includes opening costs, upkeep, transfers, audit rewards and fines. The report shows profit in bands (loss, $0–11, $12–23, $24–35, $36+) and the highest single business deposit after fines, before fees and transfers. The bands allow arbitrary whole-dollar deals. Cash balances remain private until the final week. Tied top balances share the win.

## Playtesting

The bots are simple heuristics, not optimized opponents. They use their own books, public positions, the previous bank report and offers, not rival cube counts. Their setup choices vary. Bots pass on opening a business if they cannot afford it or the final week has begun. All businesses have the same price. Watch for automatic expansion, disproportionate targeting, and a late-game advantage for large portfolios. A failed audit that closes a business can be much more valuable strategically than its $18 cash reward. Audit risk and the incentive to negotiate need a human table test.

## Files

- `game.js`: rules and accounting
- `bots.js`: heuristic players
- `board.js`: tabletop geometry for both seat counts, including the two market endpoints, pay tracks and roads
- `ui.js`, `index.html`, `style.css`: controls and responsive layout
- `build.js`: offline HTML bundler
- `tests/`: rules, simulated games and button sequences
- `assets/`: original generated cover illustration and WOFF subsets of Oswald, DM Sans and DM Mono, with their SIL Open Font Licenses.
