# Training today widget

A Home Screen widget for the [Scripting](https://scripting.fun) iOS app. It
shows today's call from Garmlink, drawn the way the "Training today" artifact's
Now screen draws it, and tapping it opens the artifact.

| File | Role |
|------|------|
| `script.json` | Scripting's script manifest (name, icon, colour) |
| `widget.tsx` | The widget, in every size (small, medium, large, and the Lock Screen's rectangular) |
| `index.tsx` | What runs when you open the script in the app: sign in, refresh, preview each size, open the artifact, sign out |
| `garmlink.ts` | Sign-in, tokens, and the one call to Garmlink (`get_today`) over MCP |
| `today.ts` | `get_today` → what the widget shows, using the same rules as `web/src/Now.svelte` |
| `theme.ts` | The artifact's colours (from `web/DESIGN.md` and `web/src/theme.css`), its link, and the type styles |
| `dots.tsx` | Dot-matrix lettering that stands in for Doto |

## How it reaches Garmlink

The widget is a client of the server's existing `/mcp` endpoint, the same one
claude.ai's connector uses. It adds nothing on the server side.

- **Sign-in** (`index.tsx` → `signIn`): the script reads the server's OAuth
  discovery documents and registers itself as a client (dynamic client
  registration, callback `scripting://oauth_callback/Training%20today`). Then
  it signs in with GitHub in a browser sheet, using PKCE. The server's
  allowlist of GitHub account IDs applies exactly as it does for claude.ai.
- **Tokens** go in this script's Keychain, with `first_unlock_this_device` so the
  widget can read them while the phone is locked. They never sync off the
  device. Scripting scopes a Keychain to one script, so no other script can
  read them, and deleting the script deletes them.
- **Each refresh** renews the access token if it has expired. The proxy rotates
  refresh tokens, so the new one is saved. Then it opens an MCP session,
  calls `get_today` with the phone's local date, and closes the session.
- **Read-only.** `get_today` is the only tool it calls. Nothing here writes to
  Garmin or the plan.

## What it shows

| State | Heading | Under it |
|-------|---------|----------|
| Signed in | The artifact's call: "As planned", "Keep it easy", "Rest" or "Done" | Sleep and HRV, then today's session. The large size shows the session card with its first four steps, and "Tomorrow: …" |
| Server slow or asleep | Today's last good answer | The header says when it arrived: "UPDATED 10:43" |
| No answer today at all | "No data" | When it failed |
| Signed out, or the refresh was refused | "Sign in" | A tap opens this script instead of the artifact |

It asks again every 30 minutes (10 after a failure) and just after midnight.
iOS decides the real timing. Cloud Run scales to zero, so a refresh that finds
the server cold gives up after 12 seconds and shows the cached answer.

**This puts health data on your Home Screen**: today's call, last night's sleep
and HRV, and the session. Anyone who can see your phone can see it.

## Where it differs from the artifact

- **Fonts.** A Scripting widget can't bundle font files. Doto is drawn dot by
  dot (`dots.tsx`: proportional glyphs, lit dots only, with descenders). The
  system monospaced font stands in for Geist Mono, and SF stands in for
  Plus Jakarta Sans.
- **Material.** WidgetKit has no blur, blend modes or grain. The sky wash and
  low-sun glow are flattened into one gradient, and the session card is a
  translucent paper fill rather than frosted glass.
- **Less of it.** No update banner, level pill, check-ins or actions. Those live
  in the artifact, one tap away.

## Install

1. In Scripting, create a script named **Training today**, and replace its files
   with the seven here. Or, if your scripts sync through iCloud Drive, copy this
   folder into Scripting's scripts folder there. The name matters: it is part
   of the sign-in callback.
2. Run the script and choose **Sign in to Garmlink**. Approve the server's
   consent screen, then GitHub. The first call can take up to a minute while
   Cloud Run starts. It ends by showing today's call.
3. On the Home Screen, add a **Scripting** widget. Long-press it, tap
   **Edit Widget**, and choose **Training today**.
4. So a tap goes straight to the artifact, make a Shortcut that opens it (one
   **Open URLs** action with the artifact's link). Then add that Shortcut as
   the first item under **Shortcuts** in Edit Widget (iOS 27). When the list
   has an item, the whole widget is a button that runs the first one.
   Without one, the widget falls back to `widgetURL`. iOS sends a widget's URL
   to the app that owns the widget, so Scripting opens first and then passes
   the link on.

## Checked, and not yet checked

Checked against a local FastMCP server (`fastmcp` 3.4.16, as the server pins):
- the OAuthProxy accepts this registration and its `scripting://` callback, and
  passes the authorize request on to its consent screen;
- the MCP handshake and `get_today` call, parsed from the event stream;
- token renewal and rotation, and that a refused refresh shows the "Sign in" state;
- `today.ts` against the invented `web/scripts/sample.json`, which gives the same
  heading, reading line and session card as the artifact's sample screenshot.

Not checked, because it needs the phone:
- the GitHub step of the sign-in;
- that the widget reads the Keychain entry the app side wrote (Scripting's docs
  say a Keychain belongs to the script, which covers both);
- how the widget looks on the Home Screen, and the `widgetURL` and
  `widgetBackground` props, which Scripting's docs name but don't fully document.

## Changing it

- The server's address is `SERVER` in `garmlink.ts`. The artifact's link is
  `ARTIFACT_URL` in `theme.ts`.
- If the artifact's Now screen changes how it words the call, change `today.ts`
  to match. It is a port of `Now.svelte`'s `CALL` and its `why` and `session` snippets.
- A heading with a letter `dots.tsx` lacks falls back to the capital, then to
  "O". Add the glyph to `G`. Each glyph is 7 rows, plus 2 for a descender,
  with `1` for a lit dot, and any width.
