HEADS & TAILS - STATIC WEBSITE

CONTENTS
- index.html  : game page
- styles.css  : responsive layout and visual styles
- game.js     : game rules, computer opponent, and unlockable colors

HOW TO HOST
1. Unzip the archive.
2. Upload index.html, styles.css, and game.js to the same directory
   on your web server. (README.txt is optional.)
3. Open the URL of that directory in a browser, for example:
   https://example.org/games/heads-tails/

No server-side code, packages, external libraries, accounts, or build steps
are required. You can also open index.html locally to play.

GAME RULES
- 7x7 grid, original 5x5 centered setup with 8 coins per player.
- Heads moves first. Each turn, slide exactly one square up/down/left/right
  into an empty square.
- Three matching pieces in a horizontal, vertical, or diagonal line wins.
- If a player cannot make a legal move, the match is a draw.

COMPUTER MODES
- Easy: random legal moves (sometimes finds a win)
- Medium: prioritizes winning and blocking immediate threats
- Hard: searches multiple plies with a bounded minimax strategy

COLLECTIBLE COIN COLORS
- Starting colors: Gold, Blue
- Win a game against the computer: unlock Green
- Lose a game against the computer: unlock Red
- Gold + Red: Orange
- Blue + Red: Purple
- Gold + Green: Lime
- Blue + Green: Teal
- Colors are selected on the main menu or in game setup.

PERSISTENCE
Collection progress and selected color are stored in the browser's
localStorage for this website origin. They persist across page reloads and
future visits in the same browser (unless local site data is cleared).
Progress does not synchronize between browsers or devices.

HOSTING NOTE
If embedding on a CMS page, an iframe pointing to the hosted index.html
is generally simpler and safer than pasting inline JavaScript into the CMS.
