# Realism of Patient Responses

A bilingual web client for physicians who consult simulated patients and rate their responses. It includes consultation, individual ratings, ranking with ties, and optional post-consultation feedback.

## Preview

The hosted page requests the study settings before enabling sign-in. Use **Retry connection** if the study server was unavailable. For an offline preview, clear the `study-api` meta tag's content in a local copy of `index.html` and open it in a browser. The preview shows one example cycle and keeps sign-in disabled.

## Connect a study

Set the `study-api` meta tag in the deployed copy of `index.html`. Leave it empty for preview. For a same-origin HTTPS deployment with a reverse proxy, use

```html
<meta name="study-api" content="/api/">
```

A separate HTTPS API URL must end in `/`. The server must allow the exact frontend origin and handle CORS preflight for `GET`, `POST`, `Authorization` and `Content-Type`. For free ngrok domains, also allow the `ngrok-skip-browser-warning` request header. Serve only the participant endpoints below. Keep model credentials, access codes, session records and study assignments on the server.

| Method | Path relative to the API base | Purpose |
| --- | --- | --- |
| GET | `study/config` | Read consultation settings before login |
| POST | `login` | Start or resume a participant session |
| POST | `action` | Submit a consultation turn, rating, ranking or feedback |

Use a participant-only backend with test accounts and automated generation disabled. The server must enforce participant authentication and permissions independently. A participant enters their private code for each sign-in. It stays in memory until sign-out or page reload. Re-entering the same code resumes the session saved on the server.

Deploy only `index.html`, `css/style.css`, `js/app.js` and `js/i18n.js`. They use relative asset paths and can be hosted under a project subdirectory.
