# Gym Log

A phone web app for logging workouts, saved to your own Google Sheet. It works offline and syncs later.
Several people can use the same app address. Each connects their own sheet, so their logs stay separate.

## 1. Put the app online (once, for everyone)

In this repository on GitHub, open **Settings > Pages**, choose **Deploy from a branch**, then select **main** and **/docs** and save.
After a minute or two the page shows the app's address. No workout data or keys are in these files, so never commit a connection code.

Any other static HTTPS host works too: upload the contents of `docs`.

## 2. Set up a Google Sheet (each person, on a computer)

1. Create a blank Google Sheet while signed in to your own account.
2. Open **Extensions > Apps Script**. Replace everything there with the contents of `google-sheet/Code.gs`, then save.
3. Select **setup** in the function menu and press **Run**. Approve access. Google warns that the app is unverified because it is your own private script: choose **Advanced**, then continue. It only asks for access to this one spreadsheet.
4. Choose **Deploy > New deployment > Web app**. Set **Execute as: Me** and **Who has access: Anyone**, then deploy and copy the web app URL (it ends in `/exec`).
5. In the sheet's **Setup** tab, paste the URL into B2. B4 now shows your connection code.

"Anyone" lets your phone reach the script without a Google sign-in. Requests without your private key are refused. Do not share the code, or give others access to the sheet unless you want them to have it.

## 3. Connect the phone (each person)

1. Open the app address in Safari and choose **Share > Add to Home Screen**. On Android, use Chrome's **Install app**.
2. Open Gym Log **from the new icon** (on iPhone its storage is separate from Safari's).
3. Copy B4 from the Setup tab in the Google Sheets app, then paste it into **Settings > Connection code** and tap **Connect**.

## Good to know

- Every exercise tracks one of: weight and reps, reps only, time only, weight and time, distance and time, distance only, or weight and distance. Change it with **Tracks** under the exercise during a workout, when editing a routine, or in the Exercises tab.
- Weights, reps, times and distances start as what you did last time. Use **−** and **+** to change weight by 0.5 kg (or 1 lb), reps by 1, time by 1 min or 10 sec, and distance by 1 km or 10 m (1 mi or 10 yd), or type in the box.
- For distance, pick m or km (yd or mi in imperial) beside **Tracks**. Each exercise remembers its own.
- **Settings > Units** sets kg or lb, km and m or mi and yd, and minutes and seconds or seconds only.
- The sheet always uses kg, seconds and metres, as the headings say. Changing units in the app only converts what you see and type, including your history.
- **Settings > Appearance** switches between automatic (follows the phone, the default), light and dark.
- **History** marks each workout as **In Google Sheet** (solid square) or **On this phone only** (hollow square), with a **Sync now** button when something is waiting. **Settings > Sync now** is always there, and also brings in edits made in the sheet.
- The body map shows the muscles worked, per workout and for the last 7 days. A set counts fully for the main muscle and half for the ones that help; warm-ups are left out. To set an exercise's main muscle yourself, type it in the **Muscle group** column of the Exercises tab; the others it works still count as helping. Broad groups such as Back or Legs leave the app's own choice in place, and exercises you add are guessed from their name. Use one of: Chest, Lats, Upper back, Traps, Lower back, Shoulders, Biceps, Triceps, Forearms, Abs, Quads, Hamstrings, Glutes, Calves or Adductors.
- Once connected, **History** has a button that opens your Google Sheet.
- The **Progress** tab has charts and personal records. Pick the exercise in the yellow cell and it shows only the measures that exercise tracks.
- You can edit the Sets, Exercises and Routines tabs directly. Changes reach the phone at the next sync. Leave the grey columns alone, and put your own calculations in a separate tab.
- Deleting rows from Sets also removes them from the phone at the next sync. Use the sheet's version history to undo a mistake.
- The rest timer cannot sound while the phone is locked. The app tries to keep the screen on during a workout.
- After changing `Code.gs`, use **Deploy > Manage deployments > Edit > New version**. The URL stays the same.

## Tests

`node --test tests/*.test.js` (needs Playwright). Google Sheets is simulated.
