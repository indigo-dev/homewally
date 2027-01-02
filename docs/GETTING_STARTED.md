# How HomeWally works at home

[Deutsch](GETTING_STARTED.de.md)

HomeWally shows your family or shared flat what is on today, on a tablet on the wall. Anyone who likes can also use the same app on their own phone.

![A wall tablet with the overview for everyone on the left, two phones with one person’s view on the right](images/wall-and-phones-en.png)

- **The tablet belongs to everyone.** It hangs in the kitchen or hallway and shows events, shopping, tasks and the weather.
- **The phone belongs to you.** You set once who uses it. From then on HomeWally starts with you, and you can bring up the others at any time.
- **The phone is optional.** A tablet on its own is enough.

## Setting up just one tablet

Open HomeWally on the tablet and follow the walkthrough. Choose a template, such as family or flatshare, and add your people. That is all. You only need the rest if several devices should show the same data.

## Connecting several devices

### Which device gets which role?

Every connected device has exactly one role. It applies to the device, not to the person.

| Role | Can | Use it for |
|---|---|---|
| **Administrator** | edit everything, invite devices, change roles, revoke access | **a parent’s phone.** In a shared flat, the phone of whoever looks after it. Your own PC works too. |
| **Edit** | view, add, change and tick off shared entries | **the wall tablet** and the phones of everyone who helps plan |
| **Read only** | view shared entries. Changes made here do not reach the others. | devices that only display things, such as a younger child’s |

- **Why not make the tablet the admin?** It hangs on the wall for anyone to use. Whoever stands in front of it could invite devices or lock them out. A phone is locked and belongs to one person.
- **There is exactly one admin device.** It is connected first. The other devices keep syncing even when it is switched off.
- **New devices can only read at first.** Choose **Edit** when you approve the tablet.
- **Calendar links usually belong on the tablet.** It is always running, and the Android app loads them directly. Collection dates from a waste subscription reach every device from there. Other subscribed calendars first show only on the device where you add them. Turn on **Share with family** at a calendar and its events appear on all devices.
- **Calendars on an Android phone** can be shared the same way, for example a Google calendar without a link. They are only updated while HomeWally is open on that phone. For an iPhone, add the calendar’s link on the tablet.
- **Every shared appointment shows only once,** with everyone who has it in their calendar. Your work calendar stays private unless you share it.

There is also the person who owns the **Google account** behind the Firebase project. They can read all shared entries and choose a new admin phone if the old one is lost. It is easiest if the admin phone is theirs too.

![Three steps: set up the admin phone, pair the wall tablet, add more phones](images/getting-started-en.png)

> **Already using the tablet?** The shared data starts with what is on the admin phone. When the tablet joins afterwards, its entries are replaced. So take them with you first: export them on the tablet under **Settings → Data → Backup & Data** and import the file on the phone **before** you connect it. The import replaces everything in HomeWally on the phone and brings settings along too. The file contains private data. Delete it from both devices afterwards.

### 1. Set up the admin phone

Open HomeWally on the phone and add your people in the walkthrough, or import the backup from the tablet.

To show the same data, your devices need a shared place to keep it. HomeWally does not run a server for this. One person sets up their own free Firebase project at Google. This takes a computer and some technical experience. The [step-by-step guide (German)](BACKENDS.md) walks you through it and makes the phone the admin device. During the first sync you choose which items on your shopping list to share.

### 2. Pair the wall tablet

1. On the admin phone, open **Settings → Data → Family Sync** and choose **Invite device**. A QR code appears.
2. On the tablet, choose **Join a family** in the walkthrough and scan the QR code. If HomeWally is already running there, use **Settings → Data → Family Sync** instead.
3. Compare the code shown on both devices.
4. On the admin phone, choose **Edit** and approve. Then confirm on the tablet.

### 3. Add more phones

1. Open HomeWally on the phone. Android users in the test group use the app. Everyone else uses the [web app](https://indigo-dev.github.io/homewally/) and installs it from the browser menu.
2. Pair it through the admin phone just like the tablet and choose the right role.
3. Pick yourself under **Who uses this device?** This only sets the view, not the permissions.

You can change roles later on the admin phone under **Connected devices**.

## Which setup is right for you?

![Two questions: how do you open HomeWally, and where does the data live?](images/operating-modes-en.png)

| You want … | Use … |
|---|---|
| a tablet on the wall without any effort | the Android app or web app, with data on the device only |
| to use the tablet and phones together | your own Firebase project as well |

**Android app or web app?** The Android app does more. It loads calendar links directly, can be the tablet’s home screen and can listen for “OK Wally”. The web app also runs on iPhone, iPad and computers. The README lists [all differences](../README.md#android-vs-pwa-feature-overview).

## Good to know

- **Without a connection,** your entries stay on the device where you made them. Two devices know nothing about each other.
- **With a connection,** shared entries are stored in your Firebase project at Google. This includes health, medication and expenses if you use those Wapps. All connected devices and the person with the Google account can read them. There is no end-to-end encryption.
- **Always on the device only:** cycle data, photos, subscribed calendar links and API keys. Others only see the events of a calendar if you share it.
- **“Who uses this device?” is not a lock.** Anyone who unlocks your phone can view the other people too.
- **Without internet,** HomeWally keeps working. Changes sync later.
- **Lost a phone or tablet?** Revoke its access on the admin phone. This does not delete entries already on the device.
- **Lost or replaced the admin phone?** The person with the Google account chooses a [new admin device (German)](BACKENDS.md#admin-wiederherstellung-bei-geräteverlust) on a computer. Shared entries and the other devices are kept.

Want to try it first? The [demo](https://indigo-dev.github.io/homewally/demo/) shows a sample family. Reloading resets everything.
