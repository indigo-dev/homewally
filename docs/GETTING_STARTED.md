# How HomeWally works at home

[Deutsch](GETTING_STARTED.de.md)

HomeWally shows your family or shared flat what is on today, on a tablet on the wall. Anyone who likes can also use the same app on their own phone.

![A wall tablet with the overview for everyone on the left, two phones with one person’s view on the right](images/wall-and-phones-en.png)

- **The tablet belongs to everyone.** It hangs in the kitchen or hallway and shows events, shopping, tasks and the weather.
- **The phone belongs to you.** You set once who uses it. From then on HomeWally starts with you, and you can bring up the others at any time.
- **The phone is optional.** A tablet on its own is enough.

## Setting up

![Three steps: set up the tablet, set up the connection, add the phones](images/getting-started-en.png)

### 1. Set up the tablet

Open HomeWally on the tablet and follow the walkthrough. Choose a template, such as family or flatshare, and add your people. Planning just one tablet? Then you are done.

### 2. Set up the connection

To show the same data, the tablet and phones need a shared place to keep it. HomeWally does not run a server for this. One person sets up their own free Firebase project at Google. This takes a computer and some technical experience. The [step-by-step guide (German)](BACKENDS.md) walks you through it.

Then open **Settings → Device & Data → Family sync** on the tablet and create a QR code to invite others.

### 3. Add the phones

1. Open HomeWally on the phone. Android users in the test group use the app. Everyone else uses the [web app](https://indigo-dev.github.io/homewally/) and installs it from the browser menu.
2. Choose **Join a family** in the walkthrough and scan the QR code.
3. Compare the code shown on both devices and approve it on the tablet.
4. Pick yourself under **Who uses this device?**

New devices can only read at first. You can allow editing from the tablet.

## Which setup is right for you?

![Two questions: how do you open HomeWally, and where does the data live? Your own server via Docker is planned.](images/operating-modes-en.png)

| You want … | Use … |
|---|---|
| a tablet on the wall without any effort | the Android app or web app, with data on the device only |
| to use the tablet and phones together | your own Firebase project as well |
| to run everything on your own hardware | This is planned with Docker but not possible yet. |

**Android app or web app?** The Android app does more. It loads calendar links directly, can be the tablet’s home screen and can listen for “OK Wally”. The web app also runs on iPhone, iPad and computers. The README lists [all differences](../README.md#android-vs-pwa-feature-overview).

## Good to know

- **Without a connection,** your entries stay on the device where you made them. Two devices know nothing about each other.
- **With a connection,** shared entries are stored in your Firebase project at Google. This includes health, medication and expenses if you use those Wapps. All connected devices and the person with the Google account can read them. There is no end-to-end encryption.
- **Always on the device only:** cycle data, photos, subscribed calendar links and API keys.
- **“Who uses this device?” is not a lock.** Anyone who unlocks your phone can view the other people too.
- **Without internet,** HomeWally keeps working. Changes sync later.
- **Lost a phone?** Revoke its access on the tablet. This does not delete entries already on the phone.

Want to try it first? The [demo](https://indigo-dev.github.io/homewally/demo/) shows a sample family. Reloading resets everything.
