# KhaataSnap

KhaataSnap is an offline-first Android app for splitting Indian restaurant and food-delivery bills among groups. It captures receipts, lets people claim individual dishes, allocates tax, delivery fees, and discounts proportionally, simplifies group debts, and supports UPI settlement.

## Overview & Problem Statement

Splitting a shared food bill evenly can be inaccurate when people order different dishes or share only some items. Taxes, packaging fees, delivery charges, and coupons make the final amount harder to calculate by hand. KhaataSnap addresses this by assigning costs at the item level, calculating every amount in integer paise, and reconciling shares against the receipt total. Group data is stored locally so the ledger remains available offline.

The app includes a receipt capture and review flow, item-level splitting, simplified member-to-member transfers, and UPI payment details with a QR fallback. An optional local Express endpoint can parse receipt images with Gemini or OpenAI credentials; without provider credentials it returns a realistic sample restaurant receipt.

## Tech Stack

- **React Native** with **Expo SDK 58** for the Android-first native app
- **Expo Router** for file-based screens, stack navigation, and route parameters
- **TypeScript** for app, domain, and optional server code
- **AsyncStorage** for offline-first members, groups, bills, and settlement records
- **Expo Image Picker**, **Image Manipulator**, and **FileSystem** for camera/gallery capture, compression, and local receipt files
- **Expo Notifications** for local settlement reminders and notification response handling
- **expo-build-properties** for Android local-network OCR access (`usesCleartextTraffic: true`)
- **EAS Build** with `eas.json` development, preview APK, and production profiles
- **react-native-qrcode-svg** and **react-native-svg** for UPI payment QR codes
- **Expo Clipboard** for copying UPI payment details
- **Node.js** and **Express** for the optional receipt parsing endpoint
- **Node.js built-in test runner** (`node:test`) for pure TypeScript split math tests

## Key Features & Rubric Alignment

- **Native UI and AppState:** React Native controls and `Text`-wrapped copy are used throughout. The root layout observes `AppState` and flushes local store changes when the app backgrounds or returns to the foreground. It suppresses a reminder banner while the matching group ledger is open.
- **Navigation and route parameters:** Expo Router provides the root stack, group detail route (`/group/[id]`), and scan, review, and split screens. Group IDs and receipt drafts travel through route parameters. Tapping a notification opens its group ledger after the root navigator mounts.
- **Persistence and lists:** AsyncStorage stores members, groups, bills, and recorded settlements under the versioned `khaatasnap_state_v2` key. Fresh installs start empty; demo data is added only when explicitly requested. Dashboard groups and group bills render in `FlatList` views.
- **First launch and group creation:** A fresh install saves an empty state under `khaatasnap_state_v2` in AsyncStorage. Onboarding asks for a name and optional UPI ID. Users can create groups and add friends in the **+ Create Group** modal. For walkthroughs, **Load Demo Data** is available from the dashboard's **Profile / Demo** menu; demo data is never loaded automatically.
- **Receipt parsing and review:** The scan flow shows compression, upload, extraction, and verification states with an in-flight spinner. OCR requests time out after 10 seconds and expose retry and offline sample options. If the OCR server is unavailable, a readable error state offers **Retry OCR** and **Continue with Captured Photo**, which saves the captured image locally and opens the review editor to continue with the bill photo. The review editor uses a keyboard-avoiding layout, supports editing items and charges, and reports reconciliation differences.
- **Capture and local media:** Camera and gallery access are requested explicitly. The user can handle denied permissions, preview the chosen receipt, compress it, and save it into app document storage.
- **Android local OCR networking:** `expo-build-properties` configures `usesCleartextTraffic: true` for testing the optional local HTTP OCR endpoint from an Android emulator or LAN device. Use a development or preview build after changing native configuration.
- **Splitting and settlement:** Members tap to claim dishes; tax, fees, and discounts are distributed proportionally. The app simplifies group debts, creates UPI deep links, displays scannable QR codes, and offers copy and mark-as-settled actions.
- **Local reminders:** A **Remind to Settle** action requests notification permission, schedules a local reminder, and includes the group ID and route in its notification data.

## Project Structure

```text
Khaata-Snap/
├── app/
│   ├── _layout.tsx          # Root stack, AppState persistence, notification routing
│   ├── index.tsx            # Groups dashboard
│   ├── group/[id].tsx       # Group ledger and simplified debts
│   ├── scan.tsx             # Camera/gallery capture and OCR lifecycle
│   ├── review.tsx           # Receipt review and inline editing
│   └── split.tsx            # Tap-to-claim item assignment
├── server/
│   └── parseReceipt.ts      # Optional Express receipt parser endpoint
├── src/
│   ├── components/          # Group, debt, item, member, and UPI UI components
│   ├── services/            # OCR API client
│   ├── store/               # Offline-first AsyncStorage store
│   ├── types/               # Receipt, member, group, and settlement models
│   └── utils/               # Split math, debt, image, notification, and UPI helpers
├── assets/                  # App icons and sample receipt image
├── .env.example             # Local API URL and optional server-key template
├── app.json                 # Expo app and Android configuration
├── eas.json                 # EAS development, preview APK, and production profiles
└── package.json             # Dependencies and npm scripts
```

## Local Setup & Android Emulator Instructions

### Install and run the app

```bash
npm install
npm test
npx expo start
```

When Expo starts, press **`a`** in the terminal to open the app on a running Android Emulator.

On a fresh install, KhaataSnap starts with no groups and asks for your name and optional UPI ID. Create a group with **+ Create Group** to start splitting bills. To preview the app with example groups and bills, open **Profile / Demo** in the dashboard and choose **Load Demo Data**.

### Optional OCR server

The mobile client defaults to `http://10.0.2.2:3000`, which reaches the host machine from the Android Emulator. To use that default, start the server in a separate terminal:

```bash
cp .env.example .env
npm run server
```

The server listens on port `3000`. With no `GEMINI_API_KEY` or `OPENAI_API_KEY` in `.env`, it returns its built-in sample receipt. To enable provider-based parsing, add one of those keys to the server-only `.env` file. Do not expose provider keys using an `EXPO_PUBLIC_` variable.

Alternatively, to use `localhost:3000` from the Android Emulator, set `EXPO_PUBLIC_API_URL=http://localhost:3000` in `.env`, then run:

```bash
adb reverse tcp:3000 tcp:3000
npm run server
```

For a physical Android device, set `EXPO_PUBLIC_API_URL` to the computer's reachable LAN address, such as `http://192.168.1.10:3000`, and ensure both devices are on the same network.

After changing `.env`, restart Expo so the public API URL is reloaded into the app bundle.

### Build an installable Android APK

The EAS `preview` profile produces a standalone APK suitable for installing on an emulator or Android device:

```bash
eas build -p android --profile preview
```

To build locally instead, use:

```bash
eas build -p android --profile preview --local
```

Local EAS builds require Android Studio's Android SDK and JDK 17. The `preview` profile in `eas.json` sets Android's build type to `apk`.
