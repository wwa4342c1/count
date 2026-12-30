# ShoeCount

Open `index.html` for private tracking. Your shoe stays in browser storage.
Live sharing is optional and loads Firebase only when you start or join a session.

## Set up live sharing

1. Create a dedicated project in the [Firebase console](https://console.firebase.google.com/).
2. Under **Build → Realtime Database**, create a database in locked mode.
3. Under **Authentication → Sign-in method**, enable **Anonymous**.
4. In **Realtime Database → Rules**, paste the contents of [database.rules.json](database.rules.json) and publish. These rules cover a dedicated database. If you already store other data there, merge the rules under `rooms` so you preserve existing permissions.
5. In **Project settings → General → Your apps**, register a Web app. Copy its web configuration object into [firebase-config.js](firebase-config.js), keeping the `window.firebaseConfig =` assignment. Include the exact `databaseURL` shown in Realtime Database. Only use the public web configuration. Keep service account credentials and private keys out of this folder.
6. Drag this folder into [Netlify Drop](https://app.netlify.com/drop). There is no build step. After changing the config, redeploy and reload the site. If an older offline version appears, close all tabs for the site and reopen it.

## Run a session

On the hosted site, press **Start live session** and **Copy link**. Anyone with the link can see the current shoe, including earlier cards. Share it privately. Viewers sign in anonymously and each connected viewer tab counts separately. The host can record cards, undo, reset and change decks. Viewer tabs keep their own private shoe untouched.

Keep the host tab open. If the connection drops, Firebase removes the room when it detects the disconnect. The same host tab republishes the current shoe on reconnect. Reloading or closing that tab ends the session. Use **End session** to stop sharing explicitly. Starting again creates a fresh link.

## Check the deployment

Open the copied link on another device. Check that the host sees one viewer and the viewer sees the same cards. Record a card, undo it, then end the session. The viewer should lose access to the board. In Firebase's Rules Playground, verify that a different signed-in UID cannot write to `/rooms/<host>/<room>/state` or read the parent room. Use the host and room values from the link.
