# Knock Knock

**A doorbell for your desk.** Whether you are deep in focus or stepped out for a while, your BUSY Bar tells your teammates until when, and lets them leave their name and how urgent it is. No more shoulder taps, no more "I came by but you weren't there": when you look up, you know who came, when, and what can wait.

## Two modes

- **Focus**: you are at your desk. The back reads *IN FOCUS until 15:00* and *Press START to knock*.
- **Away**: you stepped out. The bar reads *AWAY, back at 15:30* and *Press START to leave your name*. If you are late, it reads *back soon* and keeps taking names until you return.

## How a teammate knocks

1. They press **Start** (or simply turn the wheel).
2. They turn the wheel to **their name**, from your team list, or *Other*, and press **Start**.
3. They pick **Can wait**, **Today** or **Urgent**, and press **Start**.
4. The bar thanks them by name and tells them when you will be back.

The choice shows on **both displays**: the big list on the back for someone in the room, and the name on the front for someone standing at your desk.

## Phone alerts

Before a session, hold OK: the back shows a QR code. Scan it, subscribe in the free ntfy app, choose **Every knock** or **Urgent only**, and press Start to send a test. Each knock then rings your phone with three buttons: **On my way**, **In 10 min**, **Later today**. The one you tap shows on the back for the visitor, *MESSAGE FOR BOB: ON MY WAY!*

The bar sends only a name, an urgency and a time, through ntfy.sh (a free, open-source relay) on a secret topic it made. Hold OK again on the phone screen for a new one, or write your own topic in the settings.

## What you see

- **During the session**: the time left and a quiet knock count on the front, colored by the most urgent knock. An urgent knock flashes the front red for a few seconds.
- **On the back, for everyone**: who already came and how urgent, the most urgent first, an urgent one framed.
- **When you are back**: press **Back**. The front shows how many knocks, and turning the wheel shows each one: the name and the time, colored by urgency. The back lists them all at once, with a marker on the one the front shows. **OK** clears the list.

## Controls

- **Before a session**: wheel sets the length (5 to 240 minutes), **OK** switches Focus / Away, **hold OK** for phone alerts, **Start** begins, **Back** quits.
- **During a session**: **Start**, **OK** or the wheel lets a teammate knock; **Back** ends the session (you are back).
- **While knocking**: wheel chooses, **Start** or **OK** confirms, **Back** cancels. A teammate who walks away is cancelled after 20 seconds.
- **After a session**: wheel goes through the knocks, **OK** clears them, **Start** begins a new session, **Back** quits.

## Settings

- **Team names**: separated by commas, such as *Alice, Bob, Chloe*. Up to 24 names; accents are written without them on the bar.
- **Your name**: the back reads *FOX is away, back at 15:30* instead of *AWAY*.
- **Default session length**: 25 minutes unless you change it; the app then remembers the last length you used.
- **Flash on urgent knocks**: turn it off to see urgent knocks only in the count.
- **Show the knock count during a session**: turn it off to see knocks only at the end, for the deepest focus.
- **Show the visitors on the back**: turn it off to keep names and urgency off the display the room can see.
- **Phone alerts topic**: empty, the bar makes a secret one; or write your own ntfy topic.

## Good to know

- **Survives a slip.** The session and its knocks are kept on the bar: if the app is closed by mistake, opening it again picks the session up where it was.
- **Works offline.** No account needed, and without phone alerts nothing leaves your bar. Phone alerts need Wi-Fi.

## License

MIT
