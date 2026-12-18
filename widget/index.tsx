// Run in the Scripting app: sign in to Garmlink, check the connection, preview
// the widget, or open the artifact. Dialog and Safari are globals in Scripting.

import { Script, Widget } from "scripting"
import { fetchToday, isSignedIn, signIn, signOut } from "./garmlink"
import { ARTIFACT_URL } from "./theme"
import { view } from "./today"

async function act(label: string) {
  switch (label) {
    case "Sign in to Garmlink":
    case "Sign in again": {
      await signIn()
      const t = await fetchToday(60) // the first call may wait for Cloud Run to start
      await Dialog.alert({ title: "Signed in", message: `Today's call: ${view(t).heading}` })
      Widget.reloadAll()
      return
    }
    case "Refresh now": {
      const t = await fetchToday(60)
      await Dialog.alert({ title: view(t).heading, message: view(t).reasons.join(" · ") })
      Widget.reloadAll()
      return
    }
    case "Sign out":
      signOut()
      Widget.reloadAll()
      return
    case "Preview small": return Widget.preview({ family: "systemSmall" })
    case "Preview medium": return Widget.preview({ family: "systemMedium" })
    case "Preview large": return Widget.preview({ family: "systemLarge" })
    case "Open the artifact": return Safari.openURL(ARTIFACT_URL)
  }
}

async function main() {
  const signedIn = isSignedIn()
  const labels = [
    ...(signedIn ? ["Refresh now"] : ["Sign in to Garmlink"]),
    "Preview small", "Preview medium", "Preview large",
    "Open the artifact",
    ...(signedIn ? ["Sign in again", "Sign out"] : []),
  ]
  const choice = await Dialog.actionSheet({
    title: "Training today",
    message: signedIn ? "Signed in to Garmlink" : "Not signed in: the widget shows nothing until you are",
    actions: labels.map(label => ({ label, destructive: label === "Sign out" })),
  })
  if (choice != null) {
    try {
      await act(labels[choice])
    } catch (e) {
      await Dialog.alert({ title: "Didn't work", message: String((e as Error).message || e) })
    }
  }
  Script.exit()
}

main()
