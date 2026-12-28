# Stay Put Games

This section is the same, word for word, in every Stay Put Games repo, so change it in all of them together. [stay-put-games](https://github.com/michaeldrotar/stay-put-games/blob/main/AGENTS.md#new-games) lists the repos.

These rules say how every game's site should work. Check what a site already has before relying on it.

- `/` is the game's homepage. It introduces the game and links to Play. The game itself is at `/play`.
- Give a page its own address when people need to link to it or come back to it, such as Margin of Error's `/editor` or a leaderboard. A game that runs in one place, such as Parallax, only needs `/play`.
- Every page of a game links to that game's homepage. The homepage links to https://www.stayputgames.com.
- Every game can be played without an account, and saves in the browser. A Stay Put Games account is optional, shared by all the games, and lets players keep their things online.
- Every site counts visits with cookieless analytics. Never send anything that could identify a player.
- Online matches get their passes to Cloudflare's paid relay only from https://www.stayputgames.com/api/ice, as [Opposition](https://github.com/michaeldrotar/opposition/blob/main/vercel.json) does. It stops giving them out before the free amount runs out, so a match must also work without one. No game has a Cloudflare key of its own.
- Merging to `main` publishes nothing. Each site that changed is published at about 5 am Eastern every night, by [stay-put-games](https://github.com/michaeldrotar/stay-put-games#publishing). Publish at another time only when asked to, with `npm run deploy -- <repo name>` there.
- Everything is in beta. Copy may say that something is free now, but never promise that it will stay free.
- Game homepages follow the [accessibility rules in stay-put-games](https://github.com/michaeldrotar/stay-put-games/blob/main/AGENTS.md#accessibility).
