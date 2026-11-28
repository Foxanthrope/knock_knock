# Knock Knock

**A doorbell for your desk.**
Whether you are deep in focus or stepped out for a while, your BUSY Bar tells your teammates until when, and lets them leave their name and how urgent it is. No more shoulder taps, no more "I came by but you weren't there": when you look up, you know who came, when, and what can wait.

![Knock Knock on a BUSY Bar: the front shows the time left and 3 knocks, the back lists who came and how urgent](docs/hero.png)

[BUSY Apps catalog](https://apps.busy.app/) · Category: Productivity · License: MIT

---

## Why

Headphones on, someone walks up, hesitates and leaves. Or you are in a meeting and a colleague finds an empty chair. Either way you never know they came, or they interrupt you for something that could wait. Knock Knock gives them a better way: their name and an urgency, in three seconds, on your bar.

## Screenshots

| Step | Front display | Back display |
| --- | --- | --- |
| Session running | ![Front: time left](docs/front-session.png) | ![Back: FOX is focusing, Press START to knock](docs/back-session.png) |
| A teammate picks their name | ![Front: Bob selected](docs/front-who.png) | ![Back: Who are you? list of names](docs/back-who.png) |
| ...and how urgent | ![Front: Urgent selected](docs/front-urgency.png) | ![Back: How urgent? Can wait, Today, Urgent](docs/back-urgency.png) |
| Thanks | ![Front: urgent knock flash](docs/front-thanks.png) | ![Back: Thanks, Bob! Marked urgent](docs/back-thanks.png) |
| Who already came | ![Front: 3 knocks](docs/front-list.png) | ![Back: list of visitors, most urgent first](docs/back-list.png) |
| You are back | ![Front: 3 knocks, Bob 16:46](docs/front-summary.png) | ![Back: summary with names, times and urgency](docs/back-summary.png) |

*The screenshots use demo names.*

## Two modes

- **Focus**: you are at your desk. The back reads *FOX is focusing, until 15:00* and *Press START to knock*.
- **Away**: you stepped out. The back reads *FOX is away, back at 15:30* and *Press START to leave your name*. If you are late, it reads *back soon* and keeps taking names until you return.

## How a teammate knocks

1. They press **Start** (or simply turn the wheel).
2. They turn the wheel to **their name**, from your team list, or *Other*, and press **Start**.
3. They pick **Can wait**, **Today** or **Urgent**, and press **Start**.
4. The bar thanks them by name and tells them when you will be back.

The choice shows on **both displays**: the big list on the back for someone in the room, and the name on the front for someone standing at your desk.

## What you see

- **During the session**: the time left and a quiet knock count on the front, colored by the most urgent knock. An urgent knock flashes the front red for a few seconds.
- **On the back, for everyone**: who already came and how urgent, the most urgent first, an urgent one framed.
- **When you are back**: press **Back**. The front shows how many knocks, and turning the wheel shows each one: the name and the time, colored by urgency. The back lists them all at once. **OK** clears the list.

## Controls

| When | Wheel | Start | OK | Back |
| --- | --- | --- | --- | --- |
| Before a session | Session length (5 to 240 min) | Begin | Switch Focus / Away | Quit |
| During a session | A teammate knocks | A teammate knocks | A teammate knocks | End the session (you are back) |
| While knocking | Choose | Confirm | Confirm | Cancel |
| After a session | Go through the knocks | New session | Clear the list | Quit |

A teammate who walks away in the middle of a knock is cancelled after 20 seconds.

## Settings

- **Team names**: separated by commas, such as *Alice, Bob, Chloe*. Up to 24 names; accents are written without them on the bar.
- **Your name**: the back reads *FOX is away, back at 15:30* instead of *AWAY*.
- **Default session length**: 25 minutes unless you change it; the app then remembers the last length you used.
- **Flash on urgent knocks**: turn it off to see urgent knocks only in the count.
- **Show the knock count during a session**: turn it off to see knocks only at the end, for the deepest focus.
- **Show the visitors on the back**: turn it off to keep names and urgency off the display the room can see.

## Good to know

- **Survives a slip.** The session and its knocks are kept on the bar: if the app is closed by mistake, opening it again picks the session up where it was.
- **Works offline.** No account, no network: names and knocks stay on your bar.
- **Its own sessions.** Knock Knock runs its own focus and away sessions so the displays stay visible to your teammates; the BUSY Bar's built-in Busy mode hides app screens.

## Build from source

The easiest way is the **BUSY Bar Emulator**: choose *Open existing*, pick this folder, then press **Run**.

With the command line (Node.js 24):

```bash
npm install
npm run typecheck    # check the code
npm run build        # build the app
npm run app:install  # install it on a BUSY Bar connected by USB
```

Project layout:

```text
src/main.ts            the app: sessions, knocks, both displays, controls
src/appmeta/           manifest, settings form and icons
```

## License

[MIT](LICENSE)
