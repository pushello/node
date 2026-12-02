# @pushello/node

Send push notifications to iOS, Android, Windows and web browsers from your
Node.js server with [Pushello](https://www.pushello.com). One call reaches
every matching device through Apple, Firebase, Windows and Web Push, and tells
you what each push service accepted.

## Install

```bash
npm install @pushello/node
```

Requires Node.js 18 or newer. No dependencies.

## Publish a notification

Create an API key on your project's page in the
[Pushello dashboard](https://app.pushello.com) and tick its
`notifications:write` scope.

```js
import Pushello from '@pushello/node'

const pushello = new Pushello({
  projectId: 'YOUR_PROJECT_ID',
  apiKey: process.env.PUSHELLO_API_KEY,
})

const result = await pushello.publishToInterests(['news'], {
  apns: { aps: { alert: { title: 'Order shipped', body: 'Arriving Friday' } } },
  fcm: { notification: { title: 'Order shipped', body: 'Arriving Friday' } },
  webpush: { title: 'Order shipped', body: 'Arriving Friday' },
  wns: { title: 'Order shipped', body: 'Arriving Friday' },
})

console.log(result.outcome) // DELIVERED, PARTIAL_SUCCESS, NO_MATCHING_DEVICES…
```

Send one payload per platform you target; a device on a platform you sent no
payload for is skipped:

- `apns` is the raw APNs payload, so it needs its `aps` dictionary.
- `fcm` is merged into the Firebase Cloud Messaging HTTP v1 message.
- `webpush` is the JSON your service worker receives.
- `wns` is a toast: `title`, `body` and the `path` a click opens.

## Methods

| Method                                                | Sends to                                               |
| ----------------------------------------------------- | ------------------------------------------------------ |
| `publishToInterests(interests, payloads)`             | every device subscribed to one of up to 100 interests  |
| `publishToUsers(userIds, payloads)`                   | every device linked to one of up to 1,000 user ids     |
| `publishToVerifiedUsers(userIds, payloads)`           | only devices whose link to the user your server proved |
| `publishToVerifiedDevice(deviceId, userId, payloads)` | one proven device of one user                          |

Each resolves with `publishId`, `outcome`, `targetCount` (devices matched),
`successCount`, `failureCount`, `ambiguousCount` and `skippedCount`. A
resolved call means the push services answered, not that a device showed the
notification: check `outcome`.

## Options

| Option      | Default            |                                                         |
| ----------- | ------------------ | ------------------------------------------------------- |
| `projectId` | required           | the project's id, from the dashboard                    |
| `apiKey`    |                    | an API key secret, sent as HTTP Basic                   |
| `secret`    |                    | a project's private publish secret, instead of `apiKey` |
| `host`      | `api.pushello.com` |                                                         |
| `port`      | 443                |                                                         |
| `useTLS`    | `true`             |                                                         |
| `timeout`   | 5000               | milliseconds per request                                |

Linking a device to a user your server has verified
(`createDeviceUserBindingAssertion`, `bindDeviceUser`, `unbindDeviceUser`)
signs with the project's private `secret`.

Register browsers with
[`@pushello/js`](https://www.npmjs.com/package/@pushello/js), and see the
[developer guide](https://www.pushello.com/developers/) for the REST API and
webhooks.

## License

Apache-2.0
