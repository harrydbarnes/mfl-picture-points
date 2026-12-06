# Notification service setup

The website and the refresh schedule remain on GitHub Pages and GitHub Actions. The optional Cloudflare Worker stores subscriptions and the published event queue in D1; GitHub Actions sends standards-based Web Push messages after a successful Pages deployment. The settings remain disabled until the service is provisioned and `notifications-config.json` is filled in. Do not commit API tokens, admin secrets, private VAPID keys or browser subscriptions.

## Deploy

1. Create a Cloudflare D1 database named `mfl-picture-points-notifications`, insert its database ID into `notifications/wrangler.toml`, then apply `notifications/schema.sql` to that database. From the `notifications` directory the relevant official Wrangler commands are `npx wrangler d1 create mfl-picture-points-notifications` and `npx wrangler d1 execute mfl-picture-points-notifications --remote --file=schema.sql`.
2. Generate a cryptographically random admin secret of at least 32 characters and a P-256 VAPID key pair. Keep the admin secret and VAPID private key private. The VAPID public key is the uncompressed 65-byte EC point encoded as unpadded URL-safe base64; the private key is its 32-byte scalar encoded as unpadded URL-safe base64.
3. Deploy the Worker with `npx wrangler deploy` and set the Worker secret `ADMIN_SECRET` to the admin secret with `npx wrangler secret put ADMIN_SECRET`. The Worker must be bound to the D1 database as `DB`, as defined in the Wrangler configuration.
4. In GitHub repository Actions secrets add `PUSH_SERVICE_URL` (the HTTPS `workers.dev` URL), `PUSH_ADMIN_SECRET` (the same admin secret) and `PUSH_VAPID_PRIVATE_KEY` (the private key). Do not include the secrets in the website configuration.
5. Run the refresh workflow once. The first successful synchronisation seeds the current ledger and deliberately does not send historical notifications. The service health endpoint should then report `ready: true`.
6. Set `serviceUrl` and `vapidPublicKey` in `notifications-config.json`, commit and deploy it. Test on each actual browser/device: enable notifications, select a film, publish an eligible new event, verify a message, change the line-up and cadence, and disable. On iOS/iPadOS the app must first be added to the Home Screen and opened from there.

A Python example for generating keys locally, with the `cryptography` package installed:

```python
import base64, secrets
from cryptography.hazmat.primitives.asymmetric import ec

def b64(b): return base64.urlsafe_b64encode(b).decode().rstrip('=')
key = ec.generate_private_key(ec.SECP256R1())
numbers = key.private_numbers()
pub = numbers.public_numbers
print('ADMIN_SECRET:', secrets.token_urlsafe(32))
print('PUSH_VAPID_PRIVATE_KEY:', b64(numbers.private_value.to_bytes(32, 'big')))
print('vapidPublicKey:', b64(b'\x04' + pub.x.to_bytes(32, 'big') + pub.y.to_bytes(32, 'big')))
```

Run this only in a private terminal. Enter the private values directly into the appropriate secret fields; never post them to a chat, issue or git repository. Do not change the VAPID key while subscriptions exist, because browsers bind their subscriptions to the original key.

## Behaviour and operations

- Alerts are opt-in and per device. Subscribers can choose immediate updates or one weekly round-up after 09:00 UK time on Wednesday. Delayed GitHub Actions runs can delay delivery; if Wednesday's run is missed, the next run catches up. No message is sent when none of the person's films has an update. Events describe sourced estimates and do not claim Vulture has already awarded points.
- A new subscription starts after the last published event, so it does not receive the existing historical backlog. Event IDs and per-subscription cursors avoid repeating processed updates. A failed send does not advance the cursor and is retried. If a send succeeds but its acknowledgement fails, a subsequent run may deliver a duplicate. A browser endpoint returning 404 or 410 is removed.
- Browser subscription endpoints, public encryption keys, selected film names, cadence, event cursor and a hashed management token are stored in D1. No email, name or team name is collected. The public subscription API restricts push endpoints to known browser providers, validates inputs and has a basic per-IP hourly rate limit; the short-lived rate-limit key is hashed and old buckets are purged during refreshes. Review Cloudflare WAF/rate limits and quotas before significant public use.
- A user can unsubscribe from the same device. The service does not automatically expire otherwise valid subscriptions after browser data is cleared. A production operation should add a retention policy and a contact route for deletion requests before broad use.
- The Actions job receives the actual ledger artifact from the deployed run. Configuration is optional; without the three GitHub secrets the job reports a skip rather than sending anything. `tests/test_notifications.py` and `tests/test_notification_worker.mjs` cover event targeting, schedule, failures, endpoint validation and access checks. These tests do not replace live browser and delivery tests.
