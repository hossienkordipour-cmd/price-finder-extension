# Piqo feed

Use Node 24, Chrome and the repository dependencies. From the repository root copy example.json to local.json beside it. Set channel to the destination @username. Keep the bot token only in PIQO_TOKEN in the environment. The bot needs post permission.

- Preview once with `node scripts/piqo-feed/feed.mjs`
- Test with `node scripts/piqo-feed/test.mjs`
- Run continuously with `node scripts/piqo-feed/feed.mjs --watch --publish` on an online host with access to both sources and Telegram. Use one process and persistent feed.sqlite per destination.

First successful read per source records existing offers without posting. Later cycles check every 15 minutes and send at most one new offer. Review logs for failed sources. Check Telegram manually for rows left in sending after a delivery error before resetting their status to queued or sent.

Offch uses homepage data marked is_expired=false and resolves the public coupon on its detail page. StoreCode uses public text, configured store names and explicit codes or storecode.ir links. Photos, private posts and ambiguous messages are skipped. No checkout verification. Deduplication uses Offch ID, store and code, or the resolved StoreCode coupon. Different descriptions of the same deal can pass. Review previews before enabling publishing.

Only offers with an extracted code are eligible. Telegram messages include a copyable code and a Chrome Web Store inline button. On Windows run .\connect.ps1 -Preview to use the local HTTP proxy. Never run two preview watchers at once.
