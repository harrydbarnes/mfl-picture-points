# Independent refresh check

Deploy separately from the notifications Worker. Create a fine-grained GitHub token scoped only to harrydbarnes/mfl-picture-points with Actions read and write. From this folder, run `npx wrangler deploy`, then `npx wrangler secret put GH_ACTIONS_TOKEN` and enter the token privately. Renew it before expiry.

Check Cloudflare scheduled logs for fresh, recent or requested. Every 15 minutes this checks the public Pages timestamp and requests a main branch refresh after 30 minutes of stale data unless a run is active or recent. Failures appear in Worker logs. No public HTTP handler is required.
