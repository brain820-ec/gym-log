# Changelog

Every release says whether people need to change anything in their Google Sheet.

## 1.7.0 (2026-12-31)

- "Remind me" opens the share menu, so you stay in Gym Log while the shortcut adds the reminder. In the shortcut's settings, turn on **Show in Share Sheet** and accept **Text**.

**Google Sheet:** no change needed.

## 1.6.0 (2026-12-31)

- The Classes tab can switch between "Opening soon" and "Book now", which lists the classes you can already book. The filters apply to both.

**Google Sheet:** no change needed if your script already shows classes.

## 1.5.0 (2026-12-31)

- A Classes tab lists your gym's weekly timetable, with the next date of each class that is not open for booking yet, soonest first.
- Filter classes by name, day, time of day and instructor.
- "Remind me" adds an Apple Reminder for the moment booking opens, using an iPhone shortcut. The README has the steps to make it.

**Google Sheet:** optional update. To use classes, replace `Code.gs` in Apps Script with the latest, then choose Deploy > Manage deployments > Edit > New version. The next sync adds a Classes tab to fill in. The connection code stays the same. Without the update everything else works as before.

## 1.4.2 (2026-12-31)

- New sheets start with a specific muscle beside every exercise instead of a broad group.
- Searching for an area such as "legs" or "back" still finds its exercises when the sheet names specific muscles.
- Searching for "pull up" no longer lists Face Pull ("Face **Pull Up**per back").

**Google Sheet:** no change needed for sheets already set up. New sheets should use the latest `Code.gs`.

## 1.4.1 (2026-12-31)

- Face Pull follows the sheet's Muscle group column like every other exercise.

**Google Sheet:** no script change needed. Type "Upper back" beside Face Pull in the Exercises tab; while it says "Shoulders", Face Pull counts mainly towards shoulders.

## 1.4.0 (2026-12-30)

- Deadlift now counts mainly towards glutes, Rowing Machine towards quads, and Face Pull towards upper back.
- A muscle typed in the sheet's Muscle group column sets the main muscle for any exercise, including the built-in ones.
- Adding an exercise shows which other muscles it works. Changing its main muscle no longer drops them.

**Google Sheet:** no change needed.

## 1.3.0 (2026-12-30)

- A chest-beating gorilla when you finish a workout, followed by your totals and the muscles you worked. Tap to skip it.
- A body map of the muscles worked: after a workout, in each workout in History, and for the last 7 days at the top of History.
- New exercises ask for their main muscle.

**Google Sheet:** no change needed. The main muscle is saved in the existing Muscle group column of the Exercises tab. Type a muscle there to correct an exercise you added earlier.

## 1.2.0 (2026-12-30)

- − and + buttons for reps (1 at a time) and distance (1 km or 10 m, or 1 mi or 10 yd).

**Google Sheet:** no change needed.

## 1.1.0 (2026-12-30)

- − and + buttons beside weight (0.5 kg or 1 lb) and time (1 min and 10 sec) in a workout. Typing still works.
- Changing what an exercise tracks during a workout now fills in the numbers from the last time it was tracked that way.

**Google Sheet:** no change needed.

## 1.0.0 (2026-12-30)

First numbered release.

**Google Sheet:** no change needed. Sheets set up before the "Open Google Sheet" button was added keep working; that button appears once their script is updated to this version's `Code.gs`.
